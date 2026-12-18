import type { SourceType } from "@/contracts/types";

export interface XAccount {
  handle: string;
  name: string;
  sourceType: Extract<SourceType, "official" | "news" | "researcher">;
  /** A public page that links to this exact account. Checked on 2026-12-18. */
  proof: string;
}

/**
 * Accounts whose posts keep their source type. Posts by anyone else count as "forum".
 * Trusted means we know who is speaking, not that a claim is true. It still shows as a claim.
 * The first 20 are used to focus X search, so keep the most useful ones at the top.
 */
export const X_ACCOUNTS: readonly XAccount[] = [
  { handle: "FBI", name: "FBI", sourceType: "official", proof: "https://www.fbi.gov" },
  { handle: "zachxbt", name: "ZachXBT", sourceType: "researcher", proof: "https://en.wikipedia.org/wiki/ZachXBT" },
  { handle: "Bybit_Official", name: "Bybit", sourceType: "official", proof: "https://announcements.bybit.com" },
  { handle: "peckshield", name: "PeckShield", sourceType: "researcher", proof: "https://rekt.news/bybit-rekt" },
  { handle: "PeckShieldAlert", name: "PeckShieldAlert", sourceType: "researcher", proof: "https://rekt.news/phemex-rekt" },
  { handle: "SlowMist_Team", name: "SlowMist", sourceType: "researcher", proof: "https://www.slowmist.com" },
  { handle: "MistTrack_io", name: "MistTrack", sourceType: "researcher", proof: "https://misttrack.io" },
  { handle: "arkham", name: "Arkham", sourceType: "researcher", proof: "https://arkm.com" },
  { handle: "elliptic", name: "Elliptic", sourceType: "researcher", proof: "https://www.elliptic.co" },
  { handle: "chainalysis", name: "Chainalysis", sourceType: "researcher", proof: "https://www.chainalysis.com" },
  { handle: "trmlabs", name: "TRM Labs", sourceType: "researcher", proof: "https://www.trmlabs.com" },
  { handle: "CyversAlerts", name: "Cyvers", sourceType: "researcher", proof: "https://cyvers.ai" },
  { handle: "BeosinAlert", name: "Beosin", sourceType: "researcher", proof: "https://beosin.com" },
  { handle: "BlockSecTeam", name: "BlockSec", sourceType: "researcher", proof: "https://blocksec.com" },
  { handle: "CertiKAlert", name: "CertiK Alert", sourceType: "researcher", proof: "https://rekt.news/bigone-rekt" },
  { handle: "THORChain", name: "THORChain", sourceType: "official", proof: "https://thorchain.org" },
  { handle: "USTreasury", name: "US Treasury", sourceType: "official", proof: "https://home.treasury.gov" },
  { handle: "TheJusticeDept", name: "US Department of Justice", sourceType: "official", proof: "https://www.justice.gov" },
  { handle: "coindesk", name: "CoinDesk", sourceType: "news", proof: "https://www.coindesk.com" },
  { handle: "TheBlockCo", name: "The Block", sourceType: "news", proof: "https://www.theblock.co" },
  // Trusted, but not part of the focused search.
  { handle: "Europol", name: "Europol", sourceType: "official", proof: "https://www.wikidata.org/wiki/Q207203" },
  { handle: "CertiK", name: "CertiK", sourceType: "researcher", proof: "https://www.certik.com" },
  { handle: "realScamSniffer", name: "Scam Sniffer", sourceType: "researcher", proof: "https://www.scamsniffer.io" },
  { handle: "HalbornSecurity", name: "Halborn", sourceType: "researcher", proof: "https://www.halborn.com" },
  { handle: "hackenclub", name: "Hacken", sourceType: "researcher", proof: "https://hacken.io" },
  { handle: "immunefi", name: "Immunefi", sourceType: "researcher", proof: "https://immunefi.com" },
  { handle: "nansen_ai", name: "Nansen", sourceType: "researcher", proof: "https://www.nansen.ai" },
  { handle: "RektHQ", name: "Rekt News", sourceType: "news", proof: "https://rekt.news" },
  { handle: "Cointelegraph", name: "Cointelegraph", sourceType: "news", proof: "https://cointelegraph.com" },
  { handle: "decryptmedia", name: "Decrypt", sourceType: "news", proof: "https://decrypt.co" },
];

/** For xSearch({ allowedXHandles }). xAI accepts at most 20. */
export const X_SEARCH_HANDLES: string[] = X_ACCOUNTS.slice(0, 20).map((account) => account.handle);

const BY_HANDLE = new Map(X_ACCOUNTS.map((account) => [account.handle.toLowerCase(), account]));

export function findXAccount(handle: string): XAccount | null {
  return BY_HANDLE.get(handle.trim().replace(/^@/, "").toLowerCase()) ?? null;
}
