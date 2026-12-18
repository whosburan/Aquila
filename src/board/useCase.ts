"use client";

import { useEffect, useState } from "react";
import { SSE_EVENTS, type SseEventName, type SsePayload } from "../contracts/events";
import type { Case } from "../contracts/types";
import { applyEvent, initialCaseView, viewFromCase, type CaseView } from "./caseState";

export function useCase(id: string): CaseView {
  const [view, setView] = useState(() => initialCaseView(id));
  const [trackedId, setTrackedId] = useState(id);

  if (trackedId !== id) {
    setTrackedId(id);
    setView(initialCaseView(id));
  }

  useEffect(() => {
    let alive = true;
    let source: EventSource | null = null;
    let current = initialCaseView(id);

    const publish = (next: CaseView) => {
      if (!alive) return;
      current = next;
      // Drop a write from the previous id if that stream resolves after the switch.
      setView((prev) => (prev.id === id ? next : prev));
    };

    const close = () => {
      source?.close();
      source = null;
    };

    void (async () => {
      try {
        const res = await fetch(`/api/cases/${encodeURIComponent(id)}`, { cache: "no-store" });
        if (alive && res.ok) {
          const body: unknown = await res.json();
          if (isCase(body)) publish(viewFromCase({ ...body, id }));
        }
      } catch {
        // GET is a head start. A missing route still leaves the event stream.
      }
      if (!alive) return;

      source = new EventSource(`/api/cases/${encodeURIComponent(id)}/events`);
      for (const name of SSE_EVENTS) {
        source.addEventListener(name, (ev) => {
          if (!alive) return;
          const payload = parsePayload(name, (ev as MessageEvent).data);
          if (!payload) return;
          const next = applyEvent(current, payload);
          publish(next);
          if (next.status === "done" || next.status === "error") close();
        });
      }
    })();

    return () => {
      alive = false;
      close();
    };
  }, [id]);

  return view;
}

function isCase(value: unknown): value is Case {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<Case>;
  return (
    typeof row.id === "string" &&
    !!row.seed &&
    typeof row.seed.address === "string" &&
    Array.isArray(row.nodes) &&
    Array.isArray(row.edges)
  );
}

function parsePayload(name: SseEventName, raw: unknown): SsePayload | null {
  if (typeof raw !== "string") return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    return { event: name, data } as SsePayload;
  } catch {
    return null;
  }
}
