import { osintFindingSchema } from "@/contracts/schemas";
import type { CaseNode, SourceType } from "@/contracts/types";
import { LIMITS } from "@/contracts/types";
import { extractJson, hasPrivateMarker, hashKey, isBlockedUrl, isHttpsUrl, isXUrl, truncateWords, unwrapArray } from "@/agents/text";
import type { z } from "zod";

export type OsintFinding = z.infer<typeof osintFindingSchema>;

export interface PreparedFinding {
  about: string;
  title: string;
  claim: string;
  url: string;
  quote?: string;
  date?: string;
  sourceType: SourceType;
  kind: "article" | "post";
  nodeId: string;
  edgeId: string;
}

const SOURCE_RANK: Record<SourceType, number> = {
  official: 0,
  news: 1,
  researcher: 2,
  other: 3,
  forum: 4,
};

export function osintIds(url: string): { nodeId: string; edgeId: string } {
  const key = hashKey(url);
  return { nodeId: `src-${key}`, edgeId: `claim-${key}` };
}

export function parseFindings(text: string): OsintFinding[] | null {
  let value: unknown;
  try {
    value = extractJson(text);
  } catch {
    return null;
  }
  const list = unwrapArray(value, ["findings", "results", "items"]);
  if (!list) {
    const one = osintFindingSchema.safeParse(normalizeFinding(value));
    return one.success ? [one.data] : null;
  }
  const parsed: OsintFinding[] = [];
  for (const item of list) {
    const result = osintFindingSchema.safeParse(normalizeFinding(item));
    if (!result.success) continue;
    if (!result.data.url.startsWith("https://") || !result.data.quote.trim() || !result.data.claim.trim()) continue;
    parsed.push(result.data);
  }
  if (list.length > 0 && parsed.length === 0) return null;
  return parsed;
}

function normalizeFinding(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const row = { ...(value as Record<string, unknown>) };
  if (row.sourceType === undefined && typeof row.source_type === "string") row.sourceType = row.source_type;
  if (typeof row.date === "string" && !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) row.date = null;
  if (row.date === undefined) row.date = null;
  return row;
}

export function prepareFinding(finding: OsintFinding): PreparedFinding | null {
  const url = finding.url.trim();
  if (!isHttpsUrl(url) || isBlockedUrl(url)) return null;
  const claim = finding.claim.trim();
  const quote = finding.quote.trim();
  if (!claim || !quote) return null;
  const ids = osintIds(url);
  const privatePerson = hasPrivateMarker(`${claim}\n${quote}`);
  if (privatePerson) {
    return {
      about: finding.about,
      title: "named in source",
      claim: "named in source",
      url,
      sourceType: finding.sourceType,
      kind: isXUrl(url) ? "post" : "article",
      nodeId: ids.nodeId,
      edgeId: ids.edgeId,
      date: finding.date ?? undefined,
    };
  }
  return {
    about: finding.about,
    title: truncateWords(claim, 24) + (claim.split(/\s+/).length > 24 ? "…" : ""),
    claim,
    url,
    quote: truncateWords(quote, 25),
    date: finding.date ?? undefined,
    sourceType: finding.sourceType,
    kind: isXUrl(url) ? "post" : "article",
    nodeId: ids.nodeId,
    edgeId: ids.edgeId,
  };
}

export function selectFindings(findings: PreparedFinding[], seen: Set<string>, xUsed: number): PreparedFinding[] {
  const fresh = findings.filter((finding) => !seen.has(finding.url));
  const ranked = [...fresh].sort((a, b) => SOURCE_RANK[a.sourceType] - SOURCE_RANK[b.sourceType]);
  const posts = ranked.filter((finding) => finding.kind === "post");
  const articles = ranked.filter((finding) => finding.kind === "article");
  const remaining = Math.max(0, LIMITS.osintFindings - seen.size);
  const pickedArticles = articles.slice(0, remaining);
  const postRoom = Math.min(Math.max(0, LIMITS.osintFromX - xUsed), remaining - pickedArticles.length);
  const pickedPosts = posts.slice(0, Math.max(0, postRoom));
  return [...pickedArticles, ...pickedPosts];
}

/** Who published it. For X that is the author's handle, which is already part of the link. */
function outletOf(url: string): string {
  const { hostname, pathname } = new URL(url);
  const host = hostname.replace(/^www\./, "");
  return isXUrl(url) && !pathname.startsWith("/i/") ? `@${pathname.split("/")[1]}` : host;
}

export function findingNode(finding: PreparedFinding, createdAt: string): CaseNode {
  const evidence = {
    type: "url" as const,
    ref: finding.url,
    ...(finding.quote ? { quote: finding.quote } : {}),
    ...(finding.date ? { date: finding.date } : {}),
    sourceType: finding.sourceType,
  };
  return {
    id: finding.nodeId,
    kind: finding.kind,
    title: finding.title,
    meta: { evidence: [evidence], outlet: outletOf(finding.url) },
    addedBy: "osint",
    createdAt,
  };
}
