import type { Chain } from "@/contracts/types";

export interface ApiBudget {
  used: number;
  max: number;
}

export interface AdapterDeps {
  fetchImpl?: typeof fetch;
  now?: Date;
  budget?: ApiBudget;
  /** Set when Blockscout rejects a chain. Later reads on that chain do not call out. */
  deadChains?: Set<Chain>;
  /** Overrides the env key. Tests pass a fixture key so a real key never enters the URL. */
  apiKey?: string;
}

export function budgetLeft(deps?: AdapterDeps): boolean {
  if (!deps?.budget) return true;
  return deps.budget.used < deps.budget.max;
}

export function noteNetwork(deps?: AdapterDeps): void {
  if (deps?.budget) deps.budget.used += 1;
}

/** Blockscout's free plan allows 5 requests per second, counted across every wallet and chain. */
const SPACING_MS = 215;
const TIMEOUT_MS = 12_000;
let nextStart = 0;

export const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The network fetch for Blockscout. Starts are spaced out, so many wallets can load at once. */
export const spacedFetch: typeof fetch = async (input, init) => {
  const now = Date.now();
  const at = Math.max(now, nextStart);
  nextStart = at + SPACING_MS;
  if (at > now) await pause(at - now);
  return fetch(input, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
};
