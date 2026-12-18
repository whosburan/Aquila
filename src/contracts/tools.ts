import type { Chain, LabelCategory } from "./types";

export interface ToolInput {
  chain: Chain;
  address: string;
  limit?: number;
}

export interface LookupLabelResult {
  name: string;
  category: LabelCategory;
  source: string;
}

export interface ContractSourceResult {
  verified: boolean;
  name?: string;
}

export interface NormalizedTx {
  hash: string;
  from: string;
  to: string | null;
  time: string;
  chain: Chain;
  value: string;
  token: string;
  usd?: number;
  tokenAddress?: string;
}

export type NormalizedTransfer = NormalizedTx;
