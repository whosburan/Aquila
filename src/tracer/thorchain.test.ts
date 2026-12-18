import assert from "node:assert/strict";
import test from "node:test";
import type { CaseEdge } from "@/contracts/types";
import { confirmSwap } from "./thorchain";

const HASH = `0x${"ab".repeat(32)}`;
const swap = (): CaseEdge => ({
  id: "swap", from: "a", to: "b", kind: "inference", confidence: 0.95, status: "proposed", addedBy: "bridge-hunter",
  evidence: [{ type: "tx", ref: HASH }],
});
const answer = (body: unknown, status = 200) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const paid = (address: string, status = "success") => ({
  actions: [{ status, out: [{ address, coins: [{ asset: "BTC.BTC", amount: "645331071" }] }, { address: "thor1x", coins: [{ asset: "THOR.RUNE", amount: "9" }] }] }],
});

test("a recorded payout is added as proof", async () => {
  const edge = swap();
  assert.equal(await confirmSwap(edge, "bc1qme", answer(paid("bc1qme"))), 6.45331071);
  assert.equal(edge.confidence, 0.99);
  assert.match(edge.evidence[1].ref, /^https:\/\/.*txid=ABAB/);
});

test("no payout, another address, or an outage changes nothing", async () => {
  for (const fetcher of [answer({ actions: [] }), answer(paid("bc1qother")), answer(paid("bc1qme", "refund")), answer({}, 500)]) {
    const edge = swap();
    assert.equal(await confirmSwap(edge, "bc1qme", fetcher), null);
    assert.deepEqual(edge, swap());
  }
});
