import assert from "node:assert/strict";
import test from "node:test";
import mock from "@/contracts/mock-case.json";
import type { Case, CaseEdge, Evidence } from "@/contracts/types";
import { caseToMarkdown } from "./report";

const FOOTER =
  "Investigative aid, not legal evidence. Verify every source before publishing or acting.";

const mockCase = mock as Case;

function txRefs(value: unknown, into: Set<string>) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) txRefs(item, into);
    return;
  }
  const row = value as Partial<Evidence> & Record<string, unknown>;
  if (row.type === "tx" && typeof row.ref === "string") into.add(row.ref);
  for (const child of Object.values(row)) txRefs(child, into);
}

function findingRows(md: string): string[] {
  const section = md.split("## Findings")[1]?.split("## Sources")[0] ?? "";
  return section
    .split("\n")
    .filter((line) => line.startsWith("| ") && !line.startsWith("| Kind") && !line.includes("---"));
}

test("mock case markdown contains the footer, every tx hash, and no rejected edge", () => {
  const md = caseToMarkdown(mockCase);
  const lines = md.trim().split("\n");

  assert.equal(lines.at(-1), FOOTER);
  assert.equal(md.startsWith("# Aquila case mock\n"), true);
  assert.equal(lines.at(-1)?.startsWith(">"), false);

  const hashes = new Set<string>();
  txRefs(mockCase, hashes);
  assert.ok(hashes.size >= 10);
  for (const hash of hashes) assert.ok(md.includes(hash), hash);

  assert.equal(findingRows(md).length, mockCase.edges.length);
  assert.equal(md.includes("rejected"), false);
  assert.ok(md.includes("downgraded"));
  assert.ok(md.includes("named in source"));
  assert.equal(md.includes("example_researcher"), false);

  const bridge = "https://example.com/labels/example-bridge";
  const mixer = "https://example.com/labels/example-mixer";
  assert.ok(md.includes(bridge));
  assert.ok(md.includes(mixer));
  assert.ok(md.includes(`https://etherscan.io/tx/${mockCase.edges[0]?.evidence[0]?.ref}`));

  const arrival = mockCase.edges.find((edge) => edge.id === "e-bridge-arb");
  const baseHop = mockCase.edges.find((edge) => edge.id === "e-fresh-base");
  assert.ok(arrival && baseHop);
  assert.ok(md.includes(`https://arbiscan.io/tx/${arrival.evidence[0]?.ref}`));
  assert.ok(md.includes(`https://basescan.org/tx/${baseHop.evidence[0]?.ref}`));

  const secret = `0x${"de".repeat(32)}`;
  const rejected: CaseEdge = {
    id: "e-rejected-secret",
    from: "n-seed",
    to: "n-hop",
    kind: "transfer",
    status: "rejected",
    addedBy: "fact-checker",
    evidence: [{ type: "tx", ref: secret }],
  };
  const hidden = caseToMarkdown({ ...mockCase, edges: [...mockCase.edges, rejected] });
  assert.equal(hidden.includes(secret), false);
  assert.equal(hidden.includes("rejected"), false);
  assert.equal(findingRows(hidden).length, mockCase.edges.length);
  assert.equal(hidden.trim().split("\n").at(-1), FOOTER);
});

test("a node titled named in source does not leak a name, handle, or quote", () => {
  const c = structuredClone(mockCase);
  const post = c.nodes.find((node) => node.title === "named in source");
  assert.ok(post);
  post.label = {
    name: "Jane Q. Public",
    category: "other",
    source: "https://example.com/x/mock-thread",
  };
  post.meta = {
    handle: "jane_public",
    name: "Jane Q. Public",
    evidence: [
      {
        type: "url",
        ref: "https://example.com/x/mock-thread",
        quote: "Jane Q. Public sent the funds",
      },
    ],
  };
  const edge = c.edges.find((item) => item.id === "e-post-seed");
  assert.ok(edge);
  edge.evidence = [
    {
      type: "url",
      ref: "https://example.com/x/mock-thread",
      quote: "Jane Q. Public sent the funds",
    },
  ];

  const md = caseToMarkdown(c);
  assert.ok(md.includes("named in source"));
  assert.equal(md.includes("Jane Q. Public"), false);
  assert.equal(md.includes("jane_public"), false);
  assert.ok(md.includes("https://example.com/x/mock-thread"));
});
