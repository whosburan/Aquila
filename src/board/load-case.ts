import fs from "node:fs";
import path from "node:path";
import mock from "@/contracts/mock-case.json";
import { caseSchema } from "@/contracts/schemas";
import type { Case } from "@/contracts/types";
import { getCase } from "@/db/cases";

function parseCase(value: unknown): Case | null {
  const parsed = caseSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function loadExportCase(id: string): Case | null {
  if (id === "mock") return parseCase(mock);

  try {
    const stored = getCase(id);
    if (stored) return parseCase(stored);
  } catch {
    // The case store is owned by the agents lane and may still throw.
  }

  if (id === "demo") {
    const file = path.join(process.cwd(), "data", "demo", "case.json");
    if (!fs.existsSync(file)) return null;
    try {
      return parseCase(JSON.parse(fs.readFileSync(file, "utf8")));
    } catch {
      return null;
    }
  }

  return null;
}
