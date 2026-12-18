import { encodeSse } from "@/contracts/events";
import mock from "@/contracts/mock-case.json";
import type { Case } from "@/contracts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const demo = mock as Case;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function GET() {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: Parameters<typeof encodeSse>[0], data: unknown) => {
        controller.enqueue(encoder.encode(encodeSse(event, data)));
      };
      try {
        for (const node of demo.nodes) {
          send("node.added", { node });
          await sleep(200);
        }
        for (const edge of demo.edges) {
          send("edge.added", { edge });
          await sleep(120);
        }
        for (const event of demo.log) {
          send("agent.event", { event });
        }
        if (demo.notes) send("notes.ready", { notes: demo.notes });
        send("case.done", {
          caseId: demo.id,
          stats: {
            nodes: demo.nodes.length,
            edges: demo.edges.length,
            apiCalls: demo.apiCalls ?? 0,
          },
        });
        controller.close();
      } catch (error) {
        const message = error instanceof Error ? error.message : "mock replay failed";
        send("case.error", { message });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
