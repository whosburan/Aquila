import assert from "node:assert/strict";
import test from "node:test";
import mock from "@/contracts/mock-case.json";
import type { Case } from "@/contracts/types";
import { checkCase, checkEvents } from "./check-case";

// The mock case with its placeholder links swapped, so it looks like a real one.
const good = () => JSON.parse(JSON.stringify(mock).replaceAll("https://example.com", "https://example.org")) as Case;

const replay = (c: Case) =>
  [
    ...c.nodes.map((node) => ({ event: "node.added", data: { node } })),
    ...c.edges.map((edge) => ({ event: "edge.added", data: { edge } })),
    { event: "notes.ready", data: { notes: c.notes } },
    { event: "case.done", data: { caseId: c.id, stats: { nodes: 15, edges: 14, apiCalls: 0 } } },
  ]
    .map((p) => JSON.stringify(p))
    .join("\n");

test("a complete case passes, and the mock itself is refused", () => {
  assert.deepEqual(checkCase(good()), []);
  assert.deepEqual(checkEvents(replay(good()), good()), []);
  assert.deepEqual(checkCase(mock), ["contains mock data (example.com)"]);
});

test("missing receipts are reported", () => {
  const c = good();
  c.edges[0].evidence = [{ type: "tx", ref: "0x123" }];
  delete c.notes;
  c.nodes.find((n) => n.kind === "article")!.meta = {};
  const problems = checkCase(c).join("\n");
  assert.match(problems, /e-seed-hop: transfer has no valid receipt/);
  assert.match(problems, /case notes are missing/);
  assert.match(problems, /article has no https source/);
});

test("rejected edges do not count as a visible kind", () => {
  const c = good();
  for (const e of c.edges) if (e.kind === "inference") e.status = "rejected";
  assert.deepEqual(checkCase(c), ["no visible inference edge"]);
});

test("a replay that differs from the case is reported", () => {
  const c = good();
  const lines = replay(c).split("\n");
  assert.match(checkEvents(lines.slice(1).join("\n"), c).join(), /1 nodes are never replayed/);
  assert.match(checkEvents(lines.slice(0, -1).join("\n"), c).join(), /not case.done/);
  c.edges[0].status = "rejected";
  assert.match(checkEvents(lines.join("\n"), c).join(), /end with another status/);
});
