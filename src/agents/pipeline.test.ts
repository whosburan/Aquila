import assert from "node:assert/strict";
import fs from "node:fs";
import { after, describe, test } from "node:test";
import { POST as postAction } from "@/app/api/cases/[id]/actions/route";
import { GET as getEvents } from "@/app/api/cases/[id]/events/route";
import { GET as getCaseRoute } from "@/app/api/cases/[id]/route";
import { POST as postCase } from "@/app/api/cases/route";
import { Aliases, parseNotes } from "@/agents/analyst";
import { _setGenerateForTests, askModel } from "@/agents/model";
import { osintIds, parseFindings, prepareFinding, selectFindings } from "@/agents/osint";
import { _setTraceForTests, runCase } from "@/agents/orchestrator";
import { _setSourceCheckForTests } from "@/agents/sources";
import type { CaseEdge, CaseNode } from "@/contracts/types";
import { applyAction, createCase, getCase, listEvents, saveEdge, saveNode } from "@/db/cases";

const ADDRESS = `0x${"11".repeat(20)}`;
const HOP = `0x${"22".repeat(20)}`;
const HASH = `0x${"ab".repeat(32)}`;
const SOURCE = "https://example.com/notice";

function wallet(id: string, address: string, title: string): CaseNode {
  return {
    id,
    kind: "wallet",
    chain: "ethereum",
    address,
    title,
    addedBy: "tracer",
    createdAt: "2024-06-12T15:00:00.000Z",
  };
}

function transfer(id: string, ref: string): CaseEdge {
  return {
    id,
    from: "n-seed",
    to: "n-hop",
    kind: "transfer",
    evidence: [{ type: "tx", ref }],
    status: "proposed",
    addedBy: "tracer",
  };
}

const finding = {
  about: ADDRESS,
  claim: "A public notice lists this address.",
  url: SOURCE,
  quote: "The notice lists the address.",
  date: "2024-06-01",
  sourceType: "other" as const,
};

function resetHooks() {
  _setGenerateForTests(null);
  _setTraceForTests(null);
  _setSourceCheckForTests(null);
}

