import type { ContractSourceResult, ToolInput } from "@/contracts/tools";
import { CHAIN_IDS, type Chain } from "@/contracts/types";
import { fetchCached } from "@/db/cache";
import { budgetLeft, noteNetwork, pause, type AdapterDeps } from "@/adapters/deps";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function etherscanSourceUrl(chain: ToolInput["chain"], address: string, apiKey: string): string {
  const params = new URLSearchParams({
    chainid: String(CHAIN_IDS[chain]),
    module: "contract",
    action: "getsourcecode",
    address: address.toLowerCase(),
    apikey: apiKey,
  });
  return `https://api.etherscan.io/v2/api?${params.toString()}`;
}

export async function getContractSource(
  input: ToolInput,
  deps?: AdapterDeps,
): Promise<ContractSourceResult> {
  const address = input.address.toLowerCase();
  if (!ADDRESS.test(address)) return { verified: false };

  const apiKey = deps?.apiKey ?? process.env.ETHERSCAN_API_KEY ?? "";
  const url = etherscanSourceUrl(input.chain, address, apiKey);

  try {
    const result = await fetchCached(
      url,
      { headers: { accept: "application/json" } },
      {
        fetchImpl: deps?.fetchImpl,
        now: deps?.now,
        allowNetwork: () => budgetLeft(deps),
      },
    );
    if (result.blocked) return { verified: false };
    if (result.network) noteNetwork(deps);
    if (result.status !== 200) return { verified: false };
    return parseSource(result.body);
  } catch {
    noteNetwork(deps);
    return { verified: false };
  }
}

function parseSource(body: string): ContractSourceResult {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return { verified: false };
  }
  if (!json || typeof json !== "object") return { verified: false };
  const record = json as { status?: unknown; result?: unknown };
  if (record.status === "0" || record.status === 0) return { verified: false };
  if (!Array.isArray(record.result) || !record.result[0] || typeof record.result[0] !== "object") {
    return { verified: false };
  }
  const row = record.result[0] as { ContractName?: unknown; SourceCode?: unknown };
  const name = typeof row.ContractName === "string" ? row.ContractName.trim() : "";
  const source = typeof row.SourceCode === "string" ? row.SourceCode.trim() : "";
  if (!name || !source) return { verified: false };
  return { verified: true, name };
}

/** Etherscan's free plan covers these. Base needs a paid one. */
const FREE_CHAINS = new Set<Chain>(["ethereum", "arbitrum"]);
/** The free plan allows 3 requests per second. */
const SPACING_MS = 360;
const ROWS = 400;
let nextStart = 0;

const spaced: typeof fetch = async (input, init) => {
  const now = Date.now();
  const at = Math.max(now, nextStart);
  nextStart = at + SPACING_MS;
  if (at > now) await pause(at - now);
  return fetch(input, { ...init, signal: AbortSignal.timeout(8_000) });
};

/**
 * Tokens worth reading here, by contract, with their decimals. Etherscan sends no prices and lists
 * every fake token under a borrowed name, so only contracts known to be real are used.
 */
const TOKENS: Record<string, { symbol: string; decimals: number; dollar: boolean }> = {
  // Ethereum
  "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": { symbol: "USDC", decimals: 6, dollar: true },
  "0xdac17f958d2ee523a2206206994597c13d831ec7": { symbol: "USDT", decimals: 6, dollar: true },
  "0x6b175474e89094c44da98b954eedeac495271d0f": { symbol: "DAI", decimals: 18, dollar: true },
  "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2": { symbol: "WETH", decimals: 18, dollar: false },
  // Arbitrum
  "0xaf88d065e77c8cc2239327c5edb3a432268e5831": { symbol: "USDC", decimals: 6, dollar: true },
  "0xff970a61a04b1ca14834a43f5de4533ebddb5cc8": { symbol: "USDC.e", decimals: 6, dollar: true },
  "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9": { symbol: "USDT", decimals: 6, dollar: true },
  "0x82af49447d8a07e3bd95bd0d56f35241523fbab1": { symbol: "WETH", decimals: 18, dollar: false },
};

/** A token's own contract holds everyone's money, so following it would mix in strangers. */
export const isTokenContract = (address: string) => address.toLowerCase() in TOKENS;

