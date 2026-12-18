import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import type { LookupLabelResult } from "@/contracts/tools";
import { LIMITS, type Chain } from "@/contracts/types";
import { trace, type TraceResult } from "@/tracer/trace";

function randomAddress(): string {
  return `0x${crypto.randomBytes(20).toString("hex")}`;
}

function hashOf(n: number): string {
  return `0x${n.toString(16).padStart(64, "0")}`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

function resourceOf(url: string): "tx" | "token" | "internal" | "other" {
  const path = url.split("?")[0] ?? url;
  if (path.endsWith("/token-transfers")) return "token";
  if (path.endsWith("/internal-transactions")) return "internal";
  if (path.endsWith("/transactions")) return "tx";
  return "other";
}

function addressIn(url: string): string {
  return url.match(/addresses\/(0x[0-9a-f]{40})\//i)?.[1]?.toLowerCase() ?? "";
}

function chainIn(url: string): string {
  return url.match(/blockscout.com\/(\d+)\//)?.[1] ?? "";
}

function native(
  from: string,
  to: string,
  usd: number,
  n: number,
  time = "2024-06-12T12:00:00.000Z",
  contract = false,
) {
  return {
    timestamp: time,
    status: "ok",
    exchange_rate: String(usd),
    hash: hashOf(n),
    value: "1000000000000000000",
    from: { hash: from, is_contract: false },
    to: { hash: to, is_contract: contract },
  };
}

function token(
  from: string,
  to: string,
  amount: number,
  n: number,
  time = "2024-06-12T12:00:00.000Z",
  extras?: { symbol?: string; rate?: string; contract?: boolean },
) {
  return {
    timestamp: time,
    tx_hash: hashOf(n),
    from: { hash: from, is_contract: false },
    to: { hash: to, is_contract: extras?.contract ?? false },
    token: {
      symbol: extras?.symbol ?? "USDC",
      decimals: "6",
      type: "ERC-20",
      address: `0x${"d".repeat(40)}`,
      ...(extras?.rate ? { exchange_rate: extras.rate } : {}),
    },
    total: { decimals: "6", value: String(amount * 1_000_000) },
  };
}

function internal(
  from: string,
  to: string,
  usd: number,
  n: number,
  time = "2024-06-12T12:00:00.000Z",
) {
  return {
    timestamp: time,
    success: true,
    transaction_hash: hashOf(n),
    exchange_rate: String(usd),
    value: "1000000000000000000",
    from: { hash: from, is_contract: true },
    to: { hash: to, is_contract: false },
    type: "call",
  };
}

function assertGraph(result: TraceResult): void {
  assert.ok(result.nodes.length <= LIMITS.maxNodes);
  assert.ok(result.nodes.length > 0);
  assert.ok(result.edges.length <= LIMITS.maxEdges);
  assert.ok(result.apiCalls <= LIMITS.maxApiCalls);
  for (const edge of result.edges) {
    assert.ok(edge.evidence.length >= 1, edge.id);
    for (const item of edge.evidence) {
      if (item.type === "tx") assert.match(item.ref, /^0x[0-9a-f]{64}$/);
      if (item.quote) assert.ok(item.quote.split(/\s+/).filter(Boolean).length <= 25);
    }
    if (edge.kind === "transfer") assert.equal(edge.addedBy, "tracer");
    if (edge.kind === "inference") {
      assert.equal(edge.addedBy, "bridge-hunter");
      assert.equal(edge.kind, "inference");
      assert.equal(typeof edge.confidence, "number");
      assert.ok((edge.confidence ?? -1) >= 0 && (edge.confidence ?? 2) <= 1);
    }
  }
}

test("trace keeps native, token, and internal flows in both directions", async () => {
  const seed = randomAddress();
  const out = randomAddress();
  const incoming = randomAddress();
  const stable = randomAddress();
  const called = randomAddress();
  let hash = 1;
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    const who = addressIn(url);
    if (who !== seed) return json({ items: [] });
    const resource = resourceOf(url);
    if (resource === "tx") {
      return json({
        items: [
          native(seed, out, 2000, hash++),
          native(incoming, seed, 1000, hash++),
        ],
      });
    }
    if (resource === "token") return json({ items: [token(seed, stable, 5000, hash++, undefined, { rate: "1" })] });
    if (resource === "internal") return json({ items: [internal(called, seed, 800, hash++)] });
    return json({ items: [] });
  };

  const result = await trace(
    { address: seed, chains: ["ethereum"], depth: 1 },
    { fetchImpl, apiKey: "test-key", now: new Date("2026-06-01T00:00:00.000Z") },
  );
  assertGraph(result);
  assert.equal(result.edges.length, 4);
  const tokens = result.edges.map((edge) => edge.amount?.token).sort();
  assert.deepEqual(tokens, ["ETH", "ETH", "ETH", "USDC"]);
  assert.ok(result.edges.some((edge) => edge.from.endsWith(incoming) && edge.to.endsWith(seed)));
  assert.ok(result.edges.some((edge) => edge.from.endsWith(seed) && edge.to.endsWith(out)));
  assert.ok(result.edges.some((edge) => edge.amount?.token === "USDC" && edge.amount.usd === 5000));
});

test("trace drops dust, old flows, and transfers with no hash", async () => {
  const seed = randomAddress();
  const rich = randomAddress();
  const dust = randomAddress();
  const recent = randomAddress();
  const stale = randomAddress();
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (addressIn(url) !== seed || resourceOf(url) !== "tx") return json({ items: [] });
    return json({
      items: [
        native(seed, rich, 1000, 11, "2024-06-01T00:00:00.000Z"),
        native(seed, dust, 40, 12, "2024-06-02T00:00:00.000Z"),
        native(seed, recent, 200, 13, "2024-06-20T00:00:00.000Z"),
        native(seed, stale, 800, 14, "2024-08-01T00:00:00.000Z"),
        { ...native(seed, randomAddress(), 5000, 15), hash: "missing" },
      ],
    });
  };

  const result = await trace(
    { address: seed, chains: ["ethereum"], depth: 1 },
    { fetchImpl, apiKey: "test-key" },
  );
  assertGraph(result);
  const addresses = result.nodes.map((node) => node.address);
  assert.ok(addresses.includes(rich));
  assert.ok(addresses.includes(recent));
  assert.equal(addresses.includes(dust), false);
  assert.equal(addresses.includes(stale), false);
  assert.equal(result.edges.length, 2);
  assert.ok(result.edges.every((edge) => edge.evidence[0]?.ref !== "missing"));
});

test("a null label is normal and terminal labels are not expanded", async () => {
  const seed = randomAddress();
  const exchange = randomAddress();
  const exploiter = randomAddress();
  const urls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    if (addressIn(url) !== seed || resourceOf(url) !== "tx") return json({ items: [] });
    return json({
      items: [
        native(seed, exchange, 1000, 21, "2024-06-12T12:00:00.000Z", true),
        native(seed, exploiter, 900, 22),
      ],
    });
  };
  const lookup = ({ address }: { chain: Chain; address: string }): LookupLabelResult | null => {
    if (address === exchange) {
      return { name: "Example Exchange", category: "exchange", source: "https://example.com/exchange" };
    }
    if (address === exploiter) {
      return { name: "Example Exploiter", category: "exploiter", source: "https://example.com/exploiter" };
    }
    return null;
  };

  const labeled = await trace(
    { address: seed, chains: ["ethereum"], depth: 2 },
    { fetchImpl, apiKey: "test-key", lookup },
  );
  assertGraph(labeled);
  assert.equal(urls.some((url) => url.includes(exchange)), false);
  assert.equal(urls.some((url) => url.includes(`/addresses/${exploiter}/`)), true);
  const exchangeNode = labeled.nodes.find((node) => node.address === exchange);
  assert.equal(exchangeNode?.label?.category, "exchange");
  assert.equal(exchangeNode?.kind, "contract");
  assert.equal(labeled.edges.length, 2);

  const plainSeed = randomAddress();
  const other = randomAddress();
  const plain = await trace(
    { address: plainSeed, chains: ["ethereum"], depth: 1 },
    {
      apiKey: "test-key",
      fetchImpl: async (input) => {
        const url = String(input);
        if (addressIn(url) !== plainSeed || resourceOf(url) !== "tx") return json({ items: [] });
        return json({ items: [native(plainSeed, other, 100, 23)] });
      },
    },
  );
  assertGraph(plain);
  assert.equal(plain.nodes.find((node) => node.address === other)?.label, undefined);
});

