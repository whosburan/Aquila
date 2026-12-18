import assert from "node:assert/strict";
import test from "node:test";
import { parseSaved, withTrace } from "./savedTraces";

const trace = (id: string, at: number) => ({ id, address: "0xabc", name: "", at });

test("a trace with another round moves to the top and is listed once", () => {
  const list = withTrace(withTrace(withTrace([], trace("a", 1)), trace("b", 2)), trace("a", 3));
  assert.deepEqual(list.map(({ id }) => id), ["a", "b"]);
  // Opening an old one again doesn't change the order.
  assert.deepEqual(withTrace(list, trace("b", 2)).map(({ id }) => id), ["a", "b"]);
});

test("damaged storage gives an empty list, not a broken page", () => {
  for (const raw of [null, "", "{", "{}", "null", '[{"id":1},null]']) assert.deepEqual(parseSaved(raw), [], String(raw));
});
