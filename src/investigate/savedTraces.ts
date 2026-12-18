import { useSyncExternalStore } from "react";

/** A finished trace, remembered in this browser only. The case itself stays on the server. */
export interface SavedTrace {
  id: string;
  address: string;
  /** What the wallet is known as, if anything. */
  name: string;
  /** When its last round ended, in epoch milliseconds. */
  at: number;
}

const KEY = "aquila-traces";
const KEEP = 20;
const NONE: SavedTrace[] = [];
const listeners = new Set<() => void>();
let cached: { raw: string | null; list: SavedTrace[] } = { raw: null, list: NONE };

export function parseSaved(raw: string | null): SavedTrace[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return NONE;
    return value.filter(
      (item): item is SavedTrace =>
        typeof item?.id === "string" && typeof item.address === "string" && typeof item.name === "string" && Number.isFinite(item.at),
    );
  } catch {
    return NONE;
  }
}

/** Newest first. A trace that got another round moves up instead of showing twice. */
export function withTrace(list: SavedTrace[], trace: SavedTrace): SavedTrace[] {
  return [trace, ...list.filter((item) => item.id !== trace.id)].sort((a, b) => b.at - a.at).slice(0, KEEP);
}

function read(): SavedTrace[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // Some private windows have no storage. The list is simply empty there.
  }
  if (raw !== cached.raw) cached = { raw, list: parseSaved(raw) };
  return cached.list;
}

export function saveTrace(trace: SavedTrace): void {
  const next = JSON.stringify(withTrace(read(), trace));
  if (next === cached.raw) return;
  try {
    window.localStorage.setItem(KEY, next);
  } catch {
    return;
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab finished a trace.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export const useSavedTraces = () => useSyncExternalStore(subscribe, read, () => NONE);
