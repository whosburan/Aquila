import type { CSSProperties } from "react";
import { MarkerType, type Edge, type Node } from "@xyflow/react";
import type {
  Flow,
  Investigation,
  NetworkHit,
  Post,
  Risk,
  Source,
  Wallet,
} from "@/investigate/types";

export type MindKind = "subject" | "branch" | "wallet" | "post" | "cluster";

export type MindData = {
  kind: MindKind;
  depth: number;
  eyebrow: string;
  title: string;
  address: string;
  meta: string;
  risk: string;
  tone: "default" | "subject" | "high" | "sanctions";
  selKind: string;
  selId: string;
};

export type MindEdgeData = {
  flowId: string;
  kind: string;
};

export type MindNode = Node<MindData, MindKind>;
export type MindEdge = Edge<MindEdgeData>;

export type MapFact = {
  label: string;
  value: string;
  address?: boolean;
};

export type MapDetail = {
  eyebrow: string;
  title: string;
  titleMono: boolean;
  risk: Risk | null;
  address: string;
  note: string;
  facts: MapFact[];
  sources: Source[];
  action: string;
  hash: "money" | "social" | "network";
};

export const NODE_SIZE: Record<MindKind, { width: number; height: number }> = {
  subject: { width: 196, height: 96 },
  branch: { width: 142, height: 32 },
  wallet: { width: 158, height: 68 },
  post: { width: 164, height: 72 },
  cluster: { width: 142, height: 60 },
};

const WALLET_CAP = 5;
const POST_CAP = 4;
const SAME_OWNER_CAP = 6;
const SOURCE_CAP = 5;

const SILVER = "#8A8F96";
const RED = "#B3261E";

const RING = {
  root: { rx: 280, ry: 158 },
  leaf: { rx: 530, ry: 304 },
} as const;

const BRANCH_ANGLE = {
  money: 0,
  social: -2.15,
  network: 2.15,
} as const;

const BUCKETS = ["Flagged", "Bridges", "Exchanges", "Wallets"] as const;
type Bucket = (typeof BUCKETS)[number];

const GROUP_ORDER: NetworkHit["group"][] = [
  "sanctions",
  "news",
  "registry",
  "forums",
  "domains",
  "code",
];

const GROUP_LABEL: Record<NetworkHit["group"], string> = {
  news: "News",
  registry: "Registry",
  code: "Code",
  domains: "Domains",
  forums: "Forums",
  sanctions: "Sanctions",
};

const CHAIN_LABEL: Record<Wallet["chain"], string> = {
  ethereum: "ETH",
  arbitrum: "ARB",
  base: "BASE",
};

const PLATFORM_LABEL: Record<Post["platform"], string> = {
  x: "X",
  telegram: "Telegram",
  reddit: "Reddit",
  forum: "Forum",
};

const STANCE_LABEL: Record<Post["stance"], string> = {
  flagging: "Flagging",
  promoting: "Promoting",
  neutral: "Neutral",
};

type Side = "left" | "right" | "top" | "bottom";
type RingName = "center" | "root" | "leaf";

type Spot = {
  id: string;
  kind: MindKind;
  ring: RingName;
  angle: number;
  t: number;
  data: MindData;
};

type XY = { x: number; y: number };

function volume(flows: Flow[], id: string): number {
  let total = 0;
  for (const flow of flows) {
    if (flow.from === id || flow.to === id) {
      total += Number.isFinite(flow.usd) ? flow.usd : 0;
    }
  }
  return total;
}

function touching(flows: Flow[], id: string): Flow[] {
  return flows.filter((flow) => flow.from === id || flow.to === id);
}

function pickHeadline(flows: Flow[], walletId: string, subjectId: string): Flow | undefined {
  const related = touching(flows, walletId);
  const suspicious = related.filter((flow) => flow.suspicious);
  const pool = suspicious.length > 0 ? suspicious : related;
  const direct = pool.filter((flow) => flow.from === subjectId || flow.to === subjectId);
  const ranked = (direct.length > 0 ? direct : pool).slice().sort((a, b) => b.usd - a.usd);
  return ranked[0];
}

