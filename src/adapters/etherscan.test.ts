import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import unverified from "@/adapters/fixtures/etherscan-unverified.json";
import verified from "@/adapters/fixtures/etherscan-verified.json";
import { etherscanSourceUrl, getContractSource } from "@/adapters/etherscan";

function randomAddress(): string {
  return `0x${crypto.randomBytes(20).toString("hex")}`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

test("getsourcecode uses the Etherscan V2 URL and caches it", async () => {
  const address = randomAddress();
  const urls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    urls.push(String(input));
    return json(verified);
  };
  const deps = { fetchImpl, apiKey: "test-key", now: new Date("2026-12-18T12:00:00.000Z") };
  const first = await getContractSource({ chain: "ethereum", address }, deps);
  const second = await getContractSource({ chain: "ethereum", address }, deps);
  assert.deepEqual(first, { verified: true, name: "Token" });
  assert.deepEqual(second, { verified: true, name: "Token" });
  assert.equal(urls.length, 1);
  assert.equal(urls[0], etherscanSourceUrl("ethereum", address, "test-key"));
  assert.match(urls[0] ?? "", /chainid=1/);
  assert.match(urls[0] ?? "", /module=contract/);
  assert.match(urls[0] ?? "", /action=getsourcecode/);
  assert.doesNotMatch(urls[0] ?? "", /txlist|tokentx/);
});

test("source lookup failures return verified false", async () => {
  const cases: Array<{ body: unknown; status: number; name: string }> = [
    { name: "unverified", body: unverified, status: 200 },
    { name: "status zero", body: { status: "0", result: "not verified" }, status: 200 },
    { name: "http", body: { status: "1", result: [] }, status: 500 },
    { name: "broken", body: "not-json", status: 200 },
  ];

  for (const item of cases) {
    const address = randomAddress();
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      if (item.name === "broken") return new Response("not-json", { status: 200 });
      return json(item.body, item.status);
    };
    const deps = { fetchImpl, apiKey: "test-key" };
    assert.deepEqual(await getContractSource({ chain: "arbitrum", address }, deps), { verified: false });
    assert.deepEqual(await getContractSource({ chain: "arbitrum", address }, deps), { verified: false });
    // An outage is asked again, an answer is not.
    assert.equal(calls, item.name === "http" ? 2 : 1, item.name);
  }

  const address = randomAddress();
  const fetchImpl: typeof fetch = async () => {
    throw new Error("offline");
  };
  assert.deepEqual(
    await getContractSource({ chain: "base", address }, { fetchImpl, apiKey: "test-key" }),
    { verified: false },
  );
});
