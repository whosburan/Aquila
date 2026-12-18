import type { Case } from "@/contracts/types";

export function createCase(_seed: Case["seed"]): Case {
  throw new Error("not implemented");
}

export function getCase(_id: string): Case | null {
  return null;
}