test("depth 2 does not fetch the second hop", async () => {
  const seed = randomAddress();
  const hop = randomAddress();
  const next = randomAddress();
  const urls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    const who = addressIn(url);
    if (resourceOf(url) !== "tx") return json({ items: [] });
    if (who === seed) return json({ items: [native(seed, hop, 1000, 31)] });
    if (who === hop) return json({ items: [native(hop, next, 900, 32)] });
    return json({ items: [native(who, randomAddress(), 800, 33)] });
  };

  const result = await trace(
    { address: seed, chains: ["ethereum"], depth: 2 },
    { fetchImpl, apiKey: "test-key" },
  );
  assertGraph(result);
  assert.equal(urls.some((url) => url.includes(`/addresses/${hop}/`)), true);
  assert.equal(urls.some((url) => url.includes(`/addresses/${next}/`)), false);
  assert.equal(result.edges.length, 2);
});

test("a second trace of the same URLs makes no new calls", async () => {
  const seed = randomAddress();
  const other = randomAddress();
  let calls = 0;
  const fetchImpl: typeof fetch = async (input) => {
    calls += 1;
    const url = String(input);
    if (addressIn(url) !== seed || resourceOf(url) !== "tx") return json({ items: [] });
    return json({ items: [native(seed, other, 250, 41)] });
  };
  const deps = { fetchImpl, apiKey: "test-key", now: new Date("2026-06-02T00:00:00.000Z") };
  const first = await trace({ address: seed, chains: ["ethereum"], depth: 1 }, deps);
  const after = calls;
  const second = await trace({ address: seed, chains: ["ethereum"], depth: 1 }, deps);
  assertGraph(first);
  assert.equal(first.apiCalls, 3);
  assert.equal(second.apiCalls, 0);
  assert.equal(second.edges.length, 1);
  assert.equal(calls, after);
});

