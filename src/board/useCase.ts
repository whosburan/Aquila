"use client";

import { useCallback, useEffect, useState } from "react";
import { SSE_EVENTS, type SseEventName, type SsePayload } from "../contracts/events";
import type { Case } from "../contracts/types";
import { applyEvent, initialCaseView, viewFromCase, type CaseView } from "./caseState";

/**
 * Follow one case. A finished case loads in one go, a running one streams. With `recorded`, a saved
 * case is played back step by step, the way it was first traced.
 */
export function useCase(
  id: string,
  recorded = false,
): { view: CaseView; skip: () => void; replay: () => void; resume: () => void } {
  const [mode, setMode] = useState({ run: 0, skipped: false });
  // Counts the follow-ups. Each one connects again, with the board left as it is.
  const [round, setRound] = useState(0);
  const key = `${id}:${mode.run}`;
  const [state, setState] = useState(() => ({ key, view: initialCaseView(id) }));
  const { skipped } = mode;

  useEffect(() => {
    let alive = true;
    let source: EventSource | null = null;
    let current = initialCaseView(id);

    const publish = (next: CaseView) => {
      if (!alive) return;
      current = next;
      setState({ key, view: next });
    };
    const close = () => {
      source?.close();
      source = null;
    };

    void (async () => {
      const response = await fetch(`/api/cases/${encodeURIComponent(id)}`, { cache: "no-store" }).catch(() => null);
      if (!alive) return;
      if (response?.status === 404) {
        publish({ ...current, status: "error", error: id === "demo" ? "The demo case is not saved yet." : "There is no case with this link." });
        return;
      }
      const body: unknown = response?.ok ? await response.json().catch(() => null) : null;
      if (!alive) return;
      if (isCase(body)) {
        const finished = (body as { finished?: unknown }).finished === true;
        if (finished && (!recorded || skipped)) {
          publish({ ...viewFromCase({ ...body, id }), status: "done" });
          return;
        }
        // A recording starts from an empty board, but already knows which wallet it is about.
        publish(recorded ? { ...current, seed: body.seed } : viewFromCase({ ...body, id }));
      }

      source = new EventSource(`/api/cases/${encodeURIComponent(id)}/events`);
      for (const name of SSE_EVENTS) {
        source.addEventListener(name, (event) => {
          const payload = parsePayload(name, (event as MessageEvent).data);
          if (!alive || !payload) return;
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
  }, [id, key, recorded, skipped, round]);

  const skip = useCallback(() => setMode((m) => ({ run: m.run + 1, skipped: true })), []);
  const replay = useCallback(() => setMode((m) => ({ run: m.run + 1, skipped: false })), []);
  const resume = useCallback(() => {
    setState((now) => ({ ...now, view: { ...now.view, status: "live" } }));
    setRound((n) => n + 1);
  }, []);
  return { view: state.key === key ? state.view : initialCaseView(id), skip, replay, resume };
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
