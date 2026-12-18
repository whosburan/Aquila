import assert from "node:assert/strict";
import test from "node:test";
import mock from "@/contracts/mock-case.json";
import { caseSchema } from "@/contracts/schemas";
import type { CaseEdge, CaseNode } from "@/contracts/types";
import { GET } from "../app/api/cases/[id]/export/route";
import { NODE_HEIGHT, placeNodes } from "./layout";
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

test("lanes stack cards in a column and wrap after eight rows", () => {
  const nodes = [
    node({ id: "eth", chain: "ethereum" }),
    node({ id: "eth-2", chain: "ethereum" }),
    node({ id: "arb", chain: "arbitrum" }),
    node({ id: "base", chain: "base" }),
    node({ id: "story", chain: undefined, kind: "article", title: "Story" }),
  ];
  const { positions } = placeNodes(nodes, [
    edge({ id: "e1", from: "eth", to: "arb" }),
    edge({ id: "e2", from: "arb", to: "base", kind: "inference", confidence: 0.5 }),
  ]);
  assert.ok(positions.get("eth")!.y < positions.get("arb")!.y);
  assert.ok(positions.get("arb")!.y < positions.get("base")!.y);
  assert.ok(positions.get("story")!.y < positions.get("eth")!.y);
  assert.equal(positions.get("eth")!.x, positions.get("eth-2")!.x);
  assert.notEqual(positions.get("eth")!.y, positions.get("eth-2")!.y);

  const column = Array.from({ length: 9 }, (_, index) => node({ id: `c${index}`, chain: "ethereum" }));
  const wrapped = placeNodes(column, []);
  const ys = column.map((item) => wrapped.positions.get(item.id)!.y);
  const xs = column.map((item) => wrapped.positions.get(item.id)!.x);
  assert.equal(new Set(ys).size, 8);
  assert.ok(Math.max(...xs) > Math.min(...xs));
  const ethLane = wrapped.lanes.find((lane) => lane.id === "ethereum");
  assert.ok(ethLane);
  assert.ok(ethLane.height < 36 + 9 * NODE_HEIGHT + 8 * 18 + 16);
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

test("the agent log keeps events that share a time but not a detail", () => {
  let state = emptyBoard();
  const first = { at: "2024-06-12T15:00:00.000Z", agent: "tracer" as const, action: "trace.hop", detail: "one" };
  const second = { ...first, detail: "two" };
  state = applySse(state, "agent.event", { event: first });
  state = applySse(state, "agent.event", { event: second });
  state = applySse(state, "agent.event", { event: second });
  assert.equal(state.log.length, 2);
  assert.equal(state.log[1]?.detail, "two");
});

test("rejected strings are listed apart from the report", () => {
  const rejected = {
    ...mockCase,
    edges: [
      ...mockCase.edges,
      {
        ...mockCase.edges[0],
        id: "e-rejected",
        status: "rejected" as const,
      },
    ],
  };
  const markdown = caseToMarkdown(rejected);
  const strings = markdown.split("## Rejected")[0] ?? "";
  assert.match(markdown, /## Rejected/);
  assert.equal(strings.includes("e-rejected"), false);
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
