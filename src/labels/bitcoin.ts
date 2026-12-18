import fs from "node:fs";
import path from "node:path";
import type { EntityLabel } from "@/contracts/types";
import { LABEL_SOURCES } from "./classify";

let listed: Set<string> | undefined;

/** Bitcoin addresses Bybit's bounty program tied to the 2025 hack. */
export function lookupBitcoin(address: string): EntityLabel | null {
  if (!listed) {
    const file = path.join(process.cwd(), "data", "labels", "bybit-bitcoin.txt");
    listed = new Set(fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean) : []);
  }
  if (!listed.has(address)) return null;
  return { name: "Bybit hack address (Bybit list)", category: "exploiter", source: LABEL_SOURCES.bybit };
}
