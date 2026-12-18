import assert from "node:assert/strict";
import test from "node:test";
import type { AgentEvent, AgentName } from "@/contracts/types";
import { clockText, progressOf } from "./progress";

const T0 = Date.parse("2026-12-18T15:00:00.000Z");
const event = (seconds: number, agent: AgentName, action: string, extra: Partial<AgentEvent> = {}): AgentEvent => ({
  at: new Date(T0 + seconds * 1000).toISOString(), agent, action, ...extra,
});
const run = [
  event(0, "orchestrator", "start"),
  event(0, "osint", "search", { busy: true }),
  event(0, "tracer", "start", { busy: true, progress: { done: 0, total: 2 } }),
  event(6, "tracer", "read", { busy: true, progress: { done: 1, total: 2 } }),
  event(9, "tracer", "read", { busy: true, progress: { done: 2, total: 12 } }),
  event(25, "tracer", "trace"),
  event(26, "labeler", "label"),
  event(27, "analyst", "draft"),
  event(50, "osint", "done"),
  event(51, "analyst", "writing", { busy: true }),
  event(70, "analyst", "notes"),
  event(71, "fact-checker", "verdict"),
];
const seen = (count: number, seconds: number, status: "live" | "done" | "error" = "live") =>
  progressOf({ log: run.slice(0, count), status }, T0 + seconds * 1000);

test("the bar moves while nothing is reported, and never finishes early", () => {
  const quiet = [1, 5, 15, 40, 300].map((seconds) => seen(3, seconds).share);
  for (let i = 1; i < quiet.length; i++) assert.ok(quiet[i] > quiet[i - 1], quiet.join(" "));
  assert.ok(quiet.at(-1)! < 0.75);
});

test("the bar never goes back when more wallets are found or a part ends", () => {
  let before = 0;
  for (let count = 1; count <= run.length; count++) {
    const { share } = seen(count, (Date.parse(run[count - 1].at) - T0) / 1000);
    assert.ok(share >= before - 0.02, `${count}: ${before} -> ${share}`);
    before = Math.max(before, share);
  }
  assert.ok(before > 0.95 && before < 1);
  assert.equal(seen(run.length, 75, "done").share, 1);
});

test("parts that run together are shown together, and a draft does not start the notes", () => {
  const early = seen(5, 10);
  assert.deepEqual(early.stages.map((s) => s.state), ["active", "waiting", "active", "waiting", "waiting"]);
  assert.deepEqual(early.working.map((e) => e.agent), ["osint", "tracer"]);
  const later = seen(8, 30);
  assert.deepEqual(later.stages.map((s) => s.state), ["done", "done", "active", "waiting", "waiting"]);
  assert.deepEqual(later.working.map((e) => e.agent), ["osint"]);
  assert.deepEqual(seen(4, 10, "error").working, []);
});

test("time is shown as minutes and seconds", () => {
  assert.equal(clockText(77_400), "1:17");
  assert.equal(clockText(5_000), "0:05");
  assert.equal(seen(6, -100).elapsedMs, 25_000);
});