function bucketOf(wallet: Wallet, flows: Flow[]): Bucket {
  const related = touching(flows, wallet.id);
  if (wallet.risk === "high" || related.some((flow) => flow.suspicious)) return "Flagged";
  if (
    related.some((flow) => flow.kind === "bridge") ||
    /bridge/i.test(wallet.label) ||
    wallet.tags.some((tag) => /bridge/i.test(tag))
  ) {
    return "Bridges";
  }
  if (
    /exchange|deposit/i.test(wallet.label) ||
    wallet.tags.some((tag) => /exchange|deposit|cex/i.test(tag))
  ) {
    return "Exchanges";
  }
  return "Wallets";
}

function amountLabel(flow: Flow): string {
  const amount = flow.amount.trim();
  const token = flow.token.trim();
  if (!amount) return token;
  if (!token || amount.toUpperCase().includes(token.toUpperCase())) return amount;
  return `${amount} ${token}`;
}

function showAmount(flow: Flow): boolean {
  if (!flow.amount.trim() && !flow.token.trim()) return false;
  const numeric = Number(flow.amount.replace(/,/g, ""));
  return !(Number.isFinite(numeric) && numeric === 0 && flow.usd === 0);
}

function moneyLeaves(inv: Investigation): { wallet: Wallet; flow: Flow | undefined }[] {
  const ranked = inv.wallets
    .filter((wallet) => wallet.id !== inv.subjectWalletId)
    .map((wallet) => ({ wallet, usd: volume(inv.flows, wallet.id) }))
    .sort((a, b) => b.usd - a.usd || a.wallet.label.localeCompare(b.wallet.label));
  const chosen = ranked.slice(0, WALLET_CAP).map((item) => item.wallet);
  const shown = new Set(chosen.map((wallet) => wallet.id));

  for (const flow of inv.flows) {
    if (flow.kind !== "likely-same-owner" || chosen.length >= WALLET_CAP + 1) continue;
    for (const id of [flow.from, flow.to]) {
      if (id === inv.subjectWalletId || shown.has(id)) continue;
      const other = flow.from === id ? flow.to : flow.from;
      if (other !== inv.subjectWalletId && !shown.has(other)) continue;
      const wallet = inv.wallets.find((item) => item.id === id);
      if (!wallet) continue;
      chosen.push(wallet);
      shown.add(id);
    }
  }

  const groups = new Map<Bucket, Wallet[]>();
  for (const name of BUCKETS) groups.set(name, []);
  for (const wallet of chosen) groups.get(bucketOf(wallet, inv.flows))?.push(wallet);

  const ordered: Wallet[] = [];
  for (const name of BUCKETS) ordered.push(...(groups.get(name) ?? []));
  return ordered.map((wallet) => ({
    wallet,
    flow: pickHeadline(inv.flows, wallet.id, inv.subjectWalletId),
  }));
}

function socialLeaves(inv: Investigation): Post[] {
  return inv.posts
    .slice()
    .sort((a, b) => b.reach - a.reach || a.handle.localeCompare(b.handle))
    .slice(0, POST_CAP);
}

function networkLeaves(inv: Investigation): { group: NetworkHit["group"]; hits: NetworkHit[] }[] {
  const grouped = new Map<NetworkHit["group"], NetworkHit[]>();
  for (const hit of inv.network) {
    const list = grouped.get(hit.group) ?? [];
    list.push(hit);
    grouped.set(hit.group, list);
  }
  const leaves: { group: NetworkHit["group"]; hits: NetworkHit[] }[] = [];
  for (const group of GROUP_ORDER) {
    const hits = grouped.get(group);
    if (!hits || hits.length === 0) continue;
    hits.sort((a, b) => b.confidence - a.confidence || a.title.localeCompare(b.title));
    leaves.push({ group, hits });
  }
  return leaves;
}

function leafBoxesOverlap(
  a: number,
  b: number,
  size: { width: number; height: number },
  gap: number,
): boolean {
  const ax = RING.leaf.rx * Math.cos(a);
  const ay = RING.leaf.ry * Math.sin(a);
  const bx = RING.leaf.rx * Math.cos(b);
  const by = RING.leaf.ry * Math.sin(b);
  const hw = size.width / 2;
  const hh = size.height / 2;
  return !(
    ax + hw + gap <= bx - hw ||
    bx + hw + gap <= ax - hw ||
    ay + hh + gap <= by - hh ||
    by + hh + gap <= ay - hh
  );
}