test("a missing Blockscout key is reported before the empty trace", async () => {
  const prior = process.env.BLOCKSCOUT_API_KEY;
  delete process.env.BLOCKSCOUT_API_KEY;
  try {
    const fetchImpl: typeof fetch = async () => new Response("no", { status: 401 });
    const result = await trace({ address: randomAddress(), chains: ["ethereum"], depth: 1 }, { fetchImpl });
    assert.equal(result.edges.length, 0);
    assert.ok(result.warnings.includes("BLOCKSCOUT_API_KEY is unset"));
    assert.ok(result.warnings.includes("ethereum Blockscout request failed"));
  } finally {
    if (prior === undefined) delete process.env.BLOCKSCOUT_API_KEY;
    else process.env.BLOCKSCOUT_API_KEY = prior;
  }
});

test("a chain our key cannot read costs one call and the other chain still traces", async () => {
  const seed = randomAddress();
  const other = randomAddress();
  const urls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    if (chainIn(url) === "8453") return new Response("no", { status: 402 });
    if (addressIn(url) !== seed || resourceOf(url) !== "tx") return json({ items: [] });
    return json({ items: [native(seed, other, 300, 51)] });
  };

  const result = await trace(
    { address: seed, chains: ["ethereum", "base"], depth: 1 },
    { fetchImpl, apiKey: "test-key" },
  );
  assertGraph(result);
  assert.equal(result.edges.length, 1);
  assert.ok(result.warnings.includes("base Blockscout request failed"));
  assert.equal(urls.filter((url) => url.includes("/8453/") && url.includes("/token-transfers")).length, 0);
  const baseTx = urls.filter((url) => {
    const path = url.split("?")[0] ?? "";
    return path.includes("/8453/") && path.endsWith("/transactions");
  });
  assert.equal(baseTx.length, 1);
});

