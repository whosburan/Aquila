import { SSE_EVENTS, type SsePayload } from "@/contracts/events";
import { caseSchema } from "@/contracts/schemas";
import { LIMITS, type Case, type Evidence } from "@/contracts/types";

const isTx = (e: Evidence) => e.type === "tx" && /^0x[0-9a-fA-F]{64}$/.test(e.ref);
const isUrl = (e: Evidence) => e.type === "url" && e.ref.startsWith("https://");

/** Every way a finished demo case breaks the evidence rule, the caps or the replay. Empty means good. */
export function checkCase(input: unknown): string[] {
  const parsed = caseSchema.safeParse(input);
  if (!parsed.success)
    return parsed.error.issues.slice(0, 10).map((i) => `case.json ${i.path.join(".")}: ${i.message}`);
  const c = parsed.data as Case;
  const problems: string[] = [];

  if (c.nodes.length === 0) problems.push("no nodes");
  if (c.nodes.length > LIMITS.maxNodes) problems.push(`${c.nodes.length} nodes, cap is ${LIMITS.maxNodes}`);
  if (c.edges.length > LIMITS.maxEdges) problems.push(`${c.edges.length} edges, cap is ${LIMITS.maxEdges}`);
  if ((c.apiCalls ?? 0) > LIMITS.maxApiCalls)
    problems.push(`${c.apiCalls} API calls, cap is ${LIMITS.maxApiCalls}`);
  if (!c.notes) problems.push("case notes are missing");

  const ids = new Set(c.nodes.map((n) => n.id));
  if (ids.size !== c.nodes.length) problems.push("duplicate node ids");
  if (new Set(c.edges.map((e) => e.id)).size !== c.edges.length) problems.push("duplicate edge ids");
  const linked = new Set(c.edges.flatMap((e) => [e.from, e.to]));

  for (const n of c.nodes) {
    if (n.label && !n.label.source.startsWith("https://")) problems.push(`node ${n.id}: label has no https source`);
    if (n.kind === "wallet" || n.kind === "contract") {
      if (!n.address) problems.push(`node ${n.id}: no address`);
      if (!linked.has(n.id)) problems.push(`node ${n.id}: no edge`);
    }
    if (n.kind === "article" || n.kind === "post" || n.kind === "note") {
      const evidence = n.meta?.evidence;
      if (!Array.isArray(evidence) || !evidence.some((e) => isUrl(e as Evidence)))
        problems.push(`node ${n.id}: ${n.kind} has no https source`);
    }
  }

  const posts = c.nodes.filter((n) => n.kind === "post").length;
  const findings = posts + c.nodes.filter((n) => n.kind === "article").length;
  if (findings > LIMITS.osintFindings) problems.push(`${findings} findings, cap is ${LIMITS.osintFindings}`);
  if (posts > LIMITS.osintFromX) problems.push(`${posts} posts, cap is ${LIMITS.osintFromX}`);

  for (const e of c.edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) problems.push(`edge ${e.id}: points at a missing node`);
    const ok =
      e.kind === "transfer"
        ? e.evidence.some(isTx)
        : e.kind === "claim"
          ? e.evidence.some(isUrl)
          : e.evidence.some((x) => isTx(x) || isUrl(x));
    if (!ok) problems.push(`edge ${e.id}: ${e.kind} has no valid receipt`);
    if (e.kind === "inference" && e.confidence === undefined) problems.push(`edge ${e.id}: guess has no confidence`);
  }
  for (const kind of ["transfer", "claim", "inference"] as const)
    if (!c.edges.some((e) => e.kind === kind && e.status !== "rejected"))
      problems.push(`no visible ${kind} edge`);

  if (/https:\/\/(www\.)?example\.com/.test(JSON.stringify(c))) problems.push("contains mock data (example.com)");
  return problems;
}

/** Check that replaying events.jsonl builds the same board as case.json. */
export function checkEvents(jsonl: string, c: Pick<Case, "nodes" | "edges">): string[] {
  const problems: string[] = [];
  const nodes = new Set<string>();
  const edges = new Map<string, string>();
  let notes = false;
  let last = "";

  jsonl.split("\n").forEach((line, i) => {
    if (!line.trim()) return;
    let p: SsePayload;
    try {
      p = JSON.parse(line) as SsePayload;
    } catch {
      problems.push(`events.jsonl line ${i + 1}: not JSON`);
      return;
    }
    if (!SSE_EVENTS.includes(p?.event) || !p.data) {
      problems.push(`events.jsonl line ${i + 1}: unknown event ${String(p?.event)}`);
      return;
    }
    last = p.event;
    if (p.event === "node.added") nodes.add(p.data.node.id);
    if (p.event === "edge.added" || p.event === "edge.updated") edges.set(p.data.edge.id, p.data.edge.status);
    if (p.event === "notes.ready") notes = true;
    if (p.event === "case.error") problems.push(`events.jsonl contains case.error: ${p.data.message}`);
  });

  if (last !== "case.done") problems.push(`events.jsonl ends with ${last || "nothing"}, not case.done`);
  if (!notes) problems.push("events.jsonl has no notes.ready");
  const lostNodes = c.nodes.filter((n) => !nodes.has(n.id));
  if (lostNodes.length) problems.push(`${lostNodes.length} nodes are never replayed, first ${lostNodes[0].id}`);
  const lostEdges = c.edges.filter((e) => edges.get(e.id) !== e.status);
  if (lostEdges.length)
    problems.push(`${lostEdges.length} edges are missing or end with another status, first ${lostEdges[0].id}`);
  return problems;
}
