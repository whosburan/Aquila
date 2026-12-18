import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { Aliases } from "@/agents/analyst";
import { continueCase, logInstruction, namedWallets, parseAnswer, planByRules, trailEnds } from "@/agents/follow-up";
import { _setGenerateForTests } from "@/agents/model";
import { _setTraceForTests } from "@/agents/orchestrator";
import { POST } from "@/app/api/cases/[id]/continue/route";
import type { SsePayload } from "@/contracts/events";
import type { Case, CaseEdge, CaseNode } from "@/contracts/types";
import { copyCase, currentEvents, getCase, isFinished, listEvents } from "@/db/cases";

const demo = JSON.parse(fs.readFileSync("data/demo/case.json", "utf8")) as Case;
const events = fs.readFileSync("data/demo/events.jsonl", "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as SsePayload);
const ends = trailEnds(demo.nodes, demo.edges);

test("a trail goes on from wallets that only received, never from a service or Bitcoin", () => {
  assert.ok(ends.length > 3);
  for (const node of ends) {
    assert.match(node.address!, /^0x/);
    assert.ok(!demo.edges.some((edge) => edge.kind === "transfer" && edge.from === node.id));
    assert.ok(!["exchange", "bridge", "mixer", "defi"].includes(node.label?.category ?? ""));
  }
});

test("plain instructions need no model, unclear ones do", () => {
  const plan = (text: string) => planByRules(text, demo.nodes, demo.edges, demo.seed.chains);
  const further = plan("Follow the money one step further");
  assert.equal(further?.steps.length, 3);
  assert.equal(further?.search, "");
  const sources = plan("Search for more sources");
  assert.deepEqual([sources?.steps.length, sources?.search], [0, "Search for more sources"]);
  assert.equal(plan("Explain this case in simple words"), null);
});

test("a wallet can be named in full, shortened, or new to the case", () => {
  const { address } = ends[0];
  const short = `${address!.slice(0, 6)}…${address!.slice(-4)}`;
  for (const text of [`Follow ${address}`, `Follow the money from ${short}`, `follow ${short.replace("…", "...")}`])
    assert.equal(namedWallets(text, demo.nodes, ["ethereum"])[0]?.node?.id, ends[0].id, text);
  assert.equal(namedWallets(`Where did the money in ${short} come from?`, demo.nodes, ["ethereum"])[0].follow, "in");
  const fresh = namedWallets(`trace 0x${"1".repeat(40)}`, demo.nodes, ["ethereum", "arbitrum"]);
  assert.deepEqual(fresh.map(({ chain, follow, node }) => [chain, follow, node]), [["ethereum", "both", undefined], ["arbitrum", "both", undefined]]);
});

test("an answer keeps only receipts that are on the board", () => {
  const aliases = new Aliases();
  const tx = `0x${"a".repeat(64)}`;
  const alias = aliases.of(tx);
  const parsed = parseAnswer(`{"answer":"It went to THORChain (${alias}).","evidence":["${alias}","r99"]}`, aliases);
  assert.deepEqual(parsed, { answer: "It went to THORChain.", refs: [tx] });
  // Naming a card instead of its source still leads to that card's receipt.
  const card = aliases.of("src-1");
  assert.deepEqual(parseAnswer(`{"answer":"A source says so.","evidence":["${card}"]}`, aliases, (id) => (id === "src-1" ? "https://example.com/a" : undefined))?.refs, ["https://example.com/a"]);
  assert.equal(parseAnswer("sorry", aliases), null);
});

test("a follow-up extends the same case, answers, and leaves the recording alone", async () => {
  const id = copyCase(demo.seed, events);
  assert.equal(isFinished(listEvents(id)), true);
  const before = getCase(id)!;
  const from = ends[0];
  const to: CaseNode = { id: `ethereum:0x${"2".repeat(40)}`, kind: "wallet", chain: "ethereum", address: `0x${"2".repeat(40)}`, title: "0x2222…2222", addedBy: "tracer", createdAt: before.nodes[0].createdAt };
  const edge: CaseEdge = { id: `transfer:${from.id}:${to.id}:ETH`, from: from.id, to: to.id, kind: "transfer", amount: { value: "12", token: "ETH", usd: 30_000 }, time: "2025-03-05T00:00:00.000Z", evidence: [{ type: "tx", ref: `0x${"b".repeat(64)}` }], status: "proposed", addedBy: "tracer" };
  let asked: unknown;
  _setTraceForTests(async (input) => {
    asked ??= input;
    return { nodes: [from, to], edges: [edge], apiCalls: 1, warnings: [] };
  });
  _setGenerateForTests(async (request) => (request.prompt.startsWith("An investigator asked") ? '{"answer":"12 ETH moved on to 0x2222…2222.","evidence":[]}' : "no"));
  try {
    logInstruction(id, "Follow the money one step further");
    assert.equal(isFinished(listEvents(id)), false);
    assert.ok(!currentEvents(listEvents(id)).some(({ event }) => event === "case.done"), "the old ending must not stop the stream");
    await continueCase(id, "Follow the money one step further");
  } finally {
    _setTraceForTests(null);
    _setGenerateForTests(null);
  }
  const after = getCase(id)!;
  assert.deepEqual([after.nodes.length, after.edges.length], [before.nodes.length + 1, before.edges.length + 1]);
  assert.equal((asked as { follow: string }).follow, "out");
  assert.ok((asked as { since: number }).since > 0, "only money that moved after it arrived counts");
  assert.ok(after.log.some(({ action, detail }) => action === "answer" && detail?.startsWith("12 ETH")));
  // Grok's notes failed here, so the good ones from before stay.
  assert.equal(after.notes?.summary, before.notes?.summary);
  assert.equal(isFinished(listEvents(id)), true);
});

test("the route refuses bad instructions and unknown cases", async () => {
  const post = (id: string, body: unknown) =>
    POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });
  assert.equal((await post("demo", { instruction: "" })).status, 400);
  assert.equal((await post("demo", { instruction: "x".repeat(500) })).status, 400);
  assert.equal((await post("demo", { instruction: "Who is behind jane@example.com" })).status, 400);
  assert.equal((await post("nope", { instruction: "Follow the money" })).status, 404);
});