test("bridge hunter emits an inference and never a transfer", async () => {
  const seed = randomAddress();
  const hop = randomAddress();
  const bridge = randomAddress();
  const urls: string[] = [];
  const arrived = "2024-06-12T12:10:00.000Z";
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    const who = addressIn(url);
    const chain = chainIn(url);
    if (resourceOf(url) !== "token") return json({ items: [] });
    if (chain === "1" && who === seed) return json({ items: [token(seed, hop, 5000, 61, undefined, { rate: "1" })] });
    if (chain === "1" && who === hop) {
      return json({
        items: [token(hop, bridge, 1000, 62, "2024-06-12T12:00:00.000Z", { contract: true, rate: "1" })],
      });
    }
    if (chain === "42161" && who === hop) {
      return json({
        items: [token(randomAddress(), hop, 990, 63, arrived, { rate: "1" })],
      });
    }
    return json({ items: [] });
  };
  const lookup = ({ address }: { chain: Chain; address: string }): LookupLabelResult | null =>
    address === bridge
      ? { name: "Example Bridge", category: "bridge", source: "https://example.com/bridge" }
      : null;

  const result = await trace(
    { address: seed, chains: ["ethereum", "arbitrum"], depth: 2 },
    { fetchImpl, apiKey: "test-key", lookup },
  );
  assertGraph(result);
  const guess = result.edges.find((edge) => edge.addedBy === "bridge-hunter");
  assert.ok(guess);
  assert.equal(guess?.kind, "inference");
  assert.equal(guess?.from, `ethereum:${bridge}`);
  assert.equal(guess?.to, `arbitrum:${hop}`);
  assert.equal(guess?.evidence.some((item) => item.ref === hashOf(62)), true);
  assert.equal(guess?.evidence.some((item) => item.ref === hashOf(63)), true);
  assert.equal(
    result.edges.some((edge) => edge.addedBy === "bridge-hunter" && edge.kind === "transfer"),
    false,
  );
  assert.equal(urls.some((url) => url.includes(`/addresses/${bridge}/`)), false);
  assert.equal(urls.some((url) => chainIn(url) === "42161" && addressIn(url) === hop), true);
  const bridgeNode = result.nodes.find((node) => node.address === bridge);
  assert.equal(bridgeNode?.kind, "contract");
  assert.equal(bridgeNode?.label?.category, "bridge");

  const lateSeed = randomAddress();
  const lateHop = randomAddress();
  const lateBridge = randomAddress();
  const late = await trace(
    { address: lateSeed, chains: ["ethereum", "arbitrum"], depth: 2 },
    {
      apiKey: "test-key",
      lookup: ({ address }) =>
        address === lateBridge
          ? { name: "Example Bridge", category: "bridge", source: "https://example.com/bridge" }
          : null,
      fetchImpl: async (input) => {
        const url = String(input);
        const who = addressIn(url);
        const chain = chainIn(url);
        if (resourceOf(url) !== "token") return json({ items: [] });
        if (chain === "1" && who === lateSeed) return json({ items: [token(lateSeed, lateHop, 4000, 71, undefined, { rate: "1" })] });
        if (chain === "1" && who === lateHop) {
          return json({ items: [token(lateHop, lateBridge, 1000, 72, "2024-06-12T12:00:00.000Z", { contract: true, rate: "1" })] });
        }
        if (chain === "42161" && who === lateHop) {
          return json({ items: [token(randomAddress(), lateHop, 990, 73, "2024-06-12T15:00:00.000Z", { rate: "1" })] });
        }
        return json({ items: [] });
      },
    },
  );
  assert.equal(
    late.edges.some((edge) => edge.kind === "inference"),
    false,
  );
});

