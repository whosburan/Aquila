import type { CSSProperties } from "react";
import { MarkerType, type Edge, type Node } from "@xyflow/react";
import { fixedCard } from "@/investigate/stable";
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

export type MindIcon = "wallet" | "bridge" | "exchange" | "bitcoin" | "x" | "web" | "official" | "list";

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
  icon: MindIcon;
  /** A caveat the card must show, such as a source that could not be opened. */
  warning?: string;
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
  subject: { width: 208, height: 104 },
  branch: { width: 240, height: 36 },
  wallet: { width: 224, height: 72 },
  post: { width: 240, height: 72 },
  cluster: { width: 240, height: 72 },
};

const WALLET_CAP = 6;
const POST_CAP = 3;
const HIT_CAP = 4;
const SOURCE_CAP = 5;

const SILVER = "#8A8F96";
const RED = "#B3261E";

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
  registry: "Official",
  code: "Research",
  domains: "Web",
  forums: "Forums",
  sanctions: "Address lists",
};

const CHAIN_LABEL: Record<Wallet["chain"], string> = {
  ethereum: "ETH",
  arbitrum: "ARB",
  base: "BASE",
  bitcoin: "BTC",
};

const PLATFORM_LABEL: Record<Post["platform"], string> = {
  x: "X",
  telegram: "Telegram",
  reddit: "Reddit",
  forum: "Forum",
};

type Side = "left" | "right";

