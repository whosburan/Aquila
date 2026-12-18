import assert from "node:assert/strict";
import test from "node:test";
import mock from "./mock-case.json";
import { caseSchema } from "./schemas";
import { LIMITS } from "./types";

test("mock case matches the contract", () => {
  const parsed = caseSchema.parse(mock);
  assert.equal(parsed.nodes.length, 15);
  assert.ok(parsed.nodes.length <= LIMITS.maxNodes);
  assert.ok(parsed.edges.length <= LIMITS.maxEdges);

  const kinds = new Set(parsed.edges.map((edge) => edge.kind));
  assert.deepEqual([...kinds].sort(), ["claim", "inference", "transfer"]);
  assert.ok(parsed.edges.some((edge) => edge.status === "downgraded"));
  assert.ok(parsed.notes);

  for (const edge of parsed.edges) {
    assert.ok(edge.evidence.length >= 1, edge.id);
    if (edge.kind === "inference") {
      assert.equal(typeof edge.confidence, "number");
    }
  }

  for (const node of parsed.nodes) {
    if (node.kind === "article" || node.kind === "post" || node.kind === "note") {
      const evidence = node.meta?.evidence;
      assert.ok(Array.isArray(evidence) && evidence.length >= 1, node.id);
    }
    if (node.kind === "wallet" || node.kind === "contract") {
      assert.ok(node.address, node.id);
    }
    if (node.label) {
      assert.match(node.label.source, /^https:\/\//);
    }
  }
});
