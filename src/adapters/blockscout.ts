import type { NormalizedTransfer, NormalizedTx, ToolInput } from "@/contracts/tools";

export async function getTransactions(_input: ToolInput): Promise<NormalizedTx[]> {
  throw new Error("not implemented");
}

export async function getTokenTransfers(_input: ToolInput): Promise<NormalizedTransfer[]> {
  throw new Error("not implemented");
}

export async function getInternalTxs(_input: ToolInput): Promise<NormalizedTx[]> {
  throw new Error("not implemented");
}