async function untilDone(caseId: string) {
  const started = Date.now();
  for (;;) {
    const events = listEvents(caseId);
    if (events.some((payload) => payload.event === "case.done" || payload.event === "case.error")) return events;
    if (Date.now() - started > 3000) throw new Error("timed out waiting for the case");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe("agent pipeline", { concurrency: 1 }, () => {
  after(() => {
    resetHooks();
  });

  test("prepareFinding keeps a sourced claim and hides a private person", () => {
    const prepared = prepareFinding(finding);
    assert.equal(prepared?.title, finding.claim);
    assert.equal(prepared?.quote, finding.quote);
    assert.equal(prepared?.kind, "article");
    assert.equal(prepareFinding({ ...finding, url: "http://example.com/a" }), null);
    assert.equal(prepareFinding({ ...finding, url: "https://bit.ly/secret" }), null);

    const posts = Array.from({ length: 5 }, (_, index) =>
      prepareFinding({
        ...finding,
        url: `https://x.com/research/status/${index}`,
        sourceType: "researcher",
      }),
    ).filter((item) => item !== null);
    const articles = Array.from({ length: 6 }, (_, index) =>
      prepareFinding({
        ...finding,
        url: `https://news.example.com/${index}`,
        sourceType: "news",
      }),
    ).filter((item) => item !== null);
    const selected = selectFindings([...posts, ...articles], new Set(), 0);
    assert.ok(selected.length <= 8);
    assert.ok(selected.filter((item) => item.kind === "post").length <= 4);
    assert.ok(selected.some((item) => item.kind === "article"));

    const hidden = prepareFinding({
      ...finding,
      claim: "Jane Doe jane@example.com was named",
      quote: "Contact jane@example.com about Jane Doe",
      url: "https://news.example.com/person",
    });
    assert.equal(hidden?.title, "named in source");
    assert.equal(hidden?.quote, undefined);
    assert.equal(JSON.stringify(hidden).includes("jane@example.com"), false);
    assert.equal(JSON.stringify(hidden).includes("Jane"), false);
  });

  test("notes written with aliases get their real receipts back", () => {
    const aliases = new Aliases();
    const [tx, node] = [aliases.of(HASH), aliases.of("ethereum:0xabc")];
    assert.equal(aliases.of(HASH), tx);
    const notes = parseNotes(
      JSON.stringify({
        summary: "ok",
        timeline: [
          { time: "2025-02-21", event: "moved", evidence: [tx, "r99"] },
          { time: "2025-02-22", event: "made up", evidence: ["r99"] },
        ],
        patterns: [{ name: "split", nodes: [node, "r99"], evidence: [tx] }],
        openQuestions: [],
      }),
      aliases,
    );
    assert.deepEqual(notes?.timeline, [{ time: "2025-02-21", event: "moved", evidence: [{ type: "tx", ref: HASH }] }]);
    assert.deepEqual(notes?.patterns[0].nodes, ["ethereum:0xabc"]);
  });

  test("askModel retries once and then drops invalid JSON", async () => {
    let calls = 0;
    _setGenerateForTests(async ({ prompt }) => {
      calls += 1;
      if (prompt.includes("Return JSON only")) return JSON.stringify([finding]);
      return "not json";
    });
    const parsed = await askModel({
      system: "test",
      prompt: "Find public reporting",
      reasoning: "low",
      tools: "web",
      parse: parseFindings,
    });
    assert.equal(calls, 2);
    assert.equal(parsed.calls, 2);
    assert.equal(parsed.value?.[0]?.url, SOURCE);

    _setGenerateForTests(async () => "still not json");
    const dropped = await askModel({
      system: "test",
      prompt: "Find public reporting",
      reasoning: "low",
      tools: "web",
      parse: parseFindings,
    });
    assert.equal(dropped.value, null);
    assert.equal(dropped.calls, 2);
    resetHooks();
  });

  test("runCase finishes when the tracer throws and no model key is set", async () => {
    resetHooks();
    const prior = process.env.XAI_API_KEY;
    delete process.env.XAI_API_KEY;
    _setTraceForTests(async () => {
      throw new Error("blockscout down");
    });
    try {
      const created = createCase({ address: ADDRESS, chains: ["ethereum"], depth: 1 });
      await runCase(created.seed, created.id);
      const current = getCase(created.id);
      const events = listEvents(created.id);
      assert.ok(current);
      assert.equal(current.nodes.length, 0);
      assert.equal(current.edges.length, 0);
      assert.equal(events.at(-1)?.event, "case.done");
      assert.equal(events.some((payload) => payload.event === "case.error"), false);
      assert.ok(current.log.some((entry) => entry.agent === "tracer" && entry.action === "error"));
      assert.ok(current.log.some((entry) => entry.agent === "osint" && entry.detail?.includes("XAI_API_KEY")));
      assert.ok(current.log.some((entry) => entry.agent === "analyst" && entry.action === "skip"));
      assert.ok(current.log.some((entry) => entry.agent === "fact-checker" && entry.action === "verdict"));
    } finally {
      if (prior === undefined) delete process.env.XAI_API_KEY;
      else process.env.XAI_API_KEY = prior;
      resetHooks();
    }
  });

  test("runCase labels, checks evidence, and applies sourced model output", async () => {
    const ids = osintIds(SOURCE);
    _setTraceForTests(async () => ({
      apiCalls: 1,
      warnings: [],
      nodes: [wallet("n-seed", ADDRESS, "Seed"), wallet("n-hop", HOP, "Hop")],
      edges: [
        transfer("e-good", HASH),
        transfer("e-bad", "0xnot-a-hash"),
        {
          id: "e-forum",
          from: "n-seed",
          to: "n-hop",
          kind: "claim",
          evidence: [
            {
              type: "url",
              ref: "https://forum.example.com/thread",
              quote: "anonymous post",
              sourceType: "forum",
            },
          ],
          status: "proposed",
          addedBy: "tracer",
        },
        {
          id: "e-empty",
          from: "n-seed",
          to: "n-hop",
          kind: "transfer",
          evidence: [],
          status: "proposed",
          addedBy: "tracer",
        },
      ],
    }));
    _setSourceCheckForTests(async () => ({ status: "ok", url: SOURCE }));
    _setGenerateForTests(async ({ prompt }) => {
      if (prompt.includes("Find public reporting")) return JSON.stringify([finding]);
      if (prompt.includes("Write case notes")) {
        return JSON.stringify({
          summary: "One hop left the seed.",
          timeline: [{ time: "2024-06-01", event: "Transfer", evidence: [{ type: "tx", ref: HASH }] }],
          patterns: [],
          openQuestions: ["Where does the hop send funds next?"],
        });
      }
      if (prompt.includes("verdict")) {
        return JSON.stringify([{ id: ids.edgeId, verdict: "downgrade", reason: "secondary blog" }]);
      }
      return "[]";
    });

    const created = createCase({ address: ADDRESS, chains: ["ethereum", "ethereum"], depth: 2 });
    await runCase(created.seed, created.id);
    const current = getCase(created.id);
    assert.ok(current);
    assert.equal(current.seed.chains.length, 2);
    const good = current.edges.find((edge) => edge.id === "e-good");
    const bad = current.edges.find((edge) => edge.id === "e-bad");
    const forum = current.edges.find((edge) => edge.id === "e-forum");
    const claim = current.edges.find((edge) => edge.id === ids.edgeId);
    assert.equal(good?.status, "proposed");
    assert.equal(good?.evidence[0]?.ref, HASH);
    assert.equal(bad?.status, "rejected");
    assert.equal(forum?.status, "downgraded");
    assert.equal(current.edges.some((edge) => edge.id === "e-empty"), false);
    assert.equal(claim?.kind, "claim");
    assert.equal(claim?.status, "downgraded");
    assert.equal(claim?.evidence[0]?.ref, SOURCE);
    const article = current.nodes.find((node) => node.id === ids.nodeId);
    assert.equal(article?.kind, "article");
    assert.equal(article?.title, finding.claim);
    assert.equal(current.nodes.some((node) => node.label), false);
    assert.equal(current.notes?.summary, "One hop left the seed.");
    assert.equal(current.notes?.timeline[0]?.evidence[0]?.ref, HASH);
    assert.ok((current.apiCalls ?? 0) >= 4);
    const events = listEvents(created.id);
    const last = events.at(-1);
    assert.equal(last?.event, "case.done");
    if (last?.event === "case.done") {
      assert.equal(last.data.stats.apiCalls, current.apiCalls);
      assert.equal(last.data.stats.edges, current.edges.length);
    }
    assert.ok(events.some((payload) => payload.event === "edge.updated"));
    assert.ok(events.some((payload) => payload.event === "notes.ready"));
    resetHooks();
  });

  test("routes create a case, replay events, and apply board actions", async () => {
    resetHooks();
    _setTraceForTests(async () => {
      throw new Error("blockscout down");
    });
    const rejected = await postCase(
      new Request("http://localhost/api/cases", {
        method: "POST",
        body: JSON.stringify({ address: ADDRESS, chains: ["ethereum"], depth: 3 }),
      }),
    );
    assert.equal(rejected.status, 400);

    const createdResponse = await postCase(
      new Request("http://localhost/api/cases", {
        method: "POST",
        body: JSON.stringify({ address: ADDRESS, chains: ["base"], depth: 1 }),
      }),
    );
    assert.equal(createdResponse.status, 200);
    const { caseId } = (await createdResponse.json()) as { caseId: string };
    await untilDone(caseId);

    const stored = await getCaseRoute(new Request("http://localhost/api/cases/" + caseId), {
      params: Promise.resolve({ id: caseId }),
    });
    assert.equal(stored.status, 200);
    const missing = await getCaseRoute(new Request("http://localhost/api/cases/missing"), {
      params: Promise.resolve({ id: "missing" }),
    });
    assert.equal(missing.status, 404);
    const demo = await getCaseRoute(new Request("http://localhost/api/cases/demo"), {
      params: Promise.resolve({ id: "demo" }),
    });
    assert.equal(demo.status, fs.existsSync("data/demo/case.json") ? 200 : 404);

    const live = await getEvents(new Request("http://localhost/api/cases/" + caseId + "/events"), {
      params: Promise.resolve({ id: caseId }),
    });
    const liveBody = await live.text();
    assert.equal(liveBody.split("event: case.done").length - 1, 1);
    assert.match(liveBody, /tracer/);

    const demoEvents = await getEvents(new Request("http://localhost/api/cases/demo/events"), {
      params: Promise.resolve({ id: "demo" }),
    });
    // The recording plays at viewing speed, so only look at how it starts.
    const reader = demoEvents.body!.getReader();
    const demoBody = new TextDecoder().decode((await reader.read()).value);
    await reader.cancel();
    if (demoBody.includes("event: case.error")) {
      assert.match(demoBody, /Demo replay file is missing|Demo replay file is invalid/);
    }

    const pinnedSeed = createCase({ address: ADDRESS, chains: ["arbitrum"], depth: 2 });
    const node = wallet("n-seed", ADDRESS, "Seed");
    const edge = transfer("e-good", HASH);
    saveNode(pinnedSeed.id, node);
    saveNode(pinnedSeed.id, wallet("n-hop", HOP, "Hop"));
    saveEdge(pinnedSeed.id, edge);

    const confirmed = await postAction(
      new Request("http://localhost/api/cases/" + pinnedSeed.id + "/actions", {
        method: "POST",
        body: JSON.stringify({ type: "confirm", target: "edge", id: "e-good" }),
      }),
      { params: Promise.resolve({ id: pinnedSeed.id }) },
    );
    assert.equal(confirmed.status, 200);
    assert.equal(getCase(pinnedSeed.id)?.edges[0]?.status, "confirmed");

    const pinned = applyAction(pinnedSeed.id, { type: "pin", target: "node", id: "n-seed" });
    assert.equal(pinned.ok, true);
    if (pinned.ok) assert.equal(pinned.node?.pinned, true);
    const hidden = await postAction(
      new Request("http://localhost/api/cases/" + pinnedSeed.id + "/actions", {
        method: "POST",
        body: JSON.stringify({ type: "hide", target: "node", id: "n-hop" }),
      }),
      { params: Promise.resolve({ id: pinnedSeed.id }) },
    );
    assert.equal(hidden.status, 200);
    assert.equal(getCase(pinnedSeed.id)?.nodes.find((item) => item.id === "n-hop")?.hidden, true);

    const readOnly = await postAction(
      new Request("http://localhost/api/cases/mock/actions", {
        method: "POST",
        body: JSON.stringify({ type: "pin", target: "node", id: "n-seed" }),
      }),
      { params: Promise.resolve({ id: "mock" }) },
    );
    assert.equal(readOnly.status, 409);
  });
});
