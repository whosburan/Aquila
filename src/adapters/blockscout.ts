import type { NormalizedTransfer, NormalizedTx, ToolInput } from "@/contracts/tools";
import { CHAIN_IDS, type Chain } from "@/contracts/types";
import { fetchCached } from "@/db/cache";
import { budgetLeft, noteNetwork, pause, spacedFetch, type AdapterDeps } from "@/adapters/deps";
import { loadFromEtherscan, type EtherscanRow } from "@/adapters/etherscan";

const PAGE_SIZE = 50;
const MAX_PAGES = 3;

export type BlockscoutResource = "transactions" | "token-transfers" | "internal-transactions";

export interface ParsedTransfer extends NormalizedTx {
  to: string;
  fromIsContract: boolean;
  toIsContract: boolean;
  /** The Bitcoin address a THORChain or MAYAChain deposit names in its swap memo. */
  bitcoinDestination?: string;
}

/** "chain": our key can't read this chain. "wallet": this one list failed, others may work. */
type Failure = "chain" | "wallet" | null;

interface PageResult {
  items: unknown[];
  failed: Failure;
}

const REFUSED = new Set([401, 402, 403]);
const RETRY_AFTER_MS = 900;
/** Blockscout's errors come and go within seconds, so a page gets three tries. */
const TRIES = 3;

