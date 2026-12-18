import assert from "node:assert/strict";
import test from "node:test";
import { bestBridgeMatch, bridgeConfidence } from "@/tracer/bridge";
import type { Flow } from "@/tracer/select";

const SENDER = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const FRESH = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

function flow(overrides: Partial<Flow>): Flow {
  const time = overrides.time ?? "2024-06-12T12:00:00.000Z";
  const row: Flow = {
    hash: `0x${"11".repeat(32)}`,
    from: SENDER,
    to: "0xcccccccccccccccccccccccccccccccccccccccc",
    time,
    timeMs: Date.parse(time),
    chain: "ethereum",
    value: "1000",
    valueNum: 1000,
    token: "USDC",
    fromIsContract: false,
    toIsContract: true,
    ...overrides,
  };
  if (overrides.timeMs === undefined) row.timeMs = Date.parse(row.time);
  return row;
}

test("confidence is higher for the same address and stays inside 0 to 1", () => {
  assert.equal(bridgeConfidence({ amountDeltaRatio: 0, minutes: 0, sameAddress: true }), 1);
  assert.equal(bridgeConfidence({ amountDeltaRatio: 0.02, minutes: 60, sameAddress: true }), 0.7);
  assert.equal(bridgeConfidence({ amountDeltaRatio: 0, minutes: 0, sameAddress: false }), 0.85);
  assert.equal(bridgeConfidence({ amountDeltaRatio: 0.02, minutes: 60, sameAddress: false }), 0.45);
});

test("matches ±2 percent and 60 minutes, and prefers the same address", () => {
  const source = flow({ hash: `0x${"aa".repeat(32)}`, usd: 1000 });
  const same = flow({
    hash: `0x${"b1".repeat(32)}`,
    chain: "arbitrum",
    from: "0xdddddddddddddddddddddddddddddddddddddddd",
    to: SENDER,
    value: "980",
    valueNum: 980,
    usd: 980,
    time: "2024-06-12T12:50:00.000Z",
  });
  const fresh = flow({
    hash: `0x${"b2".repeat(32)}`,
    chain: "base",
    to: FRESH,
    value: "1000",
    valueNum: 1000,
    usd: 1000,
    time: "2024-06-12T12:01:00.000Z",
  });
  const tooSmall = flow({
    hash: `0x${"b3".repeat(32)}`,
    chain: "arbitrum",
    to: SENDER,
    value: "970",
    valueNum: 970,
    usd: 970,
  });
  const tooLate = flow({
    hash: `0x${"b4".repeat(32)}`,
    chain: "arbitrum",
    to: SENDER,
    value: "1000",
    valueNum: 1000,
    usd: 1000,
    time: "2024-06-12T13:01:00.000Z",
  });
  const sameChain = flow({
    hash: `0x${"b5".repeat(32)}`,
    chain: "ethereum",
    to: SENDER,
    usd: 1000,
  });

  const match = bestBridgeMatch({
    source,
    sender: SENDER,
    candidates: [fresh, tooSmall, tooLate, sameChain, same],
  });
  assert.equal(match?.flow.hash, same.hash);
  assert.equal(match?.sameAddress, true);

  const freshOnly = bestBridgeMatch({ source, sender: SENDER, candidates: [fresh, tooSmall, tooLate] });
  assert.equal(freshOnly?.flow.hash, fresh.hash);
  assert.equal(freshOnly?.sameAddress, false);

  const none = bestBridgeMatch({ source, sender: SENDER, candidates: [tooSmall, tooLate, sameChain] });
  assert.equal(none, null);
});

test("compares USD across token symbols and refuses an unpriced mismatch", () => {
  const source = flow({ token: "ETH", value: "1", valueNum: 1, usd: 1000 });
  const priced = flow({
    hash: `0x${"c1".repeat(32)}`,
    chain: "base",
    token: "USDC",
    to: SENDER,
    value: "990",
    valueNum: 990,
    usd: 990,
  });
  const unpriced = flow({
    hash: `0x${"c2".repeat(32)}`,
    chain: "base",
    token: "DAI",
    to: SENDER,
    value: "1000",
    valueNum: 1000,
  });
  delete unpriced.usd;

  assert.equal(bestBridgeMatch({ source, sender: SENDER, candidates: [priced] })?.flow.hash, priced.hash);
  assert.equal(bestBridgeMatch({ source, sender: SENDER, candidates: [unpriced] }), null);
});