type Spot = { id: string; kind: MindKind; at: XY; data: MindData };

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
  const subject = inv.wallets.find((wallet) => wallet.id === inv.subjectWalletId)?.address;
  const ranked = inv.wallets
    // The traced address on another chain is the same wallet, already in the middle.
    .filter((wallet) => wallet.id !== inv.subjectWalletId && wallet.address !== subject)
    .map((wallet) => ({ wallet, usd: volume(inv.flows, wallet.id) }))
    .sort((a, b) => b.usd - a.usd || a.wallet.label.localeCompare(b.wallet.label));
  const chosen = ranked.slice(0, WALLET_CAP).map((item) => item.wallet);
  const shown = new Set(chosen.map((wallet) => wallet.id));

  for (const flow of inv.flows) {
    if (flow.kind !== "likely-same-owner" || chosen.length >= WALLET_CAP + 1) continue;
    for (const id of [flow.from, flow.to]) {
      if (id === inv.subjectWalletId || shown.has(id) || id.endsWith(`:${subject}`)) continue;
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

/** Address lists and official notices first, then news and research. Confirmed before unconfirmed. */
function networkLeaves(inv: Investigation): NetworkHit[] {
  return inv.network
    .slice()
    .sort((a, b) => b.confidence - a.confidence || GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || a.title.localeCompare(b.title))
    .slice(0, HIT_CAP);
}

function sideOf(from: XY, to: XY): Side {
  return to.x >= from.x ? "right" : "left";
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

function subjectTitle(inv: Investigation, wallet: Wallet | undefined): string {
  const name = inv.subjectName.trim();
  if (name && !name.startsWith("0x")) return name;
  if (wallet && wallet.label && !/^subject$/i.test(wallet.label)) return wallet.label;
  return name || "Subject";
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
  return { color: "#6B7078", dash, kind: flow.kind };
}

function relationLabel(flow: Flow): string {
  if (flow.suspicious && flow.kind === "likely-same-owner") return "Suspicious · same owner, likely";
  if (flow.suspicious && flow.kind === "bridge") return "Main trail · cross-chain swap";
  if (flow.suspicious) return "Main trail · transfer";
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

function makeNode(spot: Spot): MindNode {
  const center = spot.at;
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
    ...fixedCard(
      size.width,
      size.height,
      [
        { id: (side) => `s-${side}`, type: "source" },
        { id: (side) => `t-${side}`, type: "target" },
      ],
      ["left", "right"],
      1,
    ),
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

function walletIcon(wallet: Wallet): MindIcon {
  if (wallet.chain === "bitcoin") return "bitcoin";
  if (wallet.tags.includes("bridge")) return "bridge";
  if (wallet.tags.includes("exchange")) return "exchange";
  return "wallet";
}

const GAP = 12;
/** Space a column heading takes above its cards. */
const HEAD = 46;
const COLUMN = { left: -304, right: 316 } as const;

/** Centers for a column of equal cards, stacked around a middle line. */
function stack(count: number, height: number, middle: number): number[] {
  const step = height + GAP;
  return Array.from({ length: count }, (_, index) => middle + (index - (count - 1) / 2) * step);
}

/**
 * The traced wallet in the middle, money to the right, and what people say to the left: posts above,
 * web sources below. Fixed columns, so nothing overlaps and the map reads the same in every case.
 */
export function buildMap(inv: Investigation): { nodes: MindNode[]; edges: MindEdge[] } {
  const subject = inv.wallets.find((wallet) => wallet.id === inv.subjectWalletId);
  const leaves = moneyLeaves(inv);
  const posts = socialLeaves(inv);
  const hits = networkLeaves(inv);

  const spots: Spot[] = [
    {
      id: "subject",
      kind: "subject",
      at: { x: 0, y: 0 },
      data: {
        kind: "subject",
        depth: 0,
        eyebrow: "Traced wallet",
        title: subjectTitle(inv, subject),
        address: subject?.address ?? "",
        meta: "",
        risk: subject?.risk ?? inv.risk,
        tone: "subject",
        selKind: "subject",
        selId: inv.subjectWalletId,
        icon: "wallet",
      },
    },
  ];
  const edges: { id: string; from: string; to: string; paint: ReturnType<typeof paintFlow>; aria: string; flow?: Flow }[] = [];
  const hub = (id: "money" | "social" | "network", label: string, icon: MindIcon, shown: number, total: number, at: XY) => {
    spots.push({
      id: `branch:${id}`,
      kind: "branch",
      at,
      data: {
        kind: "branch",
        depth: 1,
        eyebrow: label,
        title: shown < total ? `${shown} of ${total}` : String(total),
        address: "",
        meta: "",
        risk: "",
        tone: "default",
        selKind: "",
        selId: id,
        icon,
      },
    });
  };

  const walletRows = stack(leaves.length, NODE_SIZE.wallet.height, HEAD / 2);
  if (leaves.length > 0)
    hub("money", "Top money flows", "wallet", leaves.length, inv.wallets.length - 1, {
      x: COLUMN.right,
      y: walletRows[0] - NODE_SIZE.wallet.height / 2 - HEAD / 2 - 2,
    });
  leaves.forEach(({ wallet, flow }, index) => {
    const id = `wallet:${wallet.id}`;
    spots.push({
      id,
      kind: "wallet",
      at: { x: COLUMN.right, y: walletRows[index] },
      data: {
        kind: "wallet",
        depth: 2,
        eyebrow: wallet.label,
        title: "",
        address: wallet.address,
        meta: walletMeta(wallet, flow),
        risk: wallet.risk,
        tone: wallet.risk === "high" ? "high" : "default",
        selKind: "wallet",
        selId: wallet.id,
        icon: walletIcon(wallet),
      },
    });
    edges.push({ id: `money:${wallet.id}`, from: "subject", to: id, paint: paintFlow(flow, "branch"), aria: edgeAria(`${wallet.label} flow`, flow), flow });
  });

  // One column on the left: posts, then web sources, each under its own heading.
  const tall = NODE_SIZE.post.height;
  const block = (count: number) => (count === 0 ? 0 : HEAD + count * (tall + GAP));
  const top = -(block(posts.length) + block(hits.length)) / 2;
  const postsMiddle = top + HEAD + (posts.length * (tall + GAP)) / 2;
  const hitsTop = top + block(posts.length);
  const hitsMiddle = hitsTop + HEAD + (hits.length * (tall + GAP)) / 2;

  if (posts.length > 0) hub("social", "Posts on X", "x", posts.length, inv.posts.length, { x: COLUMN.left, y: top + HEAD / 2 });
  stack(posts.length, tall, postsMiddle).forEach((y, index) => {
    const post = posts[index];
    spots.push({
      id: `post:${post.id}`,
      kind: "post",
      at: { x: COLUMN.left, y },
      data: {
        kind: "post",
        depth: 2,
        eyebrow: post.handle,
        title: post.text,
        address: "",
        meta: "",
        risk: "",
        tone: "default",
        selKind: "post",
        selId: post.id,
        icon: "x",
        ...(post.status === "downgraded" ? { warning: "Weak source" } : {}),
      },
    });
    edges.push({ id: `mention:${post.id}`, from: "subject", to: `post:${post.id}`, paint: paintFlow(undefined, "mention"), aria: `Post by ${post.handle}` });
  });

  if (hits.length > 0) hub("network", "Web sources", "web", hits.length, inv.network.length, { x: COLUMN.left, y: hitsTop + HEAD / 2 });
  stack(hits.length, tall, hitsMiddle).forEach((y, index) => {
    const hit = hits[index];
    spots.push({
      id: `hit:${hit.id}`,
      kind: "cluster",
      at: { x: COLUMN.left, y },
      data: {
        kind: "cluster",
        depth: 2,
        eyebrow: publicEntity(hit),
        title: hit.title,
        address: "",
        meta: "",
        risk: "",
        tone: hit.group === "sanctions" ? "sanctions" : "default",
        selKind: "hit",
        selId: hit.id,
        icon: hit.group === "sanctions" ? "list" : hit.group === "registry" ? "official" : "web",
        ...(hit.confidence < 1 ? { warning: "Unconfirmed" } : {}),
      },
    });
    edges.push({ id: `web:${hit.id}`, from: "subject", to: `hit:${hit.id}`, paint: paintFlow(undefined, "web"), aria: hit.title });
  });

  const centers = new Map(spots.map((spot) => [spot.id, spot.at]));
  return {
    nodes: spots.map(makeNode),
    edges: edges.map((edge) => makeEdge(edge.id, edge.from, edge.to, centers, edge.paint, edge.aria, edge.flow)),
  };
}

/** Where a wallet sits on the trail, counted from the traced one. */
function position(hops: number): string {
  if (hops === 0) return "Traced wallet";
  const steps = Math.abs(hops) === 1 ? "1 step" : `${Math.abs(hops)} steps`;
  return hops < 0 ? `${steps} before` : `${steps} after`;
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
    { label: "Position", value: position(wallet.hops) },
    { label: "First transfer", value: wallet.firstSeen.slice(0, 10) },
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
      eyebrow: "Traced wallet",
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
      "The wallets that moved the most. The main trail is drawn in red.",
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
      "Public posts about these wallets or the incident behind them.",
      countLine(posts.length, inv.posts.length, "posts"),
    ]
      .filter(Boolean)
      .join(" ");
    return {
      eyebrow: "Posts on X",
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
      eyebrow: "Web sources",
      title: inv.network.length === 1 ? "1 source" : `${inv.network.length} sources`,
      titleMono: false,
      risk: null,
      address: "",
      note: "Public web sources by type. A private person is shown as “named in source”.",
      facts: [],
      sources: httpsSources(inv.network.map((hit) => hit.source)),
      action: "Open in Web sources",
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
      eyebrow: "Post on X",
      title: post.handle,
      titleMono: false,
      risk: null,
      address: "",
      note: `“${post.text}”`,
      facts: [
        { label: "Date", value: post.date },
        { label: "Check", value: post.status === "downgraded" ? "Not an account we know" : "Opened, quote found" },
      ].filter((fact) => fact.value.trim().length > 0),
      sources: source ? [source] : [],
      action: "Open in Social",
      hash: "social",
    };
  }

  if (focusId.startsWith("hit:")) {
    const hit = inv.network.find((item) => item.id === focusId.slice("hit:".length));
    if (!hit) return null;
    return {
      eyebrow: GROUP_LABEL[hit.group],
      title: hit.title,
      titleMono: false,
      risk: null,
      address: "",
      note: hit.snippet === hit.title ? "" : hit.snippet,
      facts: [
        { label: "Publisher", value: publicEntity(hit) },
        { label: "Date", value: hit.source.date ?? "" },
        {
          label: "Check",
          value: hit.group === "sanctions" ? "Addresses are on the list" : hit.confidence >= 1 ? "Opened, quote found" : "Would not open, so it counts as weak",
        },
      ].filter((fact) => fact.value),
      sources: httpsSources([hit.source]),
      action: "Open in Web sources",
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
      risk: null,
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
