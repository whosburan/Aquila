import { runCase } from "@/agents/orchestrator";
import { limitMessage, takeRun } from "@/agents/run-limit";
import { chainSchema } from "@/contracts/schemas";
import { listEvents, markError, createCase } from "@/db/cases";
import { NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  address: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  chains: z.array(chainSchema).min(1),
  depth: z.number().int().min(1).max(2),
});

const running = new Set<Promise<void>>();

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid case request" }, { status: 400 });
  }
  const seed = {
    address: parsed.data.address.toLowerCase(),
    chains: [...new Set(parsed.data.chains)],
    depth: parsed.data.depth,
  };
  const wait = takeRun();
  if (wait > 0) return NextResponse.json({ error: limitMessage(wait) }, { status: 429 });
  const created = createCase(seed);
  const task = runCase(seed, created.id)
    .catch((error: unknown) => {
      const events = listEvents(created.id);
      const finished = events.some((payload) => payload.event === "case.done" || payload.event === "case.error");
      if (!finished) {
        const message = error instanceof Error ? error.message : "case failed";
        markError(created.id, message);
      }
    })
    .finally(() => {
      running.delete(task);
    });
  running.add(task);
  return NextResponse.json({ caseId: created.id });
}