export interface EtherscanRow {
  hash: string;
  from: string;
  to: string;
  time: string;
  /** In the token's smallest unit. */
  raw: string;
  token: string;
  decimals: number;
  tokenAddress?: string;
  /** Worth one dollar each. Anything else is ether and needs the day's price. */
  dollar: boolean;
  fromIsContract: boolean;
  toIsContract: boolean;
  /** Set on a THORChain-style swap deposit, whose memo says where the money goes. */
  swapInput?: string;
}

/**
 * A wallet's latest transfers from Etherscan. It answers in about a second for wallets so busy that
 * Blockscout times out. Null means it could not help, which is never the same as "no transfers".
 */
export async function loadFromEtherscan(chain: Chain, address: string, deps?: AdapterDeps): Promise<EtherscanRow[] | null> {
  const key = process.env.ETHERSCAN_API_KEY;
  if (!key || !FREE_CHAINS.has(chain)) return null;
  const list = async (action: "txlist" | "tokentx" | "txlistinternal"): Promise<Record<string, unknown>[] | null> => {
    const params = new URLSearchParams({
      chainid: String(CHAIN_IDS[chain]), module: "account", action, address: address.toLowerCase(),
      page: "1", offset: String(ROWS), sort: "desc", apikey: key,
    });
    try {
      const result = await fetchCached(`https://api.etherscan.io/v2/api?${params}`, undefined, {
        fetchImpl: spaced,
        now: deps?.now,
        // A refusal arrives with status 200, and must not be remembered as this wallet's answer.
        keep: (body) => parseList(body) !== null,
        allowNetwork: () => {
          if (!budgetLeft(deps)) return false;
          noteNetwork(deps);
          return true;
        },
      });
      return result.status === 200 && !result.blocked ? parseList(result.body) : null;
    } catch {
      return null;
    }
  };
  const [transactions, tokens, internals] = await Promise.all([list("txlist"), list("tokentx"), list("txlistinternal")]);
  if (!transactions) return null;
  return [
    ...transactions.flatMap((row) => etherscanRow(row, "transaction")),
    ...(tokens ?? []).flatMap((row) => etherscanRow(row, "token")),
    ...(internals ?? []).flatMap((row) => etherscanRow(row, "internal")),
  ];
}

/** Etherscan answers "no transactions" and "refused" in the same shape. Only the first is an answer. */
export function parseList(body: string): Record<string, unknown>[] | null {
  try {
    const json = JSON.parse(body) as { status?: unknown; message?: unknown; result?: unknown };
    if (!Array.isArray(json.result)) return null;
    if (json.status === "1" || /^No (?:internal )?transactions found/i.test(String(json.message))) return json.result as Record<string, unknown>[];
    return null;
  } catch {
    return null;
  }
}

export function etherscanRow(row: Record<string, unknown>, kind: "transaction" | "token" | "internal"): EtherscanRow[] {
  const text = (name: string) => (typeof row[name] === "string" ? (row[name] as string) : "");
  const hash = text("hash").toLowerCase();
  const from = text("from").toLowerCase();
  const to = text("to").toLowerCase();
  const seconds = Number(text("timeStamp"));
  const raw = text("value");
  if (!/^0x[0-9a-f]{64}$/.test(hash) || !ADDRESS.test(from) || !ADDRESS.test(to) || !(seconds > 0) || !/^\d+$/.test(raw)) return [];
  if (text("isError") === "1" || raw === "0") return [];
  const contract = text("contractAddress").toLowerCase();
  const token = kind === "token" ? TOKENS[contract] : undefined;
  if (kind === "token" && !token) return [];
  const input = text("input");
  return [
    {
      hash, from, to, raw,
      time: new Date(seconds * 1000).toISOString(),
      token: token?.symbol ?? "ETH",
      decimals: token?.decimals ?? 18,
      ...(token ? { tokenAddress: contract } : {}),
      dollar: token?.dollar ?? false,
      fromIsContract: kind === "internal",
      // A plain payment carries no input. Anything else calls a contract.
      toIsContract: kind === "transaction" && input.length > 2,
      ...(kind === "transaction" && text("functionName").startsWith("depositWithExpiry(") ? { swapInput: input } : {}),
    },
  ];
}