const TX_HASH = /^0x[0-9a-fA-F]{64}$/;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function blockscoutListUrl(
  chain: Chain,
  address: string,
  resource: BlockscoutResource,
  page?: Record<string, unknown> | null,
  sentOnly = false,
): string {
  const url = new URL(
    `https://api.blockscout.com/${CHAIN_IDS[chain]}/api/v2/addresses/${address.toLowerCase()}/${resource}`,
  );
  url.searchParams.set("items_count", String(PAGE_SIZE));
  if (sentOnly) url.searchParams.set("filter", "from");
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

async function fetchPage(url: string, deps?: AdapterDeps, address = "") {
  for (let attempt = 0; ; attempt += 1) {
    if (deps?.stopped?.()) return null;
    try {
      const result = await fetchCached(url, { headers: authHeaders(deps) }, {
        fetchImpl: deps?.fetchImpl ?? spacedFetch,
        now: deps?.now,
        // Count the call before it starts, because many run at once.
        allowNetwork: () => {
          if (!budgetLeft(deps)) return false;
          noteNetwork(deps);
          return true;
        },
      });
      const retry = result.status === 429 || result.status >= 500;
      if (!retry || attempt === TRIES - 1) return result;
    } catch {
      if (attempt === TRIES - 1) return null;
    }
    if (!deps?.stopped?.()) deps?.onRetry?.(address);
    // Tests pass their own fetch and should not wait.
    if (!deps?.fetchImpl) await pause(RETRY_AFTER_MS * (attempt + 1));
  }
}

async function collectItems(
  input: ToolInput,
  resource: BlockscoutResource,
  deps?: AdapterDeps,
  maxPages = MAX_PAGES,
  sent = false,
): Promise<PageResult> {
  if (deps?.deadChains?.has(input.chain)) return { items: [], failed: null };

  const limit = Math.min(input.limit ?? PAGE_SIZE * maxPages, PAGE_SIZE * maxPages);
  const items: unknown[] = [];
  let page: Record<string, unknown> | null = null;

  for (let index = 0; index < maxPages && items.length < limit; index += 1) {
    const result = await fetchPage(blockscoutListUrl(input.chain, input.address, resource, page, sent), deps, input.address);
    if (result?.blocked) break;
    if (!result || result.status !== 200) {
      if (index > 0 || result?.status === 404) break;
      return { items, failed: result && REFUSED.has(result.status) ? "chain" : "wallet" };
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

  return { items: items.slice(0, limit), failed: null };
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

/** How long Blockscout gets before Etherscan is asked too. Busy wallets can take it over a minute. */
const BACKUP_AFTER_MS = 5_000;
/** No single wallet may hold up the trace for longer than this. */
const GIVE_UP_AFTER_MS = 20_000;

interface Activity {
  rows: ParsedTransfer[];
  failed: boolean;
}

/**
 * Everything one address sent and received lately. Blockscout knows more, such as contract names and
 * token prices, so it goes first. Etherscan steps in when Blockscout is slow or its main list fails.
 */
export async function loadAddressActivity(
  chain: Chain,
  address: string,
  deps?: AdapterDeps,
  options: { first?: boolean; maxPages?: number } = {},
): Promise<Activity> {
  // Tests bring their own answers and have no second source.
  if (deps?.fetchImpl) return loadFromBlockscout(chain, address, deps, options);

  let settled = false;
  const primary = loadFromBlockscout(chain, address, { ...deps, stopped: () => settled }, options);
  const backup = async (): Promise<Activity | null> => {
    deps?.onBackup?.(address);
    const rows = await loadFromEtherscan(chain, address, deps);
    return rows && { rows: await priceRows(rows, chain, deps), failed: false };
  };
  const late = pause(BACKUP_AFTER_MS).then(() => null);
  try {
    const quick = await Promise.race([primary, late]);
    if (quick && !quick.incomplete) return quick;
    if (deps?.deadChains?.has(chain)) return quick ?? { rows: [], failed: true };
    if (quick) {
      const extra = await backup();
      return extra ? { rows: dedupe([...quick.rows, ...extra.rows]), failed: false } : quick;
    }
    const second = backup();
    const answer = await Promise.race([
      primary.then((result) => (result.incomplete ? second.then((other) => other ?? result) : result)),
      second.then((result) => result ?? primary),
      pause(GIVE_UP_AFTER_MS).then((): Activity => ({ rows: [], failed: true })),
    ]);
    return answer;
  } finally {
    settled = true;
  }
}

/** Ether prices by day, 400 days to a request, from DefiLlama's public archive. */
async function ethPrices(days: number[], deps?: AdapterDeps): Promise<Map<number, number>> {
  const prices = new Map<number, number>();
  if (days.length === 0) return prices;
  const oldest = Math.min(...days);
  const newest = Math.max(...days);
  const starts: number[] = [];
  // About three years back from the newest. Older transfers stay without a dollar value.
  for (let start = Math.max(oldest, newest - 1_199); start <= newest; start += 400) starts.push(start);
  await Promise.all(
    starts.map(async (start) => {
      const url = `https://coins.llama.fi/chart/coingecko:ethereum?start=${(start * DAY_MS + DAY_MS / 2) / 1000}&span=400&period=1d`;
      try {
        const result = await fetchCached(url, undefined, {
          fetchImpl: (input) => fetch(input, { signal: AbortSignal.timeout(6_000) }),
          now: deps?.now,
          allowNetwork: () => budgetLeft(deps),
        });
        if (result.status !== 200) return;
        const body = JSON.parse(result.body) as {
          coins?: Record<string, { prices?: { timestamp: number; price: number }[] } | undefined>;
        };
        for (const { timestamp, price } of body.coins?.["coingecko:ethereum"]?.prices ?? [])
          if (price > 0) prices.set(Math.floor((timestamp * 1000) / DAY_MS), price);
      } catch {
        // Without a price the amount still counts, only its dollar value is left out.
      }
    }),
  );
  return prices;
}

async function priceRows(rows: EtherscanRow[], chain: Chain, deps?: AdapterDeps): Promise<ParsedTransfer[]> {
  const dayOf = (row: EtherscanRow) => Math.floor(Date.parse(row.time) / DAY_MS);
  const prices = await ethPrices(rows.filter((row) => !row.dollar).map(dayOf), deps);
  return rows.flatMap((row): ParsedTransfer[] => {
    const value = formatUnits(row.raw, row.decimals);
    if (!value) return [];
    const destination = row.swapInput ? memoDestination(row.swapInput) : undefined;
    return [
      {
        hash: row.hash,
        from: row.from,
        to: row.to,
        time: row.time,
        chain,
        value,
        token: row.token,
        usd: usdOf(Number(value), row.dollar ? 1 : prices.get(dayOf(row))),
        ...(row.tokenAddress ? { tokenAddress: row.tokenAddress } : {}),
        fromIsContract: row.fromIsContract,
        toIsContract: row.toIsContract,
        ...(destination ? { bitcoinDestination: destination } : {}),
      },
    ];
  });
}

/**
 * All three lists for one address. The first read of a chain goes alone, so a chain our key can't
 * read costs one call. After that the lists load together.
 */
async function loadFromBlockscout(
  chain: Chain,
  address: string,
  deps?: AdapterDeps,
  options: { first?: boolean; maxPages?: number } = {},
): Promise<Activity & { incomplete?: boolean }> {
  if (deps?.deadChains?.has(chain)) return { rows: [], failed: false };
  const input: ToolInput = { chain, address };
  const load = (resource: BlockscoutResource) => collectItems(input, resource, deps, options.maxPages);

  if (options.first) {
    // One page is enough to know. It is cached, so the full read below doesn't repeat it.
    const { failed } = await collectItems(input, "transactions", deps, 1);
    if (failed === "chain") {
      deps?.deadChains?.add(chain);
      return { rows: [], failed: true };
    }
  }
  const [transactions, tokens, internals] = await Promise.all([
    load("transactions"),
    load("token-transfers"),
    load("internal-transactions"),
  ]);
  if (transactions.failed === "chain") deps?.deadChains?.add(chain);

  // A busy wallet's latest pages are mostly strangers sending dust. What it sent itself says more.
  const busy = options.first && (transactions.failed === "wallet" || transactions.items.length >= PAGE_SIZE * MAX_PAGES);
  const sent = busy ? await collectItems(input, "transactions", deps, 2, true) : null;
  const natives = keep([...transactions.items, ...(sent?.items ?? [])].map((item) => parseTransaction(item, chain)));
  return {
    rows: dedupe([
      ...natives,
      ...keep(tokens.items.map((item) => parseTokenTransfer(item, chain))),
      ...(await priceInternals(keep(internals.items.map((item) => parseInternal(item, chain))), transactions.items, deps)),
    ]),
    failed: transactions.failed !== null && tokens.failed !== null && internals.failed !== null && !sent?.items.length,
    ...(transactions.failed === "wallet" ? { incomplete: true } : {}),
  };
}

const DAY_MS = 86_400_000;

/** ETH in US dollars at noon UTC that day, from DefiLlama's public price archive. */
async function ethPriceOn(day: number, deps?: AdapterDeps): Promise<number | null> {
  const url = `https://coins.llama.fi/prices/historical/${Math.floor((day * DAY_MS + DAY_MS / 2) / 1000)}/coingecko:ethereum`;
  try {
    const result = await fetchCached(url, undefined, {
      fetchImpl: deps?.fetchImpl ?? ((input) => fetch(input, { signal: AbortSignal.timeout(5_000) })),
      now: deps?.now,
      allowNetwork: () => budgetLeft(deps),
    });
    if (result.status !== 200) return null;
    const body = JSON.parse(result.body) as { coins?: Record<string, { price?: unknown } | undefined> };
    const price = Number(body.coins?.["coingecko:ethereum"]?.price);
    return price > 0 ? price : null;
  } catch {
    return null;
  }
}

/** Blockscout sends no ETH price with internal transfers. Use one from the same day, never a later guess. */
async function priceInternals(rows: ParsedTransfer[], transactions: unknown[], deps?: AdapterDeps): Promise<ParsedTransfer[]> {
  const prices = new Map<number, number | null>();
  for (const item of transactions) {
    if (!isRecord(item)) continue;
    const day = Math.floor(Date.parse(String(item.timestamp)) / DAY_MS);
    const rate = Number(item.historic_exchange_rate ?? item.exchange_rate);
    if (Number.isFinite(day) && rate > 0 && !prices.has(day)) prices.set(day, rate);
  }
  const open = rows.filter((row) => row.usd == null);
  const missing = [...new Set(open.map((row) => Math.floor(Date.parse(row.time) / DAY_MS)))].filter((day) => !prices.has(day));
  // A handful of days is enough. The rest stay unpriced, and the board says so by leaving dollars out.
  await Promise.all(missing.slice(0, 6).map(async (day) => prices.set(day, await ethPriceOn(day, deps))));
  return rows.map((row) => {
    const rate = row.usd == null ? prices.get(Math.floor(Date.parse(row.time) / DAY_MS)) : null;
    return rate ? { ...row, usd: usdOf(Number(row.value), rate) } : row;
  });
}

const SWAP_MEMO = /(?:=|\bs|swap):(?:b|btc[.~/]btc):(bc1[a-z0-9]{20,80}|[13][1-9A-HJ-NP-Za-km-z]{25,34})/i;

/** A swap router deposit carries a plain-text memo that says where the Bitcoin should be sent. */
export function bitcoinDestination(item: Record<string, unknown>): string | undefined {
  const to = isRecord(item.to) ? String(item.to.name ?? "") : "";
  const input = typeof item.raw_input === "string" ? item.raw_input : "";
  if (!/^(?:THORChain|MAYAChain)_Router/i.test(to) || !/^0x[0-9a-f]+$/i.test(input)) return undefined;
  return memoDestination(input);
}

function memoDestination(input: string): string | undefined {
  return Buffer.from(input.slice(2), "hex").toString("latin1").match(SWAP_MEMO)?.[1];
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
  const destination = bitcoinDestination(item);
  return {
    hash,
    from: from.hash,
    to: to.hash,
    time,
    chain,
    value,
    token: "ETH",
    // The price on the day of the transfer, not today's.
    usd: usdOf(valueNum, item.historic_exchange_rate ?? item.exchange_rate),
    fromIsContract: from.isContract,
    toIsContract: to.isContract,
    ...(destination ? { bitcoinDestination: destination } : {}),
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
