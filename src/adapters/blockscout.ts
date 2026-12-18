import type { NormalizedTransfer, NormalizedTx, ToolInput } from "@/contracts/tools";
import { CHAIN_IDS, type Chain } from "@/contracts/types";
import { fetchCached } from "@/db/cache";
import { budgetLeft, noteNetwork, type AdapterDeps } from "@/adapters/deps";

const PAGE_SIZE = 50;
const MAX_PAGES = 3;

export type BlockscoutResource = "transactions" | "token-transfers" | "internal-transactions";

export interface ParsedTransfer extends NormalizedTx {
  to: string;
  fromIsContract: boolean;
  toIsContract: boolean;
}

interface PageResult {
  items: unknown[];
  failed: boolean;
}

const TX_HASH = /^0x[0-9a-fA-F]{64}$/;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function blockscoutListUrl(
  chain: Chain,
  address: string,
  resource: BlockscoutResource,
  page?: Record<string, unknown> | null,
): string {
  const url = new URL(
    `https://api.blockscout.com/${CHAIN_IDS[chain]}/api/v2/addresses/${address.toLowerCase()}/${resource}`,
  );
  url.searchParams.set("items_count", String(PAGE_SIZE));
  if (page) {
    for (const [key, value] of Object.entries(page)) {
      if (value === null || value === undefined) continue;
      if (typeof value === "object") continue;
      url.searchParams.set(key, String(value));
    }
  }
  url.searchParams.sort();
  return url.toString();
}

function authHeaders(deps?: AdapterDeps): HeadersInit {
  const key = deps?.apiKey ?? process.env.BLOCKSCOUT_API_KEY;
  const headers: Record<string, string> = { accept: "application/json" };
  if (key) headers.Authorization = `Bearer ${key}`;
  return headers;
}

async function collectItems(
  input: ToolInput,
  resource: BlockscoutResource,
  deps?: AdapterDeps,
): Promise<PageResult> {
  if (deps?.deadChains?.has(input.chain)) return { items: [], failed: false };

  const limit = Math.min(input.limit ?? PAGE_SIZE * MAX_PAGES, PAGE_SIZE * MAX_PAGES);
  const items: unknown[] = [];
  let page: Record<string, unknown> | null = null;
  let failed = false;

  for (let index = 0; index < MAX_PAGES && items.length < limit; index += 1) {
    const url = blockscoutListUrl(input.chain, input.address, resource, page);
    let result;
    try {
      result = await fetchCached(url, { headers: authHeaders(deps) }, {
        fetchImpl: deps?.fetchImpl,
        now: deps?.now,
        allowNetwork: () => budgetLeft(deps),
      });
    } catch {
      noteNetwork(deps);
      failed = index === 0;
      break;
    }

    if (result.blocked) break;
    if (result.network) noteNetwork(deps);
    if (result.status !== 200) {
      failed = index === 0 && items.length === 0;
      break;
    }

    let json: unknown;
    try {
      json = JSON.parse(result.body);
    } catch {
      break;
    }

    const record = isRecord(json) ? json : null;
    const rawItems = Array.isArray(json) ? json : Array.isArray(record?.items) ? record.items : [];
    items.push(...rawItems.slice(0, PAGE_SIZE));

    const next = record?.next_page_params;
    if (!isRecord(next)) break;
    page = next;
  }

  return { items: items.slice(0, limit), failed };
}

export async function getTransactions(input: ToolInput, deps?: AdapterDeps): Promise<NormalizedTx[]> {
  const { items } = await collectItems(input, "transactions", deps);
  return keep(items.map((item) => parseTransaction(item, input.chain)));
}

export async function getTokenTransfers(
  input: ToolInput,
  deps?: AdapterDeps,
): Promise<NormalizedTransfer[]> {
  const { items } = await collectItems(input, "token-transfers", deps);
  return keep(items.map((item) => parseTokenTransfer(item, input.chain)));
}

export async function getInternalTxs(input: ToolInput, deps?: AdapterDeps): Promise<NormalizedTx[]> {
  const { items } = await collectItems(input, "internal-transactions", deps);
  return keep(items.map((item) => parseInternal(item, input.chain)));
}

/** All three lists for one address. A non-200 transactions response marks the chain dead. */
export async function loadAddressActivity(
  chain: Chain,
  address: string,
  deps?: AdapterDeps,
): Promise<ParsedTransfer[]> {
  if (deps?.deadChains?.has(chain)) return [];
  const input: ToolInput = { chain, address };

  const transactions = await collectItems(input, "transactions", deps);
  if (transactions.failed) {
    deps?.deadChains?.add(chain);
    return [];
  }

  const tokens = await collectItems(input, "token-transfers", deps);
  const internals = await collectItems(input, "internal-transactions", deps);

  return dedupe([
    ...keep(transactions.items.map((item) => parseTransaction(item, chain))),
    ...keep(tokens.items.map((item) => parseTokenTransfer(item, chain))),
    ...keep(internals.items.map((item) => parseInternal(item, chain))),
  ]);
}

