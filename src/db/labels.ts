import type { LookupLabelResult } from "@/contracts/tools";
import type { Chain } from "@/contracts/types";
import { sourceUrl, type LabelRow } from "@/labels/classify";
import { readLabelFiles } from "@/labels/files";
import { getDb } from "./index";

let ready = false;

/** Replace every stored label with these rows. */
export function replaceLabels(rows: LabelRow[]): number {
  const db = getDb();
  const insert = db.prepare(
    "INSERT OR REPLACE INTO labels (address, chain, name, category, source) VALUES (?, ?, ?, ?, ?)",
  );
  db.transaction(() => {
    db.prepare("DELETE FROM labels").run();
    for (const r of rows) {
      const url = sourceUrl(r.source);
      if (url) insert.run(r.address.toLowerCase(), r.chain, r.name, r.category, url);
    }
  })();
  ready = true;
  return (db.prepare("SELECT COUNT(*) AS n FROM labels").get() as { n: number }).n;
}

/** A fresh clone has no database, so fill an empty table from the committed files on first use. */
function ensureLabels(): void {
  if (ready) return;
  ready = true;
  const any = getDb().prepare("SELECT 1 FROM labels LIMIT 1").get();
  if (!any) replaceLabels(readLabelFiles());
}

export function findLabel(chain: Chain, address: string): LookupLabelResult | null {
  ensureLabels();
  const row = getDb()
    .prepare("SELECT name, category, source FROM labels WHERE address = ? AND chain = ?")
    .get(address.toLowerCase(), chain) as LookupLabelResult | undefined;
  return row ?? null;
}
