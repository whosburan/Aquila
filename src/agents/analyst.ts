import { caseNotesSchema } from "@/contracts/schemas";
import type { CaseEdge, CaseNode, CaseNotes, Evidence } from "@/contracts/types";
import { extractJson, isTxHash, redactPrivate, truncateWords } from "@/agents/text";

/** Short stand-ins for hashes, links and ids in the prompt. Faster to write, and impossible to mistype. */
export class Aliases {
  private readonly byValue = new Map<string, string>();
  private readonly byAlias = new Map<string, string>();

  of(value: string): string {
    const known = this.byValue.get(value);
    if (known) return known;
    const alias = `r${this.byValue.size + 1}`;
    this.byValue.set(value, alias);
    this.byAlias.set(alias, value);
    return alias;
  }

  value(alias: unknown): string | undefined {
    return typeof alias === "string" ? this.byAlias.get(alias.trim()) : undefined;
  }
}

/** Put the real references back. An alias we never gave out is dropped. */
function expand(entries: unknown, aliases: Aliases): unknown {
  if (!Array.isArray(entries)) return entries;
  return entries.map((entry) => {
    if (!entry || typeof entry !== "object") return entry;
    const row = { ...(entry as Record<string, unknown>) };
    if (Array.isArray(row.evidence))
      row.evidence = row.evidence.flatMap((item) => {
        const ref = aliases.value(typeof item === "string" ? item : (item as { ref?: unknown } | null)?.ref);
        return ref ? [{ type: isTxHash(ref) ? "tx" : "url", ref }] : [];
      });
    if (Array.isArray(row.nodes)) row.nodes = row.nodes.flatMap((id) => aliases.value(id) ?? []);
    return row;
  }).filter((entry) => ((entry as { evidence?: unknown[] } | null)?.evidence?.length ?? 1) > 0);
}

export function parseNotes(text: string, aliases?: Aliases): CaseNotes | null {
  let value: unknown;
  try {
    value = extractJson(text);
  } catch {
    return null;
  }
  const notes = normalizeNotes(value) as Record<string, unknown>;
  if (aliases && notes && typeof notes === "object") {
    notes.timeline = expand(notes.timeline, aliases);
    notes.patterns = expand(notes.patterns, aliases);
  }
  const parsed = caseNotesSchema.safeParse(notes);
  return parsed.success ? parsed.data : null;
}

function normalizeNotes(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const row = { ...(value as Record<string, unknown>) };
  if (row.openQuestions === undefined && Array.isArray(row.open_questions)) row.openQuestions = row.open_questions;
  return row;
}

export function groundNotes(notes: CaseNotes, nodes: CaseNode[], edges: CaseEdge[]): CaseNotes | null {
  const known = new Map<string, Evidence>();
  for (const edge of edges) {
    if (edge.status === "rejected") continue;
    for (const item of edge.evidence) known.set(item.ref, item);
  }
  for (const node of nodes) {
    const evidence = node.meta?.evidence;
    if (!Array.isArray(evidence)) continue;
    for (const item of evidence) {
      if (!item || typeof item !== "object" || !("ref" in item) || typeof item.ref !== "string") continue;
      const ref = item.ref;
      const type = "type" in item && item.type === "tx" ? "tx" : isTxHash(ref) ? "tx" : "url";
      known.set(ref, {
        type,
        ref,
        ...("quote" in item && typeof item.quote === "string" ? { quote: item.quote } : {}),
        ...("date" in item && typeof item.date === "string" ? { date: item.date } : {}),
        ...("sourceType" in item && typeof item.sourceType === "string"
          ? { sourceType: item.sourceType as Evidence["sourceType"] }
          : {}),
      });
    }
  }

  const ground = (items: Evidence[]): Evidence[] => {
    const grounded: Evidence[] = [];
    for (const item of items) {
      const match = known.get(item.ref);
      if (!match) continue;
      const next: Evidence = { type: match.type, ref: match.ref };
      if (item.quote && match.quote && item.quote.trim() === match.quote.trim()) next.quote = match.quote;
      if (item.date && match.date && item.date === match.date) next.date = match.date;
      if (item.sourceType && match.sourceType && item.sourceType === match.sourceType) next.sourceType = match.sourceType;
      grounded.push(next);
    }
    return grounded;
  };

  const nodeIds = new Set(nodes.map((node) => node.id));
  const timeline = notes.timeline
    .map((entry) => ({
      time: entry.time,
      event: redactPrivate(entry.event),
      evidence: ground(entry.evidence),
    }))
    .filter((entry) => entry.evidence.length > 0)
    .sort((a, b) => a.time.localeCompare(b.time))
    .slice(0, 8);
  const patterns = notes.patterns
    .map((pattern) => ({
      name: redactPrivate(pattern.name),
      nodes: pattern.nodes.filter((id) => nodeIds.has(id)),
      evidence: ground(pattern.evidence),
    }))
    .filter((pattern) => pattern.evidence.length > 0 && pattern.nodes.length > 0);

  const groundedNotes: CaseNotes = {
    summary: truncateWords(redactPrivate(notes.summary), 120),
    timeline,
    patterns,
    openQuestions: notes.openQuestions.map((question) => redactPrivate(question)),
  };
  const parsed = caseNotesSchema.safeParse(groundedNotes);
  if (!parsed.success) return null;
  if (!parsed.data.summary.trim() && parsed.data.timeline.length === 0 && parsed.data.patterns.length === 0) {
    return null;
  }
  return parsed.data;
}
