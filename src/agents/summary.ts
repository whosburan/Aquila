import { caseNotesSchema } from "@/contracts/schemas";
import type { CaseEdge, CaseNode, CaseNotes, Evidence, TimelineEntry } from "@/contracts/types";

const money = (edge: CaseEdge) => edge.amount?.usd ?? 0;
const amount = (edge: CaseEdge) => {
  const value = Number(edge.amount?.value ?? 0);
  const shown = value.toLocaleString("en-US", { maximumFractionDigits: value < 10 ? 2 : 0 });
  return `${shown} ${edge.amount?.token ?? ""}${edge.amount?.usd ? ` (${usd(edge.amount.usd)})` : ""}`.trim();
};
export function usd(value: number): string {
  if (value >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `$${Math.round(value / 1e3)}K`;
  return `$${Math.round(value)}`;
}
const short = (address = "") => (address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address);
const name = (node?: CaseNode) =>
  !node ? "an unknown wallet" : node.label ? `${node.label.name.replace(/ \(.*\)$/, "")} ${short(node.address)}` : short(node.address) || node.title;

/**
 * Case notes computed from the board alone, with no model. Used when Grok is unavailable, so a case
 * always ends with a readable summary. It states only what the transfers and sources show.
 */
export function summarizeGraph(seedAddress: string, nodes: CaseNode[], edges: CaseEdge[]): CaseNotes | null {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const open = edges.filter((edge) => edge.status !== "rejected");
  const transfers = open.filter((edge) => edge.kind === "transfer").sort((a, b) => money(b) - money(a));
  if (transfers.length === 0) return null;
  const seeds = new Set(nodes.filter((node) => node.address?.toLowerCase() === seedAddress.toLowerCase()).map((n) => n.id));
  const into = transfers.filter((edge) => seeds.has(edge.to));
  const out = transfers.filter((edge) => seeds.has(edge.from));
  const guesses = open.filter((edge) => edge.kind === "inference").sort((a, b) => money(b) - money(a));
  const claims = open.filter((edge) => edge.kind === "claim");
  const seed = nodes.find((node) => seeds.has(node.id));

  const said: string[] = [];
  if (into[0]) said.push(`${amount(into[0])} reached the traced wallet from ${name(byId.get(into[0].from))}.`);
  if (out.length > 0) {
    const total = out.reduce((sum, edge) => sum + money(edge), 0);
    said.push(
      `It paid ${out.length === 1 ? name(byId.get(out[0].to)) : `${out.length} wallets on this board`}${total > 0 ? `, ${usd(total)} in all` : ""}.`,
    );
  }
  const swap = guesses.find((edge) => byId.get(edge.to)?.meta?.network === "bitcoin");
  if (swap) {
    const target = byId.get(swap.to);
    said.push(
      `The largest trail sent ${amount(swap)} into ${byId.get(swap.from)?.title ?? "a swap service"}. The swap memos name one Bitcoin address, ${short(target?.address)}${target?.label ? ", which is on Bybit's public list of hack addresses" : ""}.${typeof target?.meta?.payout === "string" ? ` ${target.meta.payout}.` : ""}`,
    );
  } else if (guesses[0]) {
    said.push(`A likely bridge crossing was found, at ${Math.round((guesses[0].confidence ?? 0) * 100)}% confidence.`);
  }
  const flagged = nodes.filter((n) => n.label && ["exploiter", "sanctioned", "mixer"].includes(n.label.category)).length;
  if (flagged > 0) said.push(`${flagged} of the ${nodes.filter((n) => n.address).length} addresses here are on public hack, sanctions or mixer lists.`);
  if (claims.length > 0) said.push(`${claims.length} public sources back the context.`);

  const entries: TimelineEntry[] = [
    ...transfers.slice(0, 6).map((edge) => ({
      time: edge.time ?? "",
      event: `${name(byId.get(edge.from))} starts sending ${amount(edge)} to ${name(byId.get(edge.to))}`,
      evidence: edge.evidence.slice(0, 3),
    })),
    ...claims
      .filter((edge) => edge.evidence[0]?.date)
      .slice(0, 4)
      .map((edge) => ({
        time: edge.evidence[0].date!,
        event: (byId.get(edge.to)?.kind === "wallet" ? byId.get(edge.from) : byId.get(edge.to))?.title ?? "Public source",
        evidence: edge.evidence.slice(0, 1),
      })),
  ];

  const patterns: CaseNotes["patterns"] = [];
  for (const node of nodes) {
    const paid = transfers.filter((edge) => edge.from === node.id);
    if (paid.length >= 4)
      patterns.push({
        name: `${name(node)} splits funds across ${paid.length} wallets`,
        nodes: [node.id, ...paid.map((edge) => edge.to)],
        evidence: paid.map((edge) => edge.evidence[0]).slice(0, 6),
      });
  }
  if (swap)
    patterns.push({ name: "Ethereum swapped into Bitcoin", nodes: [swap.from, swap.to], evidence: swap.evidence.slice(0, 5) });

  const questions: string[] = [];
  if (swap) questions.push("Where did the Bitcoin go after it arrived? Aquila does not trace Bitcoin yet.");
  const ends = nodes.filter((n) => n.address && n.meta?.network !== "bitcoin" && !transfers.some((e) => e.from === n.id)).length;
  if (ends > 0) questions.push(`${ends} wallets are the edge of this trace. Who did they pay next?`);
  const venue = nodes.find((node) => node.label?.category === "exchange");
  if (venue) questions.push(`Which account at ${venue.label!.name} received the funds? Only the exchange can say.`);
  if (claims.length === 0) questions.push(`No public source was found for ${short(seed?.address ?? seedAddress)}. Has anyone reported it?`);

  const notes: CaseNotes = {
    summary: said.join(" "),
    timeline: entries.sort((a, b) => a.time.localeCompare(b.time)).slice(0, 8),
    patterns: patterns.filter((p) => p.evidence.every((item): item is Evidence => Boolean(item))).slice(0, 4),
    openQuestions: questions,
  };
  return caseNotesSchema.safeParse(notes).success ? notes : null;
}