function fanByChord(
  center: number,
  count: number,
  size: { width: number; height: number },
  gap: number,
  maxSpread: number,
): number[] {
  if (count <= 0) return [];
  if (count === 1) return [center];
  const spreadOf = (spread: number) => {
    const start = center - spread / 2;
    const step = spread / (count - 1);
    return Array.from({ length: count }, (_, index) => start + step * index);
  };
  let lo = 0;
  let hi = maxSpread;
  for (let pass = 0; pass < 24; pass += 1) {
    const mid = (lo + hi) / 2;
    const angles = spreadOf(mid);
    let tight = false;
    for (let index = 1; index < angles.length; index += 1) {
      if (leafBoxesOverlap(angles[index - 1], angles[index], size, gap)) {
        tight = true;
        break;
      }
    }
    if (tight) lo = mid;
    else hi = mid;
  }
  return spreadOf(hi);
}

function centerOf(spot: Spot): XY {
  if (spot.ring === "center") return { x: 0, y: 0 };
  const ring = spot.ring === "root" ? RING.root : RING.leaf;
  return {
    x: Math.cos(spot.angle) * ring.rx * spot.t,
    y: Math.sin(spot.angle) * ring.ry * spot.t,
  };
}

function overlaps(a: Spot, b: Spot, gap: number): boolean {
  const ca = centerOf(a);
  const cb = centerOf(b);
  const sa = NODE_SIZE[a.kind];
  const sb = NODE_SIZE[b.kind];
  const ax = ca.x - sa.width / 2;
  const ay = ca.y - sa.height / 2;
  const bx = cb.x - sb.width / 2;
  const by = cb.y - sb.height / 2;
  return !(
    ax + sa.width + gap <= bx ||
    bx + sb.width + gap <= ax ||
    ay + sa.height + gap <= by ||
    by + sb.height + gap <= ay
  );
}

function resolve(spots: Spot[]) {
  for (let pass = 0; pass < 5; pass += 1) {
    let moved = false;
    for (let i = 0; i < spots.length; i += 1) {
      for (let j = i + 1; j < spots.length; j += 1) {
        if (!overlaps(spots[i], spots[j], 8)) continue;
        const mover = [spots[i], spots[j]]
          .filter((spot) => spot.ring === "leaf" && spot.t < 1.16)
          .sort((a, b) => a.t - b.t)[0];
        if (!mover) continue;
        mover.t = Math.min(1.16, mover.t + 0.04);
        moved = true;
      }
    }
    if (!moved) break;
  }
}

function sideOf(from: XY, to: XY): Side {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "bottom" : "top";
}

