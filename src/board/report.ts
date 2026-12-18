import type {
  Case,
  CaseEdge,
  CaseNode,
  Chain,
  Evidence,
  TransferAmount,
} from "@/contracts/types";
import { explorerTx } from "@/board/caseState";

export const REPORT_FOOTER =
  "Investigative aid, not legal evidence. Verify every source before publishing or acting.";

const NAMED_IN_SOURCE = "named in source";
const TX_HASH = /^0x[0-9a-fA-F]{64}$/;

export interface ReportLink {
  label: string;
  href: string;
}

export interface ReportParty {
  title: string;
  address?: string;
}

export interface ReportFinding {
  kind: CaseEdge["kind"];
  from: ReportParty;
  to: ReportParty;
  amount: string;
  status: CaseEdge["status"];
  evidence: ReportLink[];
}

export interface ReportEntry {
  time: string;
  event: string;
  evidence: ReportLink[];
}

export interface CaseReport {
  id: string;
  seed: { address: string; chains: Chain[]; depth: number };
  summary: string;
  findings: ReportFinding[];
  sources: ReportLink[];
  timeline: ReportEntry[];
  openQuestions: string[];
}

function formatAmount(amount: TransferAmount | undefined): string {
  if (!amount) return "—";
  const base = `${amount.value} ${amount.token}`.trim();
  return typeof amount.usd === "number" ? `${base} (USD ${amount.usd})` : base;
}

function partyOf(node: CaseNode | undefined, fallbackId: string): ReportParty {
  if (!node) return { title: fallbackId };
  if (node.title === NAMED_IN_SOURCE) return { title: NAMED_IN_SOURCE };
  return node.address ? { title: node.title, address: node.address } : { title: node.title };
}

function evidenceChain(edge: CaseEdge, nodes: Map<string, CaseNode>): Chain | undefined {
  const from = nodes.get(edge.from)?.chain;
  const to = nodes.get(edge.to)?.chain;
  // A bridge guess cites the arrival. Transfers cite the chain they left.
  if (edge.kind === "inference") return to ?? from;
  return from ?? to;
}

function readEvidence(value: unknown): Evidence[] {
  if (!Array.isArray(value)) return [];
  const out: Evidence[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<Evidence>;
    if ((row.type !== "tx" && row.type !== "url") || typeof row.ref !== "string") continue;
    out.push({ type: row.type, ref: row.ref });
  }
  return out;
}

export function buildReport(c: Case): CaseReport {
  const nodes = new Map(c.nodes.map((node) => [node.id, node]));
  const sources = new Map<string, ReportLink>();
  const txSeen = new Map<string, ReportLink>();

  const add = (link: ReportLink) => {
    if (!sources.has(link.href)) sources.set(link.href, link);
  };

  const toLink = (ev: Evidence, chain: Chain | undefined): ReportLink | null => {
    if (ev.type === "tx" && TX_HASH.test(ev.ref)) {
      const known = txSeen.get(ev.ref);
      if (known) {
        add(known);
        return known;
      }
      const link = { label: ev.ref, href: explorerTx(chain, ev.ref) };
      txSeen.set(ev.ref, link);
      add(link);
      return link;
    }
    if (ev.type === "url" && ev.ref.startsWith("https://")) {
      const link = { label: ev.ref, href: ev.ref };
      add(link);
      return link;
    }
    return null;
  };

  const linksFrom = (evidence: Evidence[], chain: Chain | undefined): ReportLink[] => {
    const out: ReportLink[] = [];
    const seen = new Set<string>();
    for (const ev of evidence) {
      const link = toLink(ev, chain);
      if (!link || seen.has(link.href)) continue;
      seen.add(link.href);
      out.push(link);
    }
    return out;
  };

  const findings = c.edges
    .filter((edge) => edge.status !== "rejected")
    .map((edge) => ({
      kind: edge.kind,
      from: partyOf(nodes.get(edge.from), edge.from),
      to: partyOf(nodes.get(edge.to), edge.to),
      amount: formatAmount(edge.amount),
      status: edge.status,
      evidence: linksFrom(edge.evidence, evidenceChain(edge, nodes)),
    }));

  for (const node of c.nodes) {
    if (node.label?.source.startsWith("https://")) {
      add({ label: node.label.source, href: node.label.source });
    }
    linksFrom(readEvidence(node.meta?.evidence), node.chain);
  }

  const timeline = (c.notes?.timeline ?? []).map((entry) => ({
    time: entry.time,
    event: entry.event,
    evidence: linksFrom(entry.evidence, undefined),
  }));

  for (const pattern of c.notes?.patterns ?? []) {
    linksFrom(pattern.evidence, undefined);
  }

  return {
    id: c.id,
    seed: {
      address: c.seed.address,
      chains: [...c.seed.chains],
      depth: c.seed.depth,
    },
    summary: c.notes?.summary.trim() || "No summary yet.",
    findings,
    sources: [...sources.values()],
    timeline,
    openQuestions: (c.notes?.openQuestions ?? []).map((question) => question.trim()).filter(Boolean),
  };
}

