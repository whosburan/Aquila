import assert from "node:assert/strict";
import test from "node:test";
import mock from "@/contracts/mock-case.json";
import { caseSchema } from "@/contracts/schemas";
import type { CaseEdge, CaseNode } from "@/contracts/types";
import { GET } from "../app/api/cases/[id]/export/route";
import { laneFor, NODE_WIDTH, placeNodes } from "./layout";
import { loadExportCase } from "./load-case";
import { EXPORT_FOOTER, caseToMarkdown } from "./markdown";
import { edgeCaption, visibleEdges } from "./present";
import { applySse, emptyBoard, reduceBoard } from "./state";

const mockCase = caseSchema.parse(mock);

function node(partial: Pick<CaseNode, "id" | "chain"> & Partial<CaseNode>): CaseNode {
  return {
    kind: "wallet",
    title: partial.id,
    addedBy: "tracer",
    createdAt: "2024-06-12T15:00:00.000Z",
    ...partial,
  };
}

function edge(partial: Pick<CaseEdge, "id" | "from" | "to"> & Partial<CaseEdge>): CaseEdge {
  return {
    kind: "transfer",
    status: "proposed",
    addedBy: "tracer",
    evidence: [{ type: "tx", ref: "0xabc" }],
    ...partial,
  };
}

test("lanes keep chain order and separate cards", () => {
  const nodes = [
    node({ id: "eth", chain: "ethereum" }),
    node({ id: "eth-2", chain: "ethereum" }),
    node({ id: "arb", chain: "arbitrum" }),
    node({ id: "base", chain: "base" }),
    node({ id: "story", chain: undefined, kind: "article", title: "Story" }),
  ];
  const positions = placeNodes(nodes, [
    edge({ id: "e1", from: "eth", to: "arb" }),
    edge({ id: "e2", from: "arb", to: "base", kind: "inference", confidence: 0.5 }),
  ]);
  assert.ok(positions.get("eth")!.y < positions.get("arb")!.y);
  assert.ok(positions.get("arb")!.y < positions.get("base")!.y);
  assert.equal(positions.get("story")!.y, laneFor(nodes[4]).nodeY);
  assert.ok(Math.abs(positions.get("eth")!.x - positions.get("eth-2")!.x) >= NODE_WIDTH);
});

test("rejected strings stay off the board and downgraded strings stay", () => {
  let state = emptyBoard();
  const wallet = node({ id: "a", chain: "ethereum" });
  const other = node({ id: "b", chain: "ethereum" });
  const link = edge({ id: "e", from: "a", to: "b" });
  state = applySse(state, "node.added", { node: wallet });
  state = applySse(state, "node.added", { node: other });
  state = applySse(state, "edge.added", { edge: link });
  state = applySse(state, "edge.updated", { edge: { ...link, status: "rejected" } });
  assert.equal(visibleEdges(state.edges, state.nodes, "all").length, 0);
  state = reduceBoard(state, { type: "edge-status", id: "e", status: "downgraded" });
  const shown = visibleEdges(state.edges, state.nodes, "all");
  assert.equal(shown.length, 1);
  assert.equal(shown[0]?.status, "downgraded");
  state = applySse(state, "case.error", { message: "stopped" });
  assert.equal(state.error, "stopped");
  state = applySse(state, "node.added", null);
  assert.equal(state.nodes.length, 2);
});

test("inference captions are confidence percents", () => {
  const guess = edge({
    id: "g",
    from: "a",
    to: "b",
    kind: "inference",
    confidence: 0.82,
    evidence: [{ type: "tx", ref: "0xd4", quote: "within 2 percent" }],
  });
  assert.equal(edgeCaption(guess), "82%");
});

test("markdown export ends with the required footer", () => {
  const markdown = caseToMarkdown(mockCase);
  assert.equal(markdown.trim().split("\n").at(-1), EXPORT_FOOTER);
  assert.match(markdown, /0xa1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1/);
  assert.match(markdown, /https:\/\/example\.com\/official\/mock-statement/);
  assert.match(markdown, /named in source/);
  assert.equal(loadExportCase("missing"), null);
});

test("export route returns markdown for the mock case", async () => {
  const response = await GET(new Request("http://aquila.local/api/cases/mock/export?format=md"), {
    params: Promise.resolve({ id: "mock" }),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/markdown/);
  const body = await response.text();
  assert.equal(body.trim().split("\n").at(-1), EXPORT_FOOTER);

  const missingFormat = await GET(new Request("http://aquila.local/api/cases/mock/export"), {
    params: Promise.resolve({ id: "mock" }),
  });
  assert.equal(missingFormat.status, 400);

  const missingCase = await GET(new Request("http://aquila.local/api/cases/nope/export?format=md"), {
    params: Promise.resolve({ id: "nope" }),
  });
  assert.equal(missingCase.status, 404);
});
