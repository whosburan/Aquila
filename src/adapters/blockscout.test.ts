import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import internalTx from "@/adapters/fixtures/internal-transaction.json";
import tokenTransfer from "@/adapters/fixtures/token-transfer.json";
import transaction from "@/adapters/fixtures/transaction.json";
import type { Chain } from "@/contracts/types";
import {
  blockscoutListUrl,
  getInternalTxs,
  getTokenTransfers,
  getTransactions,
  loadAddressActivity,
  parseInternal,
  parseTokenTransfer,
  parseTransaction,
} from "@/adapters/blockscout";

function randomAddress(): string {
  return `0x${crypto.randomBytes(20).toString("hex")}`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("parsers read Blockscout fixtures", () => {
  const tx = parseTransaction(transaction, "ethereum");
  assert.equal(tx?.hash, transaction.hash);
  assert.equal(tx?.value, "1");
  assert.equal(tx?.token, "ETH");
  assert.equal(tx?.usd, 3500.12);
  assert.equal(tx?.from, transaction.from.hash);
  assert.equal(tx?.to, transaction.to.hash);

  const transfer = parseTokenTransfer(tokenTransfer, "ethereum");
  assert.equal(transfer?.value, "120000");
  assert.equal(transfer?.token, "USDT");
  assert.equal(transfer?.usd, 120000);
  assert.equal(transfer?.tokenAddress, tokenTransfer.token.address);
  assert.equal(transfer?.toIsContract, true);

  const internal = parseInternal(internalTx, "arbitrum");
  assert.equal(internal?.value, "0.5");
  assert.equal(internal?.token, "ETH");
  assert.equal(internal?.chain, "arbitrum");
  assert.equal(internal?.fromIsContract, true);
  assert.equal(parseTransaction({ ...transaction, hash: "" }, "ethereum"), null);
  assert.equal(parseTransaction({ ...transaction, status: "error" }, "ethereum"), null);
  assert.equal(
    parseTokenTransfer(
      { ...tokenTransfer, token: { ...tokenTransfer.token, type: "ERC-721" } },
      "ethereum",
    ),
    null,
  );
  assert.equal(parseInternal({ ...internalTx, success: false }, "ethereum"), null);
});

test("Blockscout pages 50 items at a time, three pages, with the bearer key", async () => {
  const address = randomAddress();
  const urls: string[] = [];
  let authorization = "";
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    urls.push(url);
    authorization = new Headers(init?.headers).get("authorization") ?? "";
    return json({
      items: [{ ...transaction, hash: `0x${String(urls.length).padStart(64, "0")}` }],
      next_page_params: { block_number: 10, index: urls.length },
    });
  };

  const rows = await getTransactions(
    { chain: "ethereum", address },
    { fetchImpl, apiKey: "test-key" },
  );
  assert.equal(urls.length, 3);
  assert.equal(rows.length, 3);
  assert.equal(authorization, "Bearer test-key");
  assert.ok(urls.every((url) => url.startsWith(`https://api.blockscout.com/1/api/v2/addresses/${address}/transactions`)));
  assert.ok(urls.every((url) => url.includes("items_count=50")));
  assert.equal(blockscoutListUrl("arbitrum", address, "token-transfers").includes("/42161/"), true);
});

test("a second read of the same Blockscout URL does not call the network", async () => {
  const address = randomAddress();
  let calls = 0;
  const fetchImpl: typeof fetch = async () => {
    calls += 1;
    return json({ items: [tokenTransfer], next_page_params: null });
  };
  const deps = { fetchImpl, apiKey: "test-key", now: new Date("2026-12-18T08:00:00.000Z") };
  const first = await getTokenTransfers({ chain: "base", address }, deps);
  const second = await getTokenTransfers({ chain: "base", address }, deps);
  assert.equal(first.length, 1);
  assert.equal(second.length, 1);
  assert.equal(calls, 1);

  const later = await getTokenTransfers(
    { chain: "base", address },
    { ...deps, now: new Date("2026-12-19T00:00:00.000Z") },
  );
  assert.equal(later.length, 1);
  assert.equal(calls, 2);
});

test("a non-200 transactions response skips the rest of that chain", async () => {
  const address = randomAddress();
  const urls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    if (url.includes("/transactions") && !url.includes("token-transfers") && !url.includes("internal-transactions")) {
      return new Response("no", { status: 401 });
    }
    return json({ items: [tokenTransfer] });
  };

  const deps = { fetchImpl, apiKey: "test-key", deadChains: new Set<Chain>() };
  const { rows } = await loadAddressActivity("base", address, deps, { first: true });
  assert.deepEqual(rows, []);
  assert.equal(urls.length, 1);
  assert.equal(urls[0]?.includes("/8453/"), true);

  const again = await loadAddressActivity("base", address, deps, { first: true });
  assert.deepEqual(again.rows, []);
  assert.equal(urls.length, 1);

  // The refusal is not cached, so a new key works straight away.
  await loadAddressActivity("base", address, { fetchImpl, apiKey: "new-key" }, { first: true });
  assert.equal(urls.length, 2);
});

test("token and internal lists use their own paths", async () => {
  const address = randomAddress();
  const paths: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    paths.push(url.split("?")[0] ?? url);
    if (url.includes("/token-transfers")) return json({ items: [tokenTransfer] });
    if (url.includes("/internal-transactions")) return json({ items: [internalTx] });
    return json({ items: [] });
  };
  const deps = { fetchImpl, apiKey: "test-key" };
  const tokens = await getTokenTransfers({ chain: "ethereum", address }, deps);
  const internals = await getInternalTxs({ chain: "ethereum", address }, deps);
  assert.equal(tokens[0]?.token, "USDT");
  assert.equal(internals[0]?.value, "0.5");
  assert.ok(paths.some((path) => path.endsWith("/token-transfers")));
  assert.ok(paths.some((path) => path.endsWith("/internal-transactions")));
});

test("each page contributes at most 50 items", async () => {
  const address = randomAddress();
  const items = Array.from({ length: 51 }, (_, index) => ({
    ...transaction,
    hash: `0x${index.toString(16).padStart(64, "a")}`,
  }));
  const fetchImpl: typeof fetch = async () => json({ items, next_page_params: null });
  const rows = await getTransactions({ chain: "ethereum", address }, { fetchImpl, apiKey: "test-key" });
  assert.equal(rows.length, 50);
});

test("internal transfers get the price of their own day, or none", async () => {
  const address = randomAddress();
  const noPrice = { ...internalTx, exchange_rate: undefined };
  const load = async (archive: unknown) => {
    const { rows } = await loadAddressActivity("ethereum", address, {
      apiKey: "test-key",
      now: new Date(Math.random() * 1e12),
      fetchImpl: async (input) => {
        const url = String(input);
        if (url.includes("coins.llama.fi")) return json(archive);
        return json({ items: url.includes("/internal-transactions") ? [noPrice] : [] });
      },
    });
    return rows[0]?.usd;
  };
  assert.equal(await load({ coins: { "coingecko:ethereum": { price: 3000 } } }), 1500);
  assert.equal(await load({ coins: {} }), undefined);
});
