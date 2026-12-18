import assert from "node:assert/strict";
import test from "node:test";
import raw from "../contracts/mock-case.json";
import type { Case, CaseNode } from "../contracts/types";
import {
  HIGH_RISK,
  applyEvent,
  explorerAddr,
  explorerTx,
  initialCaseView,
  isHighRisk,
  isSuspicious,
  shortAddr,
  viewFromCase,
} from "./caseState";

const mock = raw as unknown as Case;

test("shortAddr keeps four leading and four trailing hex digits", () => {
  const address = `0x1234${"0".repeat(32)}abcd`;
  assert.equal(address.length, 42);
  assert.equal(shortAddr(address), "0x1234…abcd");
  assert.equal(shortAddr(`  ${address}  `), "0x1234…abcd");
  assert.equal(shortAddr("0x1234abcd"), "0x1234abcd");
  assert.equal(shortAddr(undefined), "");
  assert.equal(shortAddr(""), "");
});

test("explorer links use the chain host", () => {
  const hash = `0x${"ab".repeat(32)}`;
  const addr = `0x${"cd".repeat(20)}`;
  assert.equal(explorerTx("ethereum", hash), `https://etherscan.io/tx/${hash}`);
  assert.equal(explorerTx("arbitrum", hash), `https://arbiscan.io/tx/${hash}`);
  assert.equal(explorerTx("base", hash), `https://basescan.org/tx/${hash}`);
  assert.equal(explorerTx(undefined, hash), `https://etherscan.io/tx/${hash}`);
  assert.equal(explorerAddr("ethereum", addr), `https://etherscan.io/address/${addr}`);
  assert.equal(explorerAddr("arbitrum", addr), `https://arbiscan.io/address/${addr}`);
  assert.equal(explorerAddr("base", addr), `https://basescan.org/address/${addr}`);
  assert.equal(explorerAddr(undefined, addr), `https://etherscan.io/address/${addr}`);
});

test("isSuspicious is a transfer that touches a high-risk node", () => {
  const mixer = mock.nodes.find((node) => node.id === "n-mixer");
  const transfer = mock.edges.find((edge) => edge.id === "e-fresh-mixer");
  const ordinary = mock.edges.find((edge) => edge.id === "e-seed-hop");
  const claim = mock.edges.find((edge) => edge.id === "e-post-seed");
  assert.ok(mixer?.label);
  assert.ok(transfer);
  assert.ok(ordinary);
  assert.ok(claim);

  assert.equal(isHighRisk(mixer), true);
  assert.equal(isHighRisk(mock.nodes.find((node) => node.id === "n-seed")), false);
  assert.equal(isHighRisk(undefined), false);
  assert.equal(isSuspicious(transfer, mock.nodes), true);
  assert.equal(isSuspicious(ordinary, mock.nodes), false);
  assert.equal(isSuspicious(claim, mock.nodes), false);
  assert.equal(isSuspicious({ ...transfer, kind: "claim" }, mock.nodes), false);

  for (const category of HIGH_RISK) {
    const nodes = mock.nodes.map((node) =>
      node.id === "n-mixer" && node.label ? { ...node, label: { ...node.label, category } } : node,
    );
    assert.equal(isSuspicious(transfer, nodes), true);
  }

  const benign = mock.nodes.map((node) =>
    node.id === "n-mixer" && node.label ? { ...node, label: { ...node.label, category: "defi" as const } } : node,
  );
  assert.equal(isSuspicious(transfer, benign), false);
});

test("applyEvent replays the mock case", () => {
  let state = initialCaseView(mock.id);
  for (const node of mock.nodes) state = applyEvent(state, { event: "node.added", data: { node } });
  assert.equal(state.status, "live");
  assert.deepEqual(state.seed, mock.seed);

  for (const edge of mock.edges) {
    if (edge.status === "downgraded") {
      state = applyEvent(state, { event: "edge.added", data: { edge: { ...edge, status: "proposed" } } });
      state = applyEvent(state, { event: "edge.updated", data: { edge } });
    } else {
      state = applyEvent(state, { event: "edge.added", data: { edge } });
    }
  }
  if (mock.notes) state = applyEvent(state, { event: "notes.ready", data: { notes: mock.notes } });
  for (const event of mock.log) state = applyEvent(state, { event: "agent.event", data: { event } });

  for (const node of mock.nodes) state = applyEvent(state, { event: "node.added", data: { node } });
  for (const edge of mock.edges) state = applyEvent(state, { event: "edge.added", data: { edge } });
  for (const event of mock.log) state = applyEvent(state, { event: "agent.event", data: { event } });

  state = applyEvent(state, {
    event: "case.done",
    data: {
      caseId: mock.id,
      stats: { nodes: mock.nodes.length, edges: mock.edges.length, apiCalls: mock.apiCalls ?? 0 },
    },
  });

  assert.equal(state.status, "done");
  assert.equal(state.nodes.length, 15);
  assert.deepEqual(state.nodes, mock.nodes);
  assert.deepEqual(state.edges, mock.edges);
  assert.deepEqual(state.notes, mock.notes);
  assert.deepEqual(state.log, mock.log);
  assert.equal(state.nodes.find((node) => node.id === "n-post")?.title, "named in source");
  assert.deepEqual(state.stats, {
    nodes: mock.nodes.length,
    edges: mock.edges.length,
    apiCalls: 0,
  });

  const rejected = applyEvent(state, {
    event: "edge.updated",
    data: { edge: { ...mock.edges[0], status: "rejected" } },
  });
  assert.equal(rejected.status, "done");
  assert.equal(rejected.edges.length, state.edges.length);
  assert.equal(rejected.edges[0]?.status, "rejected");
  assert.equal(state.edges[0]?.status, "proposed");

  const failed = applyEvent(state, { event: "case.error", data: { message: "trace failed" } });
  assert.equal(failed.status, "error");
  assert.equal(failed.error, "trace failed");
  assert.equal(failed.nodes.length, mock.nodes.length);

  const fetched = viewFromCase({
    ...mock,
    nodes: [],
    edges: [],
    log: [],
    notes: undefined,
    seed: { address: "0xabcabcabcabcabcabcabcabcabcabcabcabcabca", chains: ["base"], depth: 1 },
  });
  assert.equal(fetched.status, "loading");
  const kept = applyEvent(fetched, {
    event: "node.added",
    data: { node: addressed("0xdefdefdefdefdefdefdefdefdefdefdefdefdefd") },
  });
  assert.equal(kept.seed.address, "0xabcabcabcabcabcabcabcabcabcabcabcabcabca");
  assert.deepEqual(kept.seed.chains, ["base"]);

  let fresh = applyEvent(initialCaseView("case-1"), {
    event: "node.added",
    data: { node: addressed("0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa") },
  });
  fresh = applyEvent(fresh, {
    event: "node.added",
    data: { node: addressed("0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", "n-second") },
  });
  assert.equal(fresh.seed.address, "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  assert.equal(fresh.nodes.length, 2);
});

function addressed(address: string, id = "n-wallet"): CaseNode {
  return {
    id,
    kind: "wallet",
    chain: "ethereum",
    address,
    title: "Wallet",
    addedBy: "tracer",
    createdAt: "2024-06-12T15:00:00.000Z",
  };
}
