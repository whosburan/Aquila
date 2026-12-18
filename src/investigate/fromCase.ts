import type { CaseView } from "@/board/caseState";
import type { CaseEdge, CaseNode } from "@/contracts/types";
import type { Chain, Flow, Investigation, NetworkHit, Post, Risk, Source, Wallet } from "./types";

const HIGH = new Set(["exploiter", "sanctioned", "mixer"]);
const EXIT = new Set(["bridge", "mixer", "exchange", "sanctioned"]);
const IC3 = "https://www.ic3.gov/PSA/2025/PSA250226";
const BYBIT = "https://hackscan.hackbounty.io/public/hack-address.json";
const OFAC = "https://github.com/0xB10C/ofac-sanctioned-digital-currency-addresses";

const LIST_NAME: Record<string, { name: string; note: string }> = {
  [IC3]: { name: "FBI notice", note: "Listed by the FBI in its notice on the 2025 Bybit hack." },
  [BYBIT]: { name: "Bybit hack list", note: "On the list of hack addresses Bybit published after the February 2025 theft." },
  [OFAC]: { name: "OFAC sanctions list", note: "On the US Treasury's sanctions list." },
};

export const chainOf = (node: CaseNode): Chain => (node.meta?.network === "bitcoin" ? "bitcoin" : (node.chain ?? "ethereum"));
const usdOf = (edge: CaseEdge) => edge.amount?.usd ?? 0;

export function formatAmount(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: value >= 100 ? 0 : value >= 1 ? 1 : 4 });
}

/** Steps from the traced wallet: negative where its money came from, positive where it went. */
function levels(seeds: string[], edges: CaseEdge[]): Map<string, number> {
  const level = new Map(seeds.map((id) => [id, 0]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const edge of edges) {
      const from = level.get(edge.from);
      const to = level.get(edge.to);
      if (from !== undefined && to === undefined && from >= 0) level.set(edge.to, from + 1);
      else if (to !== undefined && from === undefined && to <= 0) level.set(edge.from, to - 1);
      else if (from !== undefined && to === undefined) level.set(edge.to, from + 1);
      else if (to !== undefined && from === undefined) level.set(edge.from, to + 1);
      else continue;
      changed = true;
    }
  }
  return level;
}

/** The largest way out (a swap, bridge, exchange or mixer), traced back to where the money came from. */
function mainTrail(byId: Map<string, CaseNode>, edges: CaseEdge[], level: Map<string, number>): Set<string> {
  const exits = edges.filter(
    (edge) => edge.kind === "inference" || EXIT.has(byId.get(edge.to)?.label?.category ?? ""),
  );
  const trail = new Set<string>();
  const last = exits.sort((a, b) => usdOf(b) - usdOf(a) || (b.kind === "inference" ? 1 : 0) - (a.kind === "inference" ? 1 : 0))[0];
  let step: CaseEdge | undefined = last;
  while (step && !trail.has(step.id)) {
    trail.add(step.id);
    const at: string = step.from;
    step = edges
      .filter((edge) => edge.to === at && (level.get(edge.from) ?? 0) < (level.get(at) ?? 0))
      .sort((a, b) => usdOf(b) - usdOf(a))[0];
  }
  return trail;
}

function totals(edges: CaseEdge[]): string {
  const sums = new Map<string, number>();
  for (const { amount } of edges) if (amount) sums.set(amount.token, (sums.get(amount.token) ?? 0) + Number(amount.value));
  const parts = [...sums].sort((a, b) => b[1] - a[1]).map(([token, value]) => `${formatAmount(value)} ${token}`);
  return parts.length === 0 ? "None seen" : parts.slice(0, 2).join(" + ");
}

function riskOf(node: CaseNode, seed: boolean): Risk {
  if (node.label && HIGH.has(node.label.category)) return "high";
  if (seed) return "subject";
  if (node.label?.category === "bridge") return "medium";
  return node.label ? "low" : "unknown";
}

const shortLabel = (name: string) => name.replace(/ \((?:Bybit|FBI) list\)$/, "");

