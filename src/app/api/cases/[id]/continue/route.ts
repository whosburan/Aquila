import { continueCase, logInstruction, MAX_INSTRUCTION } from "@/agents/follow-up";
import { limitMessage, takeRun } from "@/agents/run-limit";
import { hasPrivateMarker } from "@/agents/text";
import { SSE_EVENTS, type SsePayload } from "@/contracts/events";
import { caseSchema } from "@/contracts/schemas";
import { copyCase, getCase, isFinished, listEvents } from "@/db/cases";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ instruction: z.string().trim().min(3).max(MAX_INSTRUCTION) });
/** A round ends within 80 seconds. One that is silent for longer was cut off by a restart. */
const STALE_MS = 150_000;

/** Gives a finished case another round. The recorded demo is copied first, so the recording never changes. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: `Write what the agents should do, in 3 to ${MAX_INSTRUCTION} characters.` }, { status: 400 });
  const { instruction } = parsed.data;
  if (hasPrivateMarker(instruction))
    return NextResponse.json({ error: "Leave out email addresses and phone numbers. Aquila only looks into wallets, companies and public actors." }, { status: 400 });

  let caseId = id;
  if (id === "demo") {
    const wait = takeRun();
    if (wait > 0) return NextResponse.json({ error: limitMessage(wait) }, { status: 429 });
    const copied = copyDemo();
    if (!copied) return NextResponse.json({ error: "The demo case could not be copied." }, { status: 500 });
    caseId = copied;
  } else {
    if (!getCase(id)) return NextResponse.json({ error: "Case not found" }, { status: 404 });
    const events = listEvents(id);
    const last = events.findLast((payload) => payload.event === "agent.event");
    const quiet = last?.event === "agent.event" ? Date.now() - Date.parse(last.data.event.at) : 0;
    if (!isFinished(events) && quiet < STALE_MS)
      return NextResponse.json({ error: "The agents are still working. Wait until they are done." }, { status: 409 });
    const wait = takeRun();
    if (wait > 0) return NextResponse.json({ error: limitMessage(wait) }, { status: 429 });
  }

  // Written before the answer goes out, so the page finds the case running when it reconnects.
  logInstruction(caseId, instruction);
  void continueCase(caseId, instruction).catch((error: unknown) => console.error("follow-up failed", error));
  return NextResponse.json({ caseId });
}

function copyDemo(): string | null {
  const folder = path.join(process.cwd(), "data", "demo");
  try {
    const recorded = caseSchema.parse(JSON.parse(fs.readFileSync(path.join(folder, "case.json"), "utf8")));
    const events = fs
      .readFileSync(path.join(folder, "events.jsonl"), "utf8")
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line) as SsePayload)
      .filter(({ event }) => (SSE_EVENTS as readonly string[]).includes(event));
    return copyCase(recorded.seed, events);
  } catch (error) {
    console.error("demo copy failed", error);
    return null;
  }
}
