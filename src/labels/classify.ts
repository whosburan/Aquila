import type { Chain, LabelCategory } from "@/contracts/types";

/** Short ids used in data/labels/labels.csv. Every label resolves to an https URL. */
export const LABEL_SOURCES: Record<string, string> = {
  ofac: "https://github.com/0xB10C/ofac-sanctioned-digital-currency-addresses",
  ic3: "https://www.ic3.gov/PSA/2025/PSA250226",
  bybit: "https://hackscan.hackbounty.io/public/hack-address.json",
  forta:
    "https://github.com/forta-network/labelled-datasets/blob/main/labels/1/etherscan_malicious_labels.csv",
  "eth-labels": "https://github.com/dawsbot/eth-labels",
};

export interface LabelRow {
  address: string;
  chain: Chain;
  name: string;
  category: LabelCategory;
  /** A key of LABEL_SOURCES, or an https URL. */
  source: string;
}

export function sourceUrl(source: string): string | null {
  const url = LABEL_SOURCES[source] ?? source;
  return url.startsWith("https://") ? url : null;
}

const RANK: Record<LabelCategory, number> = {
  sanctioned: 0,
  exploiter: 1,
  mixer: 2,
  bridge: 3,
  exchange: 4,
  defi: 5,
  other: 6,
};

const EXCHANGES =
  /^(binance(?:\.us|\s?us)?|coinbase|kraken|okx|okex|huobi|htx|kucoin|bybit|gate(?:\.io)?|crypto\.com|gemini|bitstamp|mexc|upbit|bithumb|bittrex|poloniex|bitfinex|bitmex|bitget|bilaxy|deribit|coinone|korbit|bitvavo|coinex|hotbit|bitmart|whitebit|bitpanda|robinhood|cex\.io|changenow|bingx|lbank|probit|ftx|nexo|celsius network|blofin)\b/i;

const BRIDGE_LABELS = new Set([
  "bridge",
  "across-protocol",
  "stargate",
  "hop-protocol",
  "wormhole",
  "synapse",
  "celer-network",
  "debridge",
  "multichain",
  "allbridge",
  "layerzero",
]);

const DEFI_LABELS = new Set([
  "dex",
  "defi",
  "router",
  "uniswap",
  "1inch",
  "0x-protocol",
  "kyberswap",
  "paraswap",
  "cow-protocol",
  "curve-fi",
  "curve-finance",
  "aave",
  "compound",
  "morpho",
  "lido",
  "maker",
  "sky",
]);

/** Contracts that share a brand name but are not where money stops. */
const NOT_A_VENUE =
  /\btokens?\b|\bLP\b|vesting|multi-?sig|deployer|delegate|donat|charit|grant|shareholder|\bteam\b|investor|governance|\bNFTs?\b|oracle|airdrop|timelock/i;

function clean(tag: string): string {
  const deposit = tag.match(/^(.+?)\s+Dep:\s*0x/i);
  return (deposit ? `${deposit[1]} deposit address` : tag).replace(/\s+/g, " ").trim().slice(0, 60);
}

const isWhitehat = (tag: string) => /white\s?hat|rescue|refund/i.test(tag);

/** Some phishing tags contain the scam's own web address. Never show those on the board. */
export function phishingName(tag: string): string {
  return /^fake_phishing\d+$/i.test(tag.trim())
    ? `Reported phishing (${tag.trim()})`
    : "Reported phishing address";
}

/** Forta's exploit and heist lists also hold plain tokens and white hats. Keep clear accusations only. */
export function isExploitTag(tag: string): boolean {
  return !isWhitehat(tag) && /exploit|hack|attacker|stolen|rug\b|drainer|ponzi|honeypot/i.test(tag);
}

/**
 * Map one eth-labels row to our categories, or null to skip it.
 * The name tag decides, not the dataset's own label: "bilaxy" rows are tagged as Binance deposits.
 * Sanctions come only from the OFAC list, because older sanction tags here are out of date.
 */
export function classifyEthLabel(
  label: string,
  nameTag: string,
): { name: string; category: LabelCategory } | null {
  const tag = nameTag.trim();
  if (!tag || /^null\b/i.test(tag)) return null;
  const name = clean(tag);

  if (/^fake_phishing/i.test(tag)) return { name: phishingName(tag), category: "other" };
  if (isWhitehat(tag)) return null;
  if (/exploiter|\b(hacker|attacker)\b/i.test(tag)) return { name, category: "exploiter" };
  if (NOT_A_VENUE.test(tag)) return null;
  if (/^tornado\.?\s?cash/i.test(tag) || label === "mixer") return { name, category: "mixer" };
  if (BRIDGE_LABELS.has(label) || /\bbridge\b/i.test(tag)) return { name, category: "bridge" };
  if (EXCHANGES.test(tag)) return { name, category: "exchange" };
  if (DEFI_LABELS.has(label)) return { name, category: "defi" };
  return null;
}

const VENUES = new Set<LabelCategory>(["exchange", "bridge", "mixer", "defi"]);

/** A long crowd-built list can catch a shared contract by mistake. A known venue keeps its own name. */
export function dropKnownVenues(listed: LabelRow[], known: LabelRow[]): LabelRow[] {
  const venues = new Set(known.filter((r) => VENUES.has(r.category)).map((r) => r.address.toLowerCase()));
  return listed.filter((r) => !venues.has(r.address.toLowerCase()));
}

/** One label per address and chain. The more serious category wins, then the earlier row. */
export function mergeLabels(rows: Iterable<LabelRow>): LabelRow[] {
  const best = new Map<string, LabelRow>();
  for (const row of rows) {
    const address = row.address.toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(address) || /^0x0{30}/.test(address)) continue;
    if (!sourceUrl(row.source)) continue;
    const key = `${address}:${row.chain}`;
    const current = best.get(key);
    if (!current || RANK[row.category] < RANK[current.category]) best.set(key, { ...row, address });
  }
  return [...best.values()];
}
