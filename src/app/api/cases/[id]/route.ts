import { caseSchema } from "@/contracts/schemas";
import mock from "@/contracts/mock-case.json";
import { getCase, listEvents } from "@/db/cases";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (id === "mock") return NextResponse.json({ ...mock, finished: true });
  if (id === "demo") return demoCase();
  const current = getCase(id);
  if (!current) return NextResponse.json({ error: "Case not found" }, { status: 404 });
  // Later confirms and rejects live in the case itself, so a finished case is read, not replayed.
  const finished = listEvents(id).some(({ event }) => event === "case.done" || event === "case.error");
  return NextResponse.json({ ...current, finished });
}

function demoCase() {
  const file = path.join(process.cwd(), "data", "demo", "case.json");
  if (!fs.existsSync(file)) {
    return NextResponse.json({ error: "Demo case is not prefetched" }, { status: 404 });
  }
  let body: unknown;
  try {
    body = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return NextResponse.json({ error: "Demo case could not be read" }, { status: 500 });
  }
  const parsed = caseSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Demo case is invalid" }, { status: 500 });
  return NextResponse.json({ ...parsed.data, finished: true });
}
