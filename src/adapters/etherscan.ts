import type { ContractSourceResult, ToolInput } from "@/contracts/tools";

export async function getContractSource(_input: ToolInput): Promise<ContractSourceResult> {
  return { verified: false };
}
