import { factCheckVerdictsSchema } from "@/contracts/schemas";
import type { CaseEdge, CaseNode } from "@/contracts/types";
import { extractJson, isBlockedUrl, isHttpsUrl, isTxHash, unwrapArray } from "@/agents/text";

export interface Review {
  edge: CaseEdge;
  reason?: string;
}

export function reviewEdge(edge: CaseEdge): Review {
  if (edge.evidence.length === 0) {
    return { edge: { ...edge, status: "rejected" }, reason: "no evidence" };
  }
  if (edge.kind === "transfer") {
    const backed = edge.evidence.some((item) => item.type === "tx" && isTxHash(item.ref));
    if (!backed) return { edge: { ...edge, status: "rejected" }, reason: "transfer has no tx hash" };
    return { edge };
  }
  if (edge.kind === "claim") {
    const urls = edge.evidence.filter((item) => item.type === "url" && isHttpsUrl(item.ref) && !isBlockedUrl(item.ref));
    if (urls.length === 0) return { edge: { ...edge, status: "rejected" }, reason: "claim has no https URL" };
    const anonymous = urls.every((item) => item.sourceType === "forum");
    if (anonymous && edge.status !== "rejected" && edge.status !== "downgraded") {
      return { edge: { ...edge, status: "downgraded" }, reason: "anonymous or forum source" };
    }
    return { edge };
  }
  const confidence = edge.confidence;
  if (typeof confidence !== "number" || confidence < 0 || confidence > 1) {
    return { edge: { ...edge, status: "rejected" }, reason: "inference has no confidence" };
  }
  const backed = edge.evidence.some((item) => {
    if (item.type === "tx") return isTxHash(item.ref);
    return item.type === "url" && isHttpsUrl(item.ref) && !isBlockedUrl(item.ref);
  });
  if (!backed) return { edge: { ...edge, status: "rejected" }, reason: "inference has no receipt" };
  return { edge };
}

export function weakEdges(edges: CaseEdge[]): CaseEdge[] {
  return edges.filter((edge) => {
    if (edge.status === "rejected") return false;
    if (edge.kind !== "claim" && edge.kind !== "inference") return false;
    return edge.evidence.some((item) => {
      if (item.type !== "url" || !isHttpsUrl(item.ref) || isBlockedUrl(item.ref)) return false;
      return item.sourceType === "forum" || item.sourceType === "other" || item.sourceType === undefined;
    });
  });
}

export function parseVerdicts(text: string): { id: string; verdict: "keep" | "downgrade" | "remove"; reason: string }[] | null {
  let value: unknown;
  try {
    value = extractJson(text);
  } catch {
    return null;
  }
  const list = unwrapArray(value, ["verdicts", "results", "items"]);
  const parsed = factCheckVerdictsSchema.safeParse(list ?? value);
  if (!parsed.success) return null;
  return parsed.data;
}

export function applyVerdict(edge: CaseEdge, verdict: "keep" | "downgrade" | "remove"): CaseEdge {
  if (verdict === "keep") return edge;
  if (verdict === "downgrade") {
    if (edge.status === "rejected") return edge;
    return { ...edge, status: "downgraded" };
  }
  return { ...edge, status: "rejected" };
}

export function nodeLinked(node: CaseNode, edges: CaseEdge[]): boolean {
  return edges.some((edge) => edge.status !== "rejected" && (edge.from === node.id || edge.to === node.id));
}

export function nodePublishable(node: CaseNode, edges: CaseEdge[]): boolean {
  if (!node.id || !node.title || !node.addedBy || !node.createdAt) return false;
  if (node.kind === "wallet" || node.kind === "contract" || node.kind === "tx") {
    if ((node.kind === "wallet" || node.kind === "contract") && !node.address) return false;
    return nodeLinked(node, edges);
  }
  if (node.kind === "entity") {
    return Boolean(node.label && isHttpsUrl(node.label.source)) && nodeLinked(node, edges);
  }
  if (node.kind === "article" || node.kind === "post" || node.kind === "note") {
    const evidence = Array.isArray(node.meta?.evidence) ? node.meta.evidence : [];
    const sourced = evidence.some((item) => {
      if (!item || typeof item !== "object") return false;
      const ref = "ref" in item && typeof item.ref === "string" ? item.ref : "";
      const type = "type" in item ? item.type : "";
      return type === "url" && isHttpsUrl(ref) && !isBlockedUrl(ref);
    });
    return sourced && nodeLinked(node, edges);
  }
  return false;
}
