import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { parseTraceArgs } from "@/tracer/cli";

test("parseTraceArgs accepts one chain and an optional depth", () => {
  const address = `0x${"ab".repeat(20)}`;
  assert.deepEqual(parseTraceArgs([address, "ethereum"]), { address, chain: "ethereum", depth: 2 });
  assert.deepEqual(parseTraceArgs([address, "base", "1"]), { address, chain: "base", depth: 1 });
  assert.equal(parseTraceArgs([]), null);
  assert.equal(parseTraceArgs([address, "solana"]), null);
  assert.equal(parseTraceArgs(["seed", "ethereum"]), null);
  assert.equal(parseTraceArgs([address, "ethereum", "3"]), null);
});

test("cli exits with usage when the chain is missing", () => {
  const tsx = path.join(process.cwd(), "node_modules", ".bin", "tsx");
  const result = spawnSync(tsx, ["src/tracer/cli.ts"], { encoding: "utf8", cwd: process.cwd() });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /usage: tsx src\/tracer\/cli.ts/);
});