test("largest flows are expanded first and the shared budget stops at 200 calls", async () => {
  const salt = BigInt(`0x${crypto.randomBytes(8).toString("hex")}`) << 80n;
  const seed = `0x${(salt + 1n).toString(16).padStart(40, "0")}`;
  const child = (parent: string, chain: string, index: number) => {
    const offset = chain === "1" ? 10_000n : chain === "42161" ? 20_000n : 30_000n;
    return `0x${(BigInt(parent) + offset + BigInt(index)).toString(16).padStart(40, "0")}`;
  };
  const calls: string[] = [];
  const pages = new Map<string, number>();
  let hash = 1000;
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    const path = url.split("?")[0] ?? url;
    const seen = pages.get(path) ?? 0;
    pages.set(path, seen + 1);
    const next = seen < 2 ? { block_number: seen + 1, index: 0 } : null;
    if (resourceOf(url) !== "tx") return json({ items: [], next_page_params: next });
    const who = addressIn(url);
    const chain = chainIn(url);
    const items =
      who === seed
        ? Array.from({ length: 8 }, (_, index) => {
            const usd = chain === "42161" ? 10_000 - index : chain === "1" ? 100 : 80;
            return native(who, child(who, chain, index), usd, hash++);
          })
        : [native(who, child(who, chain, 50_000), 1000, hash++)];
    return json({ items, next_page_params: next });
  };

  const result = await trace(
    { address: seed, chains: ["ethereum", "arbitrum", "base"], depth: 2 },
    { fetchImpl, apiKey: "test-key" },
  );
  assertGraph(result);
  assert.equal(result.apiCalls, LIMITS.maxApiCalls);

  const first = (chain: string, address: string) =>
    calls.findIndex((url) => chainIn(url) === chain && addressIn(url) === address);
  const arbChild = child(seed, "42161", 0);
  const ethChild = child(seed, "1", 0);
  const baseChild = child(seed, "8453", 0);
  const baseLast = child(seed, "8453", 7);
  assert.ok(first("1", seed) >= 0);
  assert.ok(first("42161", seed) < first("42161", arbChild));
  assert.ok(first("8453", seed) < first("42161", arbChild));
  assert.ok(first("42161", arbChild) < first("1", ethChild));
  assert.ok(first("1", ethChild) < first("8453", baseChild));
  assert.equal(first("8453", baseLast), -1);
  for (let index = 0; index < 8; index += 1) {
    assert.ok(first("42161", child(seed, "42161", index)) >= 0);
  }
});

test("the node cap stops the trace cleanly", async () => {
  const salt = BigInt(`0x${crypto.randomBytes(8).toString("hex")}`) << 80n;
  let seq = 1n;
  const addr = () => `0x${(salt + seq++).toString(16).padStart(40, "0")}`;
  const seed = addr();
  const kids = new Map<string, string[]>();
  const children = (parent: string) => {
    const existing = kids.get(parent);
    if (existing) return existing;
    const list = Array.from({ length: 8 }, () => addr());
    kids.set(parent, list);
    return list;
  };
  let hash = 5000;
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (resourceOf(url) !== "tx") return json({ items: [] });
    const who = addressIn(url);
    return json({
      items: children(who).map((to) => native(who, to, 1000, hash++)),
    });
  };

  const result = await trace(
    { address: seed, chains: ["ethereum"], depth: 2 },
    { fetchImpl, apiKey: "test-key" },
  );
  assertGraph(result);
  assert.equal(result.nodes.length, LIMITS.maxNodes);
  assert.ok(result.apiCalls < LIMITS.maxApiCalls);
  assert.ok(result.edges.length < LIMITS.maxEdges);
});

test("one failing wallet is skipped and the rest of the trail is followed", async () => {
  const [seed, broken, flaky, next] = Array.from({ length: 4 }, randomAddress);
  const tries = new Map<string, number>();
  const result = await trace(
    { address: seed, chains: ["ethereum"], depth: 2 },
    {
      apiKey: "test-key",
      fetchImpl: async (input) => {
        const url = String(input);
        const who = addressIn(url);
        const seen = (tries.get(url) ?? 0) + 1;
        tries.set(url, seen);
        if (who === broken || (who === flaky && seen === 1)) return new Response("no", { status: 500 });
        if (resourceOf(url) !== "tx") return json({ items: [] });
        if (who === seed) return json({ items: [native(seed, broken, 2000, 81), native(seed, flaky, 1000, 82)] });
        return json({ items: who === flaky ? [native(flaky, next, 900, 83)] : [] });
      },
    },
  );
  assertGraph(result);
  assert.ok(result.nodes.some((node) => node.address === next));
  assert.equal(result.warnings.filter((warning) => warning.includes("skipped")).length, 1);
  assert.equal(result.warnings.some((warning) => warning.includes("request failed")), false);
});

test("a line shows the total of its transfers with every hash as a receipt", async () => {
  const [seed, to] = [randomAddress(), randomAddress()];
  const result = await trace(
    { address: seed, chains: ["ethereum"], depth: 1 },
    {
      apiKey: "test-key",
      fetchImpl: async (input) =>
        json({ items: resourceOf(String(input)) === "tx" ? [91, 92, 93].map((n) => native(seed, to, 1000, n)) : [] }),
    },
  );
  assert.equal(result.edges.length, 1);
  assert.equal(result.edges[0].amount?.value, "3");
  assert.equal(result.edges[0].amount?.usd, 3000);
  assert.equal(result.edges[0].evidence.length, 3);
});