function dedupe(rows: ParsedTransfer[]): ParsedTransfer[] {
  const seen = new Set<string>();
  const out: ParsedTransfer[] = [];
  for (const row of rows) {
    const key = `${row.hash}:${row.from}:${row.to}:${row.token}:${row.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

export function parseTransaction(item: unknown, chain: Chain): ParsedTransfer | null {
  if (!isRecord(item)) return null;
  if (item.status === "error") return null;
  const hash = txHash(item.hash);
  const from = addressOf(item.from);
  const to = addressOf(item.to);
  const time = timeOf(item.timestamp);
  const value = formatUnits(rawString(item.value), 18);
  if (!hash || !from || !to || !time || !value) return null;
  const valueNum = Number(value);
  return {
    hash,
    from: from.hash,
    to: to.hash,
    time,
    chain,
    value,
    token: "ETH",
    usd: usdOf(valueNum, item.exchange_rate),
    fromIsContract: from.isContract,
    toIsContract: to.isContract,
  };
}

export function parseTokenTransfer(item: unknown, chain: Chain): ParsedTransfer | null {
  if (!isRecord(item)) return null;
  const token = isRecord(item.token) ? item.token : null;
  const tokenType = typeof token?.type === "string" ? token.type : "";
  if (tokenType === "ERC-721" || tokenType === "ERC-1155") return null;

  const hash = txHash(item.tx_hash ?? item.hash);
  const from = addressOf(item.from);
  const to = addressOf(item.to);
  const time = timeOf(item.timestamp);
  const amount = tokenAmount(item, token);
  if (!hash || !from || !to || !time || !amount) return null;

  const symbol = typeof token?.symbol === "string" && token.symbol.trim() ? token.symbol.trim() : "TOKEN";
  const tokenAddress = addressOf(token?.address ?? token?.address_hash)?.hash;
  const valueNum = Number(amount.value);
  return {
    hash,
    from: from.hash,
    to: to.hash,
    time,
    chain,
    value: amount.value,
    token: symbol,
    usd: usdOf(valueNum, token?.exchange_rate),
    tokenAddress,
    fromIsContract: from.isContract,
    toIsContract: to.isContract,
  };
}

export function parseInternal(item: unknown, chain: Chain): ParsedTransfer | null {
  if (!isRecord(item)) return null;
  if (item.success === false || item.error) return null;
  const hash = txHash(item.transaction_hash ?? item.hash);
  const from = addressOf(item.from);
  const to = addressOf(item.to);
  const time = timeOf(item.timestamp);
  const value = formatUnits(rawString(item.value), 18);
  if (!hash || !from || !to || !time || !value) return null;
  const valueNum = Number(value);
  return {
    hash,
    from: from.hash,
    to: to.hash,
    time,
    chain,
    value,
    token: "ETH",
    usd: usdOf(valueNum, item.exchange_rate),
    fromIsContract: from.isContract,
    toIsContract: to.isContract,
  };
}

function tokenAmount(
  item: Record<string, unknown>,
  token: Record<string, unknown> | null,
): { value: string } | null {
  const fallbackDecimals = decimalsOf(token?.decimals, 18);
  const total = item.total;
  if (typeof total === "string" || typeof total === "number") {
    const value = formatUnits(rawString(total), fallbackDecimals);
    return value ? { value } : null;
  }
  if (!isRecord(total)) return null;
  const decimals = decimalsOf(total.decimals, fallbackDecimals);
  const value = formatUnits(rawString(total.value), decimals);
  return value ? { value } : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function keep(rows: (ParsedTransfer | null)[]): ParsedTransfer[] {
  return rows.filter((row): row is ParsedTransfer => row !== null);
}

function txHash(value: unknown): string | null {
  return typeof value === "string" && TX_HASH.test(value) ? value.toLowerCase() : null;
}

function addressOf(value: unknown): { hash: string; isContract: boolean } | null {
  if (typeof value === "string" && ADDRESS.test(value)) {
    return { hash: value.toLowerCase(), isContract: false };
  }
  if (!isRecord(value)) return null;
  const hash = value.hash ?? value.address_hash ?? value.address;
  if (typeof hash !== "string" || !ADDRESS.test(hash)) return null;
  return { hash: hash.toLowerCase(), isContract: value.is_contract === true };
}

function timeOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function decimalsOf(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 36) return fallback;
  return parsed;
}

function rawString(value: unknown): string | null {
  if (typeof value === "string" && /^\d+$/.test(value.trim())) return value.trim();
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return Math.trunc(value).toString();
  return null;
}

function formatUnits(raw: string | null, decimals: number): string | null {
  if (!raw) return null;
  try {
    const base = 10n ** BigInt(decimals);
    const value = BigInt(raw);
    const whole = value / base;
    const fraction = value % base;
    if (fraction === 0n) return whole.toString();
    const fractionText = fraction.toString().padStart(decimals, "0").replace(/0+$/, "");
    return `${whole.toString()}.${fractionText}`;
  } catch {
    return null;
  }
}

function usdOf(human: number, rate: unknown): number | undefined {
  if (!Number.isFinite(human) || human <= 0) return undefined;
  const parsed = typeof rate === "number" ? rate : typeof rate === "string" ? Number(rate) : NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return Math.round(human * parsed * 100) / 100;
}