function httpsSources(sources: Source[]): Source[] {
  const seen = new Set<string>();
  const kept: Source[] = [];
  for (const source of sources) {
    if (!source.url.startsWith("https://")) continue;
    const key = `${source.kind}|${source.url}|${source.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(source);
    if (kept.length >= SOURCE_CAP) break;
  }
  return kept;
}

function publicEntity(hit: NetworkHit): string {
  if (hit.entityKind === "person-named-in-source") return "named in source";
  return hit.entity;
}

function hitLine(hit: NetworkHit): string {
  if (hit.entityKind === "person-named-in-source") return "named in source";
  const snippet = hit.snippet.trim();
  return snippet ? `${hit.title} · ${snippet}` : hit.title;
}

function subjectTitle(inv: Investigation, wallet: Wallet | undefined): string {
  const name = inv.subjectName.trim();
  if (name && !name.startsWith("0x")) return name;
  if (wallet && wallet.label && !/^subject$/i.test(wallet.label)) return wallet.label;
  return name || "Subject";
}

function walletNodeId(id: string, subjectId: string, visible: Set<string>): string | null {
  if (id === subjectId) return "subject";
  if (visible.has(id)) return `wallet:${id}`;
  return null;
}

function paintFlow(flow: Flow | undefined, fallback: "branch" | "mention" | "web"): {
  color: string;
  dash?: string;
  kind: string;
} {
  if (!flow) {
    if (fallback === "mention") return { color: SILVER, dash: "1.5 3", kind: "mention" };
    if (fallback === "web") return { color: SILVER, dash: "6 3.5", kind: "web" };
    return { color: SILVER, kind: "branch" };
  }
  const dash = flow.kind === "likely-same-owner" ? "4 4" : undefined;
  if (flow.suspicious) return { color: RED, dash, kind: flow.kind };
  return { color: SILVER, dash, kind: flow.kind };
}

function relationLabel(flow: Flow): string {
  if (flow.suspicious && flow.kind === "likely-same-owner") return "Suspicious · same owner, likely";
  if (flow.suspicious && flow.kind === "bridge") return "Suspicious bridge";
  if (flow.suspicious) return "Suspicious transfer";
  if (flow.kind === "likely-same-owner") return "Same owner, likely";
  if (flow.kind === "bridge") return "Bridge";
  return "Transfer";
}

function edgeAria(label: string, flow: Flow | undefined): string {
  if (!flow) return label;
  return `${relationLabel(flow)}, ${amountLabel(flow)}`;
}

const LABEL_STYLE: CSSProperties = {
  fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
  fontSize: 11,
  fontWeight: 500,
  fill: "#0A0A0A",
  fontVariantNumeric: "tabular-nums",
};

function makeEdge(
  id: string,
  source: string,
  target: string,
  centers: Map<string, XY>,
  paint: { color: string; dash?: string; kind: string },
  ariaLabel: string,
  flow?: Flow,
): MindEdge {
  const from = centers.get(source);
  const to = centers.get(target);
  const edge: MindEdge = {
    id,
    source,
    target,
    sourceHandle: from && to ? `s-${sideOf(from, to)}` : undefined,
    targetHandle: from && to ? `t-${sideOf(to, from)}` : undefined,
    type: "default",
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: paint.color,
      width: 14,
      height: 14,
    },
    style: {
      stroke: paint.color,
      strokeWidth: 1.5,
      strokeDasharray: paint.dash,
    },
    data: { flowId: flow?.id ?? "", kind: paint.kind },
    ariaLabel,
    deletable: false,
    selectable: false,
    focusable: false,
    zIndex: 0,
  };
  if (flow && showAmount(flow)) {
    edge.label = amountLabel(flow);
    edge.labelShowBg = true;
    edge.labelStyle = LABEL_STYLE;
    edge.labelBgStyle = { fill: "#FFFFFF", stroke: "#EAEAEA", strokeWidth: 1 };
    edge.labelBgPadding = [5, 3];
    edge.labelBgBorderRadius = 4;
  }
  return edge;
}

function makeNode(spot: Spot, center: XY): MindNode {
  const size = NODE_SIZE[spot.kind];
  return {
    id: spot.id,
    type: spot.kind,
    position: center,
    origin: [0.5, 0.5],
    width: size.width,
    height: size.height,
    initialWidth: size.width,
    initialHeight: size.height,
    data: spot.data,
    draggable: false,
    selectable: false,
    connectable: false,
    deletable: false,
    focusable: false,
    zIndex: spot.kind === "subject" ? 4 : spot.kind === "branch" ? 3 : 2,
  };
}

function walletMeta(wallet: Wallet, flow: Flow | undefined): string {
  const chain = CHAIN_LABEL[wallet.chain];
  if (flow) return `${chain} · ${amountLabel(flow)}`;
  if (wallet.balance.trim()) return `${chain} · ${wallet.balance.trim()}`;
  return chain;
}

export function buildMap(inv: Investigation): { nodes: MindNode[]; edges: MindEdge[] } {
  const subject = inv.wallets.find((wallet) => wallet.id === inv.subjectWalletId);
  const leaves = moneyLeaves(inv);
  const posts = socialLeaves(inv);
  const clusters = networkLeaves(inv);
  const subjectRisk = subject?.risk ?? inv.risk;
  const topWallet = leaves[0]?.wallet;
  const topPost = posts[0];
  const topHit = clusters[0]?.hits[0];

  const spots: Spot[] = [
    {
      id: "subject",
      kind: "subject",
      ring: "center",
      angle: 0,
      t: 0,
      data: {
        kind: "subject",
        depth: 0,
        eyebrow: "Subject",
        title: subjectTitle(inv, subject),
        address: subject?.address ?? "",
        meta: subject
          ? [CHAIN_LABEL[subject.chain], subject.balance.trim()].filter(Boolean).join(" · ")
          : "",
        risk: subjectRisk,
        tone: "subject",
        selKind: "subject",
        selId: inv.subjectWalletId,
      },
    },
    {
      id: "branch:money",
      kind: "branch",
      ring: "root",
      angle: BRANCH_ANGLE.money,
      t: 1,
      data: {
        kind: "branch",
        depth: 1,
        eyebrow: "Money",
        title: String(leaves.length),
        address: "",
        meta: "",
        risk: "",
        tone: "default",
        selKind: topWallet ? "wallet" : "subject",
        selId: topWallet?.id ?? inv.subjectWalletId,
      },
    },
    {
      id: "branch:social",
      kind: "branch",
      ring: "root",
      angle: BRANCH_ANGLE.social,
      t: 1,
      data: {
        kind: "branch",
        depth: 1,
        eyebrow: "Social",
        title: String(posts.length),
        address: "",
        meta: "",
        risk: "",
        tone: "default",
        selKind: topPost ? "post" : "",
        selId: topPost?.id ?? "",
      },
    },
    {
      id: "branch:network",
      kind: "branch",
      ring: "root",
      angle: BRANCH_ANGLE.network,
      t: 1,
      data: {
        kind: "branch",
        depth: 1,
        eyebrow: "Network",
        title: String(inv.network.length),
        address: "",
        meta: "",
        risk: "",
        tone: "default",
        selKind: topHit ? "hit" : "",
        selId: topHit?.id ?? "",
      },
    },
  ];

  const moneyAngles = fanByChord(BRANCH_ANGLE.money, leaves.length, NODE_SIZE.wallet, 14, 1.85);
  leaves.forEach((leaf, index) => {
    spots.push({
      id: `wallet:${leaf.wallet.id}`,
      kind: "wallet",
      ring: "leaf",
      angle: moneyAngles[index] ?? BRANCH_ANGLE.money,
      t: 1,
      data: {
        kind: "wallet",
        depth: 2,
        eyebrow:
          leaf.wallet.risk === "high" ? `${leaf.wallet.label} · high risk` : leaf.wallet.label,
        title: "",
        address: leaf.wallet.address,
        meta: walletMeta(leaf.wallet, leaf.flow),
        risk: leaf.wallet.risk,
        tone: leaf.wallet.risk === "high" ? "high" : "default",
        selKind: "wallet",
        selId: leaf.wallet.id,
      },
    });
  });

  const postAngles = fanByChord(BRANCH_ANGLE.social, posts.length, NODE_SIZE.post, 14, 1.2);
  posts.forEach((post, index) => {
    spots.push({
      id: `post:${post.id}`,
      kind: "post",
      ring: "leaf",
      angle: postAngles[index] ?? BRANCH_ANGLE.social,
      t: 1,
      data: {
        kind: "post",
        depth: 2,
        eyebrow: PLATFORM_LABEL[post.platform],
        title: post.handle,
        address: "",
        meta: post.text,
        risk: "",
        tone: "default",
        selKind: "post",
        selId: post.id,
      },
    });
  });

  const clusterAngles = fanByChord(BRANCH_ANGLE.network, clusters.length, NODE_SIZE.cluster, 12, 1.72);
  clusters.forEach((cluster, index) => {
    const lead = cluster.hits[0];
    spots.push({
      id: `cluster:${cluster.group}`,
      kind: "cluster",
      ring: "leaf",
      angle: clusterAngles[index] ?? BRANCH_ANGLE.network,
      t: 1,
      data: {
        kind: "cluster",
        depth: 2,
        eyebrow: GROUP_LABEL[cluster.group],
        title: cluster.hits.length === 1 ? "1 hit" : `${cluster.hits.length} hits`,
        address: "",
        meta: publicEntity(lead),
        risk: cluster.group === "sanctions" ? "high" : "",
        tone: cluster.group === "sanctions" ? "sanctions" : "default",
        selKind: "hit",
        selId: lead.id,
      },
    });
  });

  resolve(spots);

  const centers = new Map<string, XY>();
  const nodes = spots.map((spot) => {
    const center = centerOf(spot);
    centers.set(spot.id, center);
    return makeNode(spot, center);
  });

  const edges: MindEdge[] = [
    makeEdge(
      "stem:money",
      "subject",
      "branch:money",
      centers,
      paintFlow(undefined, "branch"),
      "Money branch",
    ),
    makeEdge(
      "stem:social",
      "subject",
      "branch:social",
      centers,
      paintFlow(undefined, "mention"),
      "Social branch",
    ),
    makeEdge(
      "stem:network",
      "subject",
      "branch:network",
      centers,
      paintFlow(undefined, "web"),
      "Network branch",
    ),
  ];

  const usedFlows = new Set<string>();
  for (const leaf of leaves) {
    const paint = paintFlow(leaf.flow, "branch");
    if (leaf.flow) usedFlows.add(leaf.flow.id);
    edges.push(
      makeEdge(
        `money:${leaf.wallet.id}`,
        "branch:money",
        `wallet:${leaf.wallet.id}`,
        centers,
        paint,
        edgeAria(`${leaf.wallet.label} flow`, leaf.flow),
        leaf.flow,
      ),
    );
  }

  for (const post of posts) {
    edges.push(
      makeEdge(
        `mention:${post.id}`,
        "branch:social",
        `post:${post.id}`,
        centers,
        paintFlow(undefined, "mention"),
        `Mention ${post.handle}`,
      ),
    );
  }

  for (const cluster of clusters) {
    edges.push(
      makeEdge(
        `web:${cluster.group}`,
        "branch:network",
        `cluster:${cluster.group}`,
        centers,
        paintFlow(undefined, "web"),
        `${GROUP_LABEL[cluster.group]}, ${cluster.hits.length} hits`,
      ),
    );
  }

  const visible = new Set(leaves.map((leaf) => leaf.wallet.id));
  let sameOwnerCount = 0;
  for (const flow of inv.flows) {
    if (flow.kind !== "likely-same-owner" || usedFlows.has(flow.id)) continue;
    if (sameOwnerCount >= SAME_OWNER_CAP) break;
    const source = walletNodeId(flow.from, inv.subjectWalletId, visible);
    const target = walletNodeId(flow.to, inv.subjectWalletId, visible);
    if (!source || !target || source === target) continue;
    usedFlows.add(flow.id);
    sameOwnerCount += 1;
    edges.push(
      makeEdge(
        `same:${flow.id}`,
        source,
        target,
        centers,
        paintFlow(flow, "branch"),
        edgeAria("Same owner, likely", flow),
        flow,
      ),
    );
  }

  return { nodes, edges };
}

function walletById(inv: Investigation, id: string): Wallet | undefined {
  return inv.wallets.find((wallet) => wallet.id === id);
}

function addressOf(inv: Investigation, id: string): string {
  const wallet = walletById(inv, id);
  if (wallet?.address) return wallet.address;
  return id.startsWith("0x") ? id : "";
}

function shortHash(hash: string): string {
  if (hash.startsWith("https://") || hash.length <= 14) return hash;
  return `${hash.slice(0, 6)}…${hash.slice(-4)}`;
}

function postSource(post: Post): Source | null {
  if (!post.url.startsWith("https://")) return null;
  const kind = post.platform === "x" ? "x" : "forum";
  return {
    label: PLATFORM_LABEL[post.platform],
    url: post.url,
    kind,
    date: post.date,
  };
}

function flowSource(flow: Flow): Source | null {
  if (!flow.hash.startsWith("https://")) return null;
  return { label: "Transaction", url: flow.hash, kind: "tx", date: flow.time };
}

function walletFacts(wallet: Wallet): MapFact[] {
  return [
    { label: "Received", value: wallet.received },
    { label: "Sent", value: wallet.sent },
    { label: "Hops", value: String(wallet.hops) },
    { label: "First seen", value: wallet.firstSeen },
  ].filter((fact) => fact.value.trim().length > 0);
}

function countLine(shown: number, total: number, noun: string): string {
  if (total > shown) return `Showing ${shown} of ${total} ${noun}.`;
  if (shown === 0) return `No ${noun} on this map.`;
  return "";
}

export function describeFocus(inv: Investigation, focusId: string | null): MapDetail | null {
  if (!focusId) return null;
  const subject = walletById(inv, inv.subjectWalletId);
  const walletTotal = inv.wallets.filter((wallet) => wallet.id !== inv.subjectWalletId).length;
  const leaves = moneyLeaves(inv);
  const posts = socialLeaves(inv);

  if (focusId === "subject") {
    const note = subject?.note.trim() || inv.summary.trim();
    return {
      eyebrow: "Subject",
      title: subjectTitle(inv, subject),
      titleMono: false,
      risk: subject?.risk ?? inv.risk,
      address: subject?.address ?? "",
      note,
      facts: subject ? walletFacts(subject) : [],
      sources: httpsSources(subject?.sources ?? []),
      action: "Open in Money flow",
      hash: "money",
    };
  }

  if (focusId === "branch:money") {
    const note = [
      "Top wallets by USD volume. Suspicious transfers are drawn in red.",
      countLine(leaves.length, walletTotal, "wallets"),
    ]
      .filter(Boolean)
      .join(" ");
    return {
      eyebrow: "Money",
      title: leaves.length === 1 ? "1 wallet" : `${leaves.length} wallets`,
      titleMono: false,
      risk: null,
      address: "",
      note,
      facts: [],
      sources: httpsSources(leaves.flatMap((leaf) => leaf.wallet.sources)),
      action: "Open in Money flow",
      hash: "money",
    };
  }

  if (focusId === "branch:social") {
    const note = [
      "Public posts that mention this query, largest reach first.",
      countLine(posts.length, inv.posts.length, "posts"),
    ]
      .filter(Boolean)
      .join(" ");
    return {
      eyebrow: "Social",
      title: posts.length === 1 ? "1 post" : `${posts.length} posts`,
      titleMono: false,
      risk: null,
      address: "",
      note,
      facts: [],
      sources: httpsSources(posts.flatMap((post) => (postSource(post) ? [postSource(post)!] : []))),
      action: "Open in Social",
      hash: "social",
    };
  }

  if (focusId === "branch:network") {
    return {
      eyebrow: "Network",
      title: inv.network.length === 1 ? "1 hit" : `${inv.network.length} hits`,
      titleMono: false,
      risk: null,
      address: "",
      note: "Public web hits grouped by source type. A private person is shown as “named in source”.",
      facts: [],
      sources: httpsSources(inv.network.map((hit) => hit.source)),
      action: "Open in Network",
      hash: "network",
    };
  }

  if (focusId.startsWith("wallet:")) {
    const wallet = walletById(inv, focusId.slice("wallet:".length));
    if (!wallet) return null;
    return {
      eyebrow: wallet.risk === "high" ? "Wallet · high risk" : "Wallet",
      title: wallet.label,
      titleMono: false,
      risk: wallet.risk,
      address: wallet.address,
      note: wallet.note,
      facts: walletFacts(wallet),
      sources: httpsSources(wallet.sources),
      action: "Open in Money flow",
      hash: "money",
    };
  }

  if (focusId.startsWith("post:")) {
    const post = inv.posts.find((item) => item.id === focusId.slice("post:".length));
    if (!post) return null;
    const source = postSource(post);
    return {
      eyebrow: PLATFORM_LABEL[post.platform],
      title: post.handle,
      titleMono: false,
      risk: null,
      address: "",
      note: post.text,
      facts: [
        { label: "Date", value: post.date },
        { label: "Stance", value: STANCE_LABEL[post.stance] },
        { label: "Reach", value: post.reach.toLocaleString("en-US") },
      ].filter((fact) => fact.value.trim().length > 0),
      sources: source ? [source] : [],
      action: "Open in Social",
      hash: "social",
    };
  }

  if (focusId.startsWith("cluster:")) {
    const group = focusId.slice("cluster:".length) as NetworkHit["group"];
    const hits = inv.network
      .filter((hit) => hit.group === group)
      .slice()
      .sort((a, b) => b.confidence - a.confidence);
    if (hits.length === 0 || !GROUP_LABEL[group]) return null;
    return {
      eyebrow: GROUP_LABEL[group],
      title: hits.length === 1 ? "1 hit" : `${hits.length} hits`,
      titleMono: false,
      risk: group === "sanctions" ? "high" : null,
      address: "",
      note: hits.slice(0, 4).map(hitLine).join("\n"),
      facts: [],
      sources: httpsSources(hits.map((hit) => hit.source)),
      action: "Open in Network",
      hash: "network",
    };
  }

  if (focusId.startsWith("flow:")) {
    const flow = inv.flows.find((item) => item.id === focusId.slice("flow:".length));
    if (!flow) return null;
    const from = addressOf(inv, flow.from);
    const to = addressOf(inv, flow.to);
    const source = flowSource(flow);
    const label = amountLabel(flow);
    const withAmount = showAmount(flow);
    const facts: MapFact[] = [
      { label: "From", value: from || flow.from, address: Boolean(from) },
      { label: "To", value: to || flow.to, address: Boolean(to) },
      { label: "When", value: flow.time },
    ];
    if (!flow.hash.startsWith("https://") && flow.hash.trim()) {
      facts.push({ label: "Tx", value: shortHash(flow.hash) });
    }
    return {
      eyebrow: relationLabel(flow),
      title: withAmount ? label : "",
      titleMono: withAmount,
      risk: flow.suspicious ? "high" : null,
      address: "",
      note: "",
      facts: facts.filter((fact) => fact.value.trim().length > 0),
      sources: source ? [source] : [],
      action: "Open in Money flow",
      hash: "money",
    };
  }

  return null;
}