test("past prices are used, scam tokens are ignored, and money is followed one way", async () => {
  const [seed, hop, next, stranger, spam] = Array.from({ length: 5 }, randomAddress);
  const result = await trace(
    { address: seed, chains: ["ethereum"], depth: 2 },
    {
      apiKey: "test-key",
      fetchImpl: async (input) => {
        const url = String(input);
        const who = addressIn(url);
        if (resourceOf(url) === "token" && who === seed)
          return json({ items: [token(spam, seed, 9_000_000, 101, undefined, { symbol: "ETH" })] });
        if (resourceOf(url) !== "tx") return json({ items: [] });
        if (who === seed) return json({ items: [{ ...native(seed, hop, 1400, 102), historic_exchange_rate: "2100" }] });
        if (who === hop) return json({ items: [native(hop, next, 900, 103), native(stranger, hop, 5000, 104)] });
        return json({ items: [] });
      },
    },
  );
  const seen = result.nodes.map((node) => node.address);
  assert.equal(result.edges[0].amount?.usd, 2100);
  assert.ok(seen.includes(next));
  assert.equal(seen.includes(stranger), false);
  assert.equal(seen.includes(spam), false);
});

test("money is not followed out of a wallet before it arrived, or back after it left", async () => {
  const [seed, payer, late, early, hop, before] = Array.from({ length: 6 }, randomAddress);
  const day = (n: number) => `2024-06-${String(n).padStart(2, "0")}T12:00:00.000Z`;
  const result = await trace(
    { address: seed, chains: ["ethereum"], depth: 2 },
    {
      apiKey: "test-key",
      fetchImpl: async (input) => {
        const url = String(input);
        const who = addressIn(url);
        if (resourceOf(url) !== "tx") return json({ items: [] });
        if (who === seed) return json({ items: [native(payer, seed, 1000, 121, day(10)), native(seed, hop, 900, 122, day(12))] });
        if (who === payer) return json({ items: [native(early, payer, 1000, 123, day(9)), native(late, payer, 5000, 124, day(11))] });
        if (who === hop) return json({ items: [native(hop, before, 5000, 125, day(11))] });
        return json({ items: [] });
      },
    },
  );
  const seen = result.nodes.map((node) => node.address);
  assert.ok(seen.includes(early));
  assert.equal(seen.includes(late), false);
  assert.equal(seen.includes(before), false);
});

test("a THORChain deposit is followed to the Bitcoin address in its memo", async () => {
  const seed = randomAddress();
  const router = "0xd37bbe5744d730a1d98d8dc97c42f0ca46ad7146";
  const bitcoin = "bc1qcpylyx6w4mqfks9ehun7mwqmq3ndgf8nd2mkpj";
  const deposit = (n: number) => {
    const item = native(seed, router, 2000, n, "2025-03-03T12:00:00.000Z", true);
    const memo = Buffer.from(`=:b:${bitcoin}:0/1/0:dx:30`).toString("hex");
    return { ...item, to: { ...item.to, name: "THORChain_Router" }, raw_input: `0x44bc937b${memo}` };
  };
  const result = await trace(
    { address: seed, chains: ["ethereum"], depth: 1 },
    {
      apiKey: "test-key",
      lookup: ({ address }) =>
        address === router ? { name: "THORChain Router", category: "bridge", source: "https://example.com/thor" } : null,
      fetchImpl: async (input) =>
        json({ items: resourceOf(String(input)) === "tx" ? [deposit(111), deposit(112)] : [] }),
    },
  );
  assertGraph(result);
  const guess = result.edges.find((edge) => edge.kind === "inference");
  assert.equal(guess?.from, `ethereum:${router}`);
  assert.equal(guess?.to, `bitcoin:${bitcoin}`);
  assert.equal(guess?.amount?.value, "2");
  assert.equal(guess?.evidence.length, 2);
  const node = result.nodes.find((item) => item.address === bitcoin);
  assert.equal(node?.label?.category, "exploiter");
  assert.equal(node?.chain, undefined);
});
