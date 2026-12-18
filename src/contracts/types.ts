export type Chain = "ethereum" | "arbitrum" | "base";

export type AgentName =
  | "orchestrator"
  | "tracer"
  | "bridge-hunter"
  | "labeler"
  | "osint"
  | "analyst"
  | "fact-checker";

export type NodeKind = "wallet" | "contract" | "entity" | "tx" | "article" | "post" | "note";

export type LabelCategory =
  | "exchange"
  | "bridge"
  | "mixer"
  | "defi"
  | "sanctioned"
  | "exploiter"
  | "other";

export type EdgeKind = "transfer" | "claim" | "inference";

export type EdgeStatus = "proposed" | "confirmed" | "rejected" | "downgraded";

export type SourceType = "news" | "official" | "researcher" | "forum" | "other";

export interface Evidence {
  type: "tx" | "url";
  ref: string;
  quote?: string;
  date?: string;
  sourceType?: SourceType;
}

export interface EntityLabel {
  name: string;
  category: LabelCategory;
  source: string;
}

export interface CaseNode {
  id: string;
  kind: NodeKind;
  chain?: Chain;
  address?: string;
  title: string;
  label?: EntityLabel;
  meta?: Record<string, unknown>;
  addedBy: AgentName;
  createdAt: string;
  pinned?: boolean;
  hidden?: boolean;
}

export interface TransferAmount {
  value: string;
  token: string;
  usd?: number;
}

export interface CaseEdge {
  id: string;
  from: string;
  to: string;
  kind: EdgeKind;
  amount?: TransferAmount;
  time?: string;
  evidence: Evidence[];
  confidence?: number;
  status: EdgeStatus;
  addedBy: AgentName;
}

export interface TimelineEntry {
  time: string;
  event: string;
  evidence: Evidence[];
}

export interface Pattern {
  name: string;
  nodes: string[];
  evidence: Evidence[];
}

export interface CaseNotes {
  summary: string;
  timeline: TimelineEntry[];
  patterns: Pattern[];
  openQuestions: string[];
}

export interface AgentEvent {
  at: string;
  agent: AgentName;
  action: string;
  detail?: string;
  /** The agent is still at it. It stops being busy with its next event. */
  busy?: boolean;
  /** Wallets read so far, out of those found so far. */
  progress?: { done: number; total: number };
  /** What an answer rests on: transaction hashes and https links. */
  refs?: string[];
}

export interface CaseSeed {
  address: string;
  chains: Chain[];
  depth: number;
}

export interface Case {
  id: string;
  seed: CaseSeed;
  nodes: CaseNode[];
  edges: CaseEdge[];
  notes?: CaseNotes;
  log: AgentEvent[];
  fingerprint?: string;
  apiCalls?: number;
}

export const CHAIN_IDS: Record<Chain, number> = {
  ethereum: 1,
  arbitrum: 42161,
  base: 8453,
};

export const LIMITS = {
  maxNodes: 60,
  maxEdges: 150,
  maxApiCalls: 200,
  maxMs: 90_000,
  depth: 2,
  topFlows: 8,
  dustUsd: 50,
  dustShare: 0.001,
  osintFindings: 8,
  osintFromX: 4,
} as const;
