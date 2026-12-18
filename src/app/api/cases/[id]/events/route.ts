import { SSE_EVENTS, encodeSse, type SseEventName, type SsePayload } from "@/contracts/events";
import { currentEvents, getCase, listEvents, subscribe } from "@/db/cases";
import fs from "node:fs";
import path from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
};

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (id === "demo") return replayDemo();
  return liveCase(id, request.signal);
}

function replayDemo() {
  const file = path.join(process.cwd(), "data", "demo", "events.jsonl");
  return eventStream(async (send, closed) => {
    if (!fs.existsSync(file)) {
      send("case.error", { message: "Demo replay file is missing" });
      return;
    }
    const lines = fs.readFileSync(file, "utf8").split(/\n/);
    let sent = false;
    for (const line of lines) {
      if (closed()) return;
      const trimmed = line.trim();
      if (!trimmed) continue;
      let payload: SsePayload;
      try {
        payload = parsePayload(trimmed);
      } catch {
        send("case.error", { message: "Demo replay file is invalid" });
        return;
      }
      sent = true;
      send(payload.event, payload.data);
      if (payload.event === "case.done" || payload.event === "case.error") return;
      // Slow enough to read what the agents say, fast enough for a demo.
      await sleep(payload.event === "agent.event" ? 260 : 45);
    }
    if (!sent) send("case.error", { message: "Demo replay file is empty" });
  });
}

function liveCase(id: string, signal: AbortSignal) {
  return eventStream(async (send, closed) => {
    if (!getCase(id)) {
      send("case.error", { message: "Case not found" });
      return;
    }
    const seen = new Set<string>();
    let finished = false;
    let resolveFinished = () => {};
    const done = new Promise<void>((resolve) => {
      resolveFinished = resolve;
    });
    const emit = (payload: SsePayload) => {
      if (finished || closed()) return;
      const key = JSON.stringify(payload);
      if (seen.has(key)) return;
      seen.add(key);
      send(payload.event, payload.data);
      if (payload.event === "case.done" || payload.event === "case.error") {
        finished = true;
        resolveFinished();
      }
    };
    const unsubscribe = subscribe(id, emit);
    const abort = () => {
      finished = true;
      resolveFinished();
    };
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    try {
      for (const payload of currentEvents(listEvents(id))) {
        emit(payload);
        if (finished) break;
      }
      if (!finished) await done;
    } finally {
      signal.removeEventListener("abort", abort);
      unsubscribe();
    }
  });
}

function parsePayload(line: string): SsePayload {
  const value = JSON.parse(line) as SsePayload;
  if (!value || typeof value !== "object" || !("data" in value)) throw new Error("bad event");
  if (!(SSE_EVENTS as readonly string[]).includes(value.event)) throw new Error("bad event");
  return value;
}

function eventStream(run: (send: (event: SseEventName, data: unknown) => void, closed: () => boolean) => Promise<void>) {
  const encoder = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream({
    async start(controller) {
      const close = () => {
        if (closed) return;
        closed = true;
        controller.close();
      };
      const send = (event: SseEventName, data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(encodeSse(event, data)));
        if (event === "case.done" || event === "case.error") close();
      };
      try {
        await run(send, () => closed);
      } catch (error) {
        const message = error instanceof Error ? error.message : "event stream failed";
        send("case.error", { message });
      } finally {
        close();
      }
    },
  });
  return new Response(stream, { headers: HEADERS });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