function cell(value: string): string {
  return value.replaceAll("|", "\\|").replaceAll("\r\n", " ").replaceAll("\n", " ").trim();
}

function mdLink(link: ReportLink): string {
  const label = link.label.replaceAll("[", "").replaceAll("]", "");
  const href = link.href.replaceAll("(", "%28").replaceAll(")", "%29");
  return `[${label}](${href})`;
}

function partyText(party: ReportParty): string {
  if (party.title === NAMED_IN_SOURCE) return NAMED_IN_SOURCE;
  const title = party.title.replaceAll("`", "'");
  return party.address ? `${title} (\`${party.address}\`)` : title;
}

function findingsTable(report: CaseReport): string {
  const head = "| Kind | From | To | Amount | Status | Evidence |";
  const rule = "| --- | --- | --- | --- | --- | --- |";
  if (report.findings.length === 0) return `${head}\n${rule}\n| — | — | — | — | — | — |`;
  const rows = report.findings.map((row) => {
    const evidence = row.evidence.map(mdLink).join(", ") || "—";
    return `| ${[
      row.kind,
      partyText(row.from),
      partyText(row.to),
      row.amount,
      row.status,
      evidence,
    ]
      .map(cell)
      .join(" | ")} |`;
  });
  return [head, rule, ...rows].join("\n");
}

function linkList(links: ReportLink[]): string {
  if (links.length === 0) return "None.";
  return links.map((link) => `- ${mdLink(link)}`).join("\n");
}

function timelineBlock(report: CaseReport): string {
  if (report.timeline.length === 0) return "No timeline yet.";
  return report.timeline
    .map((entry) => {
      const evidence = entry.evidence.map(mdLink).join(", ");
      return evidence
        ? `- ${entry.time} — ${entry.event} ${evidence}`
        : `- ${entry.time} — ${entry.event}`;
    })
    .join("\n");
}

function questionsBlock(report: CaseReport): string {
  if (report.openQuestions.length === 0) return "None.";
  return report.openQuestions.map((question) => `- ${question}`).join("\n");
}

export function caseToMarkdown(c: Case): string {
  const report = buildReport(c);
  const body = [
    `# Aquila case ${report.id}`,
    [
      `- Address: \`${report.seed.address}\``,
      `- Chains: ${report.seed.chains.join(", ")}`,
      `- Depth: ${report.seed.depth}`,
    ].join("\n"),
    `## Summary\n\n${report.summary}`,
    `## Findings\n\n${findingsTable(report)}`,
    `## Sources\n\n${linkList(report.sources)}`,
    `## Timeline\n\n${timelineBlock(report)}`,
    `## Open questions\n\n${questionsBlock(report)}`,
  ].join("\n\n");
  return `${body}\n\n${REPORT_FOOTER}\n`;
}

export async function loadCase(id: string): Promise<Case | null> {
  if (id === "mock") {
    const mod = await import("@/contracts/mock-case.json");
    return mod.default as Case;
  }
  if (id === "demo") {
    const mod = await import("../../data/demo/case.json");
    return mod.default as unknown as Case;
  }
  try {
    const { getCase } = await import("@/db/cases");
    const found = await Promise.resolve(getCase(id));
    return found ?? null;
  } catch {
    return null;
  }
}
