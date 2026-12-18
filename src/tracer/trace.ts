import type { CaseEdge, CaseNode, Chain } from "@/contracts/types";

export interface TraceResult {
  nodes: CaseNode[];
  edges: CaseEdge[];
  apiCalls: number;
}

export async function trace(_input: {
  address: string;
  chains: Chain[];
  depth: number;
}): Promise<TraceResult> {
  throw new Error("not implemented");
}
