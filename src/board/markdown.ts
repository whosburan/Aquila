import type { Case, CaseEdge, CaseNode, Evidence } from "@/contracts/types";
import { edgeCaption, nodeEvidence } from "./present";

export const EXPORT_FOOTER =
  "Investigative aid, not legal evidence. Verify every source before publishing or acting.";

function evidenceLines(evidence: Evidence[], indent = "-"): string[] {
  return evidence.flatMap((item) => {
    const lines = [`${indent} Evidence (${item.type}): ${item.ref}`];
    if (item.quote) lines.push(`${indent} Quote: ${item.quote}`);
    if (item.date) lines.push(`${indent} Date: ${item.date}`);
    if (item.sourceType) lines.push(`${indent} Source type: ${item.sourceType}`);
    return lines;
  });
}

function nodeSection(node: CaseNode): string[] {
  const lines = [
    `### ${node.title}`,
    "",
    `- Id: \`${node.id}\``,
    `- Kind: ${node.kind}`,
  ];
  if (node.chain) lines.push(`- Chain: ${node.chain}`);
  if (node.address) lines.push(`- Address: \`${node.address}\``);
  if (node.label) {
    lines.push(`- Label: ${node.label.name} (${node.label.category})`);
    lines.push(`- Label source: ${node.label.source}`);
  }
  lines.push(`- Added by: ${node.addedBy}`);
  lines.push(...evidenceLines(nodeEvidence(node)));
  lines.push("");
  return lines;
}

function edgeSection(edge: CaseEdge, titles: Map<string, string>): string[] {
  const from = titles.get(edge.from) ?? edge.from;
  const to = titles.get(edge.to) ?? edge.to;
  const lines = [
    `### ${from} → ${to}`,
    "",
    `- Id: \`${edge.id}\``,
    `- Kind: ${edge.kind}`,
    `- Status: ${edge.status}`,
    `- Added by: ${edge.addedBy}`,
    `- Label: ${edgeCaption(edge)}`,
  ];
  if (edge.amount) {
    const usd = edge.amount.usd === undefined ? "" : ` (${edge.amount.usd} USD)`;
    lines.push(`- Amount: ${edge.amount.value} ${edge.amount.token}${usd}`);
  }
  if (edge.time) lines.push(`- Time: ${edge.time}`);
  if (edge.kind === "inference" && typeof edge.confidence === "number") {
    lines.push(`- Confidence: ${edge.confidence}`);
  }
  lines.push(...evidenceLines(edge.evidence));
  lines.push("");
  return lines;
}

export function caseToMarkdown(caseFile: Case): string {
  const titles = new Map(caseFile.nodes.map((node) => [node.id, node.title]));
  const lines: string[] = [
    `# Aquila case ${caseFile.id}`,
    "",
    `Seed: \`${caseFile.seed.address}\``,
    `Chains: ${caseFile.seed.chains.join(", ")}`,
    `Depth: ${caseFile.seed.depth}`,
    "",
  ];

  if (caseFile.notes) {
    lines.push("## Summary", "", caseFile.notes.summary, "");
    if (caseFile.notes.timeline.length) {
      lines.push("## Timeline", "");
      for (const entry of caseFile.notes.timeline) {
        lines.push(`- ${entry.time}: ${entry.event}`);
        lines.push(...evidenceLines(entry.evidence, "  -"));
      }
      lines.push("");
    }
    if (caseFile.notes.patterns.length) {
      lines.push("## Patterns", "");
      for (const pattern of caseFile.notes.patterns) {
        lines.push(`- ${pattern.name}`);
        lines.push(...evidenceLines(pattern.evidence, "  -"));
      }
      lines.push("");
    }
    if (caseFile.notes.openQuestions.length) {
      lines.push("## Open questions", "");
      for (const question of caseFile.notes.openQuestions) lines.push(`- ${question}`);
      lines.push("");
    }
  }

  lines.push("## Cards", "");
  for (const node of caseFile.nodes) lines.push(...nodeSection(node));

  const visible = caseFile.edges.filter((edge) => edge.status !== "rejected");
  const rejected = caseFile.edges.filter((edge) => edge.status === "rejected");
  lines.push("## Strings", "");
  for (const edge of visible) lines.push(...edgeSection(edge, titles));
  if (rejected.length) {
    lines.push("## Rejected", "");
    for (const edge of rejected) lines.push(...edgeSection(edge, titles));
  }

  if (caseFile.log.length) {
    lines.push("## Log", "");
    for (const event of caseFile.log) {
      const detail = event.detail ? `: ${event.detail}` : "";
      lines.push(`- ${event.at} ${event.agent} ${event.action}${detail}`);
    }
    lines.push("");
  }

  lines.push(EXPORT_FOOTER, "");
  return lines.join("\n");
}
