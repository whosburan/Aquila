import assert from "node:assert/strict";
import test from "node:test";
import { selectCounterparties, type Flow } from "@/tracer/select";

const SUBJECT = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

function flow(overrides: Partial<Flow>): Flow {
  const time = overrides.time ?? "2024-06-12T12:00:00.000Z";
  const row: Flow = {
    hash: `0x${"11".repeat(32)}`,
    from: SUBJECT,
    to: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    time,
    timeMs: Date.parse(time),
    chain: "ethereum",
    value: "100",
    valueNum: 100,
    token: "USDC",
    fromIsContract: false,
    toIsContract: false,
    ...overrides,
  };
  if (overrides.timeMs === undefined) row.timeMs = Date.parse(row.time);
  return row;
}

function hash(byte: string): string {
  return `0x${byte.repeat(32)}`;
}

function address(byte: string): string {
  return `0x${byte.repeat(20)}`;
}

test("keeps both directions, drops dust, and caps at the top 8", () => {
  const rows: Flow[] = [
    flow({ hash: hash("01"), to: address("01"), usd: 10, value: "10", valueNum: 10 }),
    flow({
      hash: hash("03"),
      from: address("03"),
      to: SUBJECT,
      usd: 500,
      value: "500",
      valueNum: 500,
    }),
  ];
  for (let index = 0; index < 8; index += 1) {
    const usd = 100 + index;
    rows.push(
      flow({
        hash: hash((index + 4).toString(16).padStart(2, "0")),
        to: address((index + 4).toString(16).padStart(2, "0")),
        usd,
        value: String(usd),
        valueNum: usd,
      }),
    );
  }

  const selected = selectCounterparties(SUBJECT, rows);
  assert.equal(selected.length, 8);
  assert.equal(selected[0]?.scoreUsd, 500);
  assert.equal(
    selected.some((row) => row.address === address("03")),
    true,
  );
  assert.equal(
    selected.some((row) => row.address === address("01")),
    false,
  );
  assert.equal(
    selected.some((row) => row.scoreUsd === 100),
    false,
  );
});

test("sums USD before the dust check and keeps the largest transfer as the edge", () => {
  const selected = selectCounterparties(SUBJECT, [
    flow({ hash: hash("a1"), to: address("ab"), usd: 30, value: "30", valueNum: 30 }),
    flow({ hash: hash("a2"), to: address("ab"), usd: 30, value: "20", valueNum: 20 }),
  ]);
  assert.equal(selected.length, 1);
  assert.equal(selected[0]?.address, address("ab"));
  assert.equal(selected[0]?.scoreUsd, 60);
  assert.equal(selected[0]?.flow.hash, hash("a1"));
  assert.equal(selected[0]?.flow.value, "30");
});

test("uses 0.1 percent when USD is missing", () => {
  const kept = selectCounterparties(SUBJECT, [
    flow({ hash: hash("b1"), to: address("b1"), value: "9990", valueNum: 9990 }),
    flow({ hash: hash("b2"), to: address("b2"), value: "10", valueNum: 10 }),
  ]);
  assert.deepEqual(
    kept.map((row) => row.address).sort(),
    [address("b1"), address("b2")].sort(),
  );

  const dropped = selectCounterparties(SUBJECT, [
    flow({ hash: hash("b3"), to: address("b3"), value: "9991", valueNum: 9991 }),
    flow({ hash: hash("b4"), to: address("b4"), value: "9", valueNum: 9 }),
  ]);
  assert.deepEqual(
    dropped.map((row) => row.address),
    [address("b3")],
  );
});

test("keeps flows within 30 days of the largest transfer", () => {
  const anchor = Date.parse("2024-06-01T00:00:00.000Z");
  const day = 24 * 60 * 60 * 1000;
  const selected = selectCounterparties(SUBJECT, [
    flow({
      hash: hash("c1"),
      to: address("c1"),
      usd: 1000,
      value: "1000",
      valueNum: 1000,
      time: new Date(anchor).toISOString(),
    }),
    flow({
      hash: hash("c2"),
      to: address("c2"),
      usd: 100,
      value: "100",
      valueNum: 100,
      time: new Date(anchor + 30 * day).toISOString(),
    }),
    flow({
      hash: hash("c3"),
      to: address("c3"),
      usd: 900,
      value: "900",
      valueNum: 900,
      time: new Date(anchor + 30 * day + 1).toISOString(),
    }),
  ]);
  assert.deepEqual(
    selected.map((row) => row.address).sort(),
    [address("c1"), address("c2")].sort(),
  );
});

test("drops a transfer that has no transaction hash", () => {
  const selected = selectCounterparties(SUBJECT, [
    flow({ hash: "0xnot-a-hash", to: address("d1"), usd: 500, value: "500", valueNum: 500 }),
  ]);
  assert.equal(selected.length, 0);
});
