import fs from "node:fs";
import path from "node:path";
import { chainSchema } from "@/contracts/schemas";
import type { LabelCategory } from "@/contracts/types";
import { mergeLabels, type LabelRow } from "./classify";
import { parseCsv } from "./csv";

const CATEGORIES = new Set(["exchange", "bridge", "mixer", "defi", "sanctioned", "exploiter", "other"]);

function readFile(name: string): LabelRow[] {
  const file = path.join(process.cwd(), "data", "labels", name);
  if (!fs.existsSync(file)) return [];
  return parseCsv(fs.readFileSync(file, "utf8")).flatMap((r) => {
    const chain = chainSchema.safeParse(r.chain);
    if (!chain.success || !r.name || !CATEGORIES.has(r.category)) return [];
    return [
      {
        address: r.address,
        chain: chain.data,
        name: r.name,
        category: r.category as LabelCategory,
        source: r.source,
      },
    ];
  });
}

/** The committed label files. Manual rows come first, so they win within a category. */
export function readLabelFiles(): LabelRow[] {
  return mergeLabels([...readFile("manual.csv"), ...readFile("labels.csv")]);
}
