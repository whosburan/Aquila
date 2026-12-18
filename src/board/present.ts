import type { CaseEdge, CaseNode, Chain, EdgeKind, Evidence } from "@/contracts/types";

export const CHAIN_LABEL: Record<Chain, string> = {
  ethereum: "ETH",
  arbitrum: "ARB",
  base: "BASE",
};

export function shortAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function formatAmount(value: string): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return value;
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(numeric);
}

export function edgeCaption(edge: CaseEdge): string {
  if (edge.kind === "inference") {
    return `${Math.round((edge.confidence ?? 0) * 100)}%`;
  }
  if (edge.kind === "transfer" && edge.amount) {
    return `${formatAmount(edge.amount.value)} ${edge.amount.token}`;
  }
  const source = edge.evidence.find((item) => item.sourceType)?.sourceType;
  return source ?? "claim";
}

export function readEvidence(value: unknown): Evidence[] {
  if (!Array.isArray(value)) return [];
  const evidence: Evidence[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Evidence;
    if ((record.type !== "tx" && record.type !== "url") || typeof record.ref !== "string" || !record.ref) {
      continue;
    }
    evidence.push({
      type: record.type,
      ref: record.ref,
      quote: typeof record.quote === "string" ? record.quote : undefined,
      date: typeof record.date === "string" ? record.date : undefined,
      sourceType: record.sourceType,
    });
  }
  return evidence;
}

export function nodeEvidence(node: CaseNode): Evidence[] {
  return readEvidence(node.meta?.evidence);
}

export function visibleNodes(nodes: CaseNode[], chain: Chain | "all"): CaseNode[] {
  return nodes.filter((node) => {
    if (node.hidden) return false;
    if (chain === "all" || !node.chain) return true;
    return node.chain === chain;
  });
}

export function visibleEdges(edges: CaseEdge[], nodes: CaseNode[], kind: EdgeKind | "all"): CaseEdge[] {
  const ids = new Set(nodes.map((node) => node.id));
  return edges.filter((edge) => {
    if (edge.status === "rejected") return false;
    if (!edge.evidence || edge.evidence.length === 0) return false;
    if (kind !== "all" && edge.kind !== kind) return false;
    return ids.has(edge.from) && ids.has(edge.to);
  });
}

export function httpsUrl(ref: string): string | null {
  try {
    const url = new URL(ref);
    if (url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}
