import assert from "node:assert/strict";
import test from "node:test";
import { takeRun } from "./run-limit";

test("rounds are counted per hour, and only when a limit is set", () => {
  for (let i = 0; i < 100; i++) assert.equal(takeRun(0, NaN), 0);
  assert.equal(takeRun(0, 2), 0);
  assert.equal(takeRun(600_000, 2), 0);
  assert.equal(takeRun(1_200_000, 2), 40);
  // The first one is an hour old, so its place is free again.
  assert.equal(takeRun(3_600_000, 2), 0);
});
