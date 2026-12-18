/**
 * npm run labels:import              load the committed files in data/labels into SQLite, offline
 * npm run labels:import -- --refresh download the public lists again and rewrite labels.csv first
 */
import fs from "node:fs";
import path from "node:path";
import type { Chain } from "@/contracts/types";
import { replaceLabels } from "@/db/labels";
import {
  classifyEthLabel,
  dropKnownVenues,
  isExploitTag,
  LABEL_SOURCES,
  mergeLabels,
  phishingName,
  type LabelRow,
} from "@/labels/classify";
import { parseCsv, toCsv } from "@/labels/csv";
import { readLabelFiles } from "@/labels/files";

const RAW = "https://raw.githubusercontent.com";
const CHAINS: Record<string, Chain> = { "1": "ethereum", "42161": "arbitrum", "8453": "base" };
const ALL: Chain[] = ["ethereum", "arbitrum", "base"];

async function get(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res.text();
}

const addressesIn = (text: string) => [...new Set(text.match(/\b0x[0-9a-fA-F]{40}\b/g) ?? [])];

async function refresh(): Promise<LabelRow[]> {
  const ofacUrl = (t: string) =>
    `${RAW}/0xB10C/ofac-sanctioned-digital-currency-addresses/lists/sanctioned_addresses_${t}.txt`;
  const [ofac, ic3, bybit, forta, ethLabels] = await Promise.all([
    Promise.all(["ETH", "ARB", "USDC", "USDT"].map((t) => get(ofacUrl(t)))),
    get(LABEL_SOURCES.ic3),
    get(LABEL_SOURCES.bybit),
    get(`${RAW}/forta-network/labelled-datasets/main/labels/1/etherscan_malicious_labels.csv`),
    get(`${RAW}/dawsbot/eth-labels/v1/data/csv/accounts.csv`),
  ]);

  const rows: LabelRow[] = [];
  // A sanctioned or published wallet address is the same key on every EVM chain.
  for (const address of addressesIn(ofac.join("\n")))
    for (const chain of ALL)
      rows.push({ address, chain, name: "OFAC sanctioned address", category: "sanctioned", source: "ofac" });

  const published = addressesIn(ic3.replace(/<[^>]+>/g, " "));
  if (published.length < 40) throw new Error(`IC3 page gave only ${published.length} addresses`);
  for (const address of published)
    for (const chain of ALL)
      rows.push({ address, chain, name: "TraderTraitor (FBI list)", category: "exploiter", source: "ic3" });

  // Bybit's bounty program publishes the addresses it tied to the hack, per chain.
  const hack = (JSON.parse(bybit) as Record<string, Record<string, string[]>>)["0221"] ?? {};
  const listed = Object.entries({ eth: "ethereum", arbi: "arbitrum", base: "base" } as const).flatMap(
    ([key, chain]) =>
      (hack[key] ?? []).map(
        (address): LabelRow => ({
          address,
          chain,
          name: "Bybit hack address (Bybit list)",
          category: "exploiter",
          source: "bybit",
        }),
      ),
  );
  if (listed.length < 10_000) throw new Error(`Bybit's list gave only ${listed.length} addresses`);

  for (const r of parseCsv(forta)) {
    const phishing = r.data_source === "etherscan-phish-hack-list";
    if (!phishing && !isExploitTag(r.wallet_tag)) continue;
    rows.push({
      address: r.banned_address,
      chain: "ethereum",
      name: phishing ? phishingName(r.wallet_tag) : r.wallet_tag.trim().slice(0, 60),
      category: phishing ? "other" : "exploiter",
      source: "forta",
    });
  }

  // An exchange's own wallet has the same owner on every EVM chain, but is often tagged on only one.
  // Borrowed rows go last, so a chain's own tag wins.
  const borrowed: LabelRow[] = [];
  for (const r of parseCsv(ethLabels)) {
    const hit = classifyEthLabel(r.label, r.nameTag);
    if (!hit) continue;
    const own = CHAINS[r.chainId];
    if (own) rows.push({ address: r.address, chain: own, ...hit, source: "eth-labels" });
    if (hit.category === "exchange" && !hit.name.endsWith("deposit address"))
      for (const chain of ALL)
        if (chain !== own) borrowed.push({ address: r.address, chain, ...hit, source: "eth-labels" });
  }
  rows.push(...borrowed);
  rows.push(...dropKnownVenues(listed, [...rows, ...readLabelFiles().filter((r) => r.source.startsWith("https"))]));
  return mergeLabels(rows).sort((a, b) => a.address.localeCompare(b.address) || a.chain.localeCompare(b.chain));
}

async function main() {
  if (process.argv.includes("--refresh")) {
    const rows = await refresh();
    const file = path.join(process.cwd(), "data", "labels", "labels.csv");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      toCsv(
        ["address", "chain", "name", "category", "source"],
        rows.map((r) => [r.address, r.chain, r.name, r.category, r.source]),
      ),
    );
    console.log(`wrote ${rows.length} labels to ${path.relative(process.cwd(), file)}`);
  }
  const rows = readLabelFiles();
  if (rows.length === 0) throw new Error("no labels found in data/labels. Run with --refresh.");
  console.log(`loaded ${replaceLabels(rows)} labels`);
  const counts = new Map<string, number>();
  for (const r of rows) {
    const key = `${r.chain} ${r.category}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const [key, n] of [...counts].sort()) console.log(`  ${key}: ${n}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