/** Turn a stored case into the shape the investigation views draw. Nothing is added that the case doesn't hold. */
export function caseToInvestigation(view: CaseView): Investigation {
  const nodes = view.nodes.filter((node) => !node.hidden);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const edges = view.edges.filter((edge) => edge.status !== "rejected" && byId.has(edge.from) && byId.has(edge.to));
  const moves = edges.filter((edge) => edge.kind !== "claim");
  const claims = edges.filter((edge) => edge.kind === "claim");
  const holders = nodes.filter((node) => node.address);
  const isSeed = (node: CaseNode) => node.address?.toLowerCase() === view.seed.address.toLowerCase();
  const seeds = holders.filter(isSeed).map((node) => node.id);
  const level = levels(seeds, moves);
  const trail = mainTrail(byId, moves, level);

  /** A claim joins a source card and a wallet, in either direction. */
  const ends = (edge: CaseEdge) => {
    const [a, b] = [byId.get(edge.from)!, byId.get(edge.to)!];
    return a.address ? { wallet: a, source: b } : { wallet: b, source: a };
  };
  const sourceOf = (edge: CaseEdge, node: CaseNode): Source => {
    const evidence = edge.evidence.find((item) => item.type === "url");
    const kind = node.kind === "post" ? "x" : evidence?.sourceType === "official" ? "registry" : "news";
    return { label: node.title, url: evidence?.ref ?? "", kind, date: evidence?.date };
  };

  const wallets: Wallet[] = holders.map((node) => {
    const incoming = moves.filter((edge) => edge.to === node.id);
    const outgoing = moves.filter((edge) => edge.from === node.id);
    const first = [...incoming, ...outgoing].map((edge) => edge.time ?? "").filter(Boolean).sort()[0] ?? "";
    const list = node.label && LIST_NAME[node.label.source];
    const about = claims.map(ends).map((end, index) => ({ ...end, edge: claims[index] })).filter((end) => end.wallet.id === node.id);
    return {
      id: node.id,
      address: node.address!,
      chain: chainOf(node),
      label: node.label ? shortLabel(node.label.name) : node.kind === "contract" && !/^0x/.test(node.title) ? node.title : isSeed(node) ? "Traced wallet" : "Unlabeled wallet",
      risk: riskOf(node, isSeed(node)),
      balance: "",
      received: totals(incoming),
      sent: totals(outgoing),
      hops: level.get(node.id) ?? 0,
      firstSeen: first,
      note: list?.note ?? (node.label ? `Named “${node.label.name}” by a public source.` : "No public list names this address."),
      tags: [...(isSeed(node) ? ["traced wallet"] : []), ...(node.label ? [node.label.category] : [])],
      sources: [
        ...(node.label ? [{ label: list?.name ?? `Label source for ${node.label.name}`, url: node.label.source, kind: "label-list" as const }] : []),
        ...about.map((end) => sourceOf(end.edge, end.source)),
      ],
    };
  });

  const flows: Flow[] = moves.map((edge) => ({
    id: edge.id,
    from: edge.from,
    to: edge.to,
    amount: edge.amount ? formatAmount(Number(edge.amount.value)) : "",
    token: edge.amount?.token ?? "",
    usd: usdOf(edge),
    time: edge.time ?? "",
    hash: edge.evidence.find((item) => item.type === "tx")?.ref ?? "",
    kind: edge.kind === "inference" ? "bridge" : "transfer",
    suspicious: trail.has(edge.id),
    confidence: edge.confidence,
    receipts: edge.evidence.filter((item) => item.type === "tx").map((item) => ({ hash: item.ref, date: item.date, quote: item.quote })),
    status: edge.status,
    ...(edge.kind === "inference" && edge.evidence.some((item) => item.type === "url")
      ? {
          proof: {
            url: edge.evidence.find((item) => item.type === "url")!.ref,
            text: String(byId.get(edge.to)?.meta?.payout ?? "Public record of this swap"),
          },
        }
      : {}),
  }));

  const posts: Post[] = [];
  const network: NetworkHit[] = [];
  for (const edge of claims) {
    const { wallet, source } = ends(edge);
    const evidence = edge.evidence.find((item) => item.type === "url");
    if (!evidence) continue;
    const outlet = String(source.meta?.outlet ?? source.meta?.handle ?? "");
    if (source.kind === "post") {
      posts.push({
        id: edge.id,
        platform: "x",
        handle: outlet || "X post",
        date: evidence.date ?? "",
        text: evidence.quote ?? source.title,
        url: evidence.ref,
        mentions: [wallet.address ?? wallet.id],
        stance: edge.status === "downgraded" ? "neutral" : "flagging",
        reach: 0,
        status: edge.status,
      });
      continue;
    }
    if (source.kind !== "article") continue;
    const type = evidence.sourceType;
    network.push({
      id: edge.id,
      entity: outlet || new URL(evidence.ref).hostname.replace(/^www\./, ""),
      entityKind: "domain",
      title: source.title,
      snippet: evidence.quote ? `“${evidence.quote}”` : source.title,
      source: { ...sourceOf(edge, source), label: "Open source" },
      relatesTo: [wallet.id],
      confidence: edge.status === "downgraded" ? 0.5 : 1,
      status: edge.status,
      group: type === "official" ? "registry" : type === "news" ? "news" : type === "researcher" ? "code" : type === "forum" ? "forums" : "domains",
    });
  }
  // The address lists are sources too. One entry each, pointing at every wallet they name.
  const lists = new Map<string, CaseNode[]>();
  for (const node of holders)
    if (node.label && LIST_NAME[node.label.source]) lists.set(node.label.source, [...(lists.get(node.label.source) ?? []), node]);
  for (const [url, named] of lists)
    network.push({
      id: `list:${url}`,
      entity: new URL(url).hostname.replace(/^www\./, ""),
      entityKind: "domain",
      title: `${LIST_NAME[url].name} names ${named.length} of these ${holders.length} addresses`,
      snippet: LIST_NAME[url].note,
      source: { label: "Open list", url, kind: "label-list" },
      relatesTo: named.slice(0, 8).map((node) => node.id),
      confidence: 1,
      group: "sanctions",
    });

  const subject = holders.find(isSeed);
  const into = moves.filter((edge) => seeds.includes(edge.to));
  const out = moves.filter((edge) => seeds.includes(edge.from));
  return {
    id: view.id,
    query: view.seed.address,
    queryKind: "wallet",
    subjectWalletId: subject?.id ?? "",
    subjectName: subject?.label?.name ?? view.seed.address,
    risk: subject ? riskOf(subject, true) : "subject",
    summary: view.notes?.summary ?? "",
    stats: {
      totalIn: totals(into),
      totalOut: totals(out),
      wallets: wallets.length,
      hops: Math.max(0, ...[...level.values()]),
      posts: posts.length,
      hits: network.length,
    },
    wallets,
    flows,
    posts,
    network,
  };
}
