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
