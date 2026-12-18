import dagre from "@dagrejs/dagre";
import type { Chain, Flow, Wallet } from "@/investigate/types";

export const NODE_WIDTH = 184;
export const NODE_HEIGHT = 92;

const HOP_BAND = 36;
const LANE_PAD_Y = 16;
const STACK_GAP = 14;
const COL_GAP = 78;
const LEFT_GUTTER = 56;
const RIGHT_PAD = 32;
const BOTTOM_PAD = 16;

/** Wallets stacked in one column before a hop gets a second one. */
const MAX_STACK = 7;
const SUB_GAP = 28;

const LANE_ORDER: Chain[] = ["ethereum", "arbitrum", "base", "bitcoin"];

const LANE_LABEL: Record<Chain, string> = {
  ethereum: "ETH",
  arbitrum: "ARB",
  base: "BASE",
  bitcoin: "BTC",
};

export interface LaneBand {
  chain: Chain;
  label: string;
  top: number;
  height: number;
}

export interface HopColumn {
  hop: number;
  x: number;
}

export interface MoneyLayout {
  nodes: Array<{ id: string; x: number; y: number }>;
  lanes: LaneBand[];
  hops: HopColumn[];
  /** Horizontal hairlines, in flow coordinates. */
  rules: number[];
  width: number;
  height: number;
}

type DagrePoint = { x?: number; y?: number };

function hopOf(wallet: Wallet): number {
  const hop = Math.round(wallet.hops);
  return Number.isFinite(hop) ? hop : 0;
}

/**
 * Dagre rankdir LR orders the graph and spaces ranks. X is then snapped to the
 * wallet's hop column so "Hop 0 … Hop n" stays aligned, and Y is forced into
 * ETH / ARB / BASE lanes. Dagre's Y is only the stacking order inside a lane.
 */
function dagreOrder(wallets: Wallet[], flows: Flow[]): Map<string, DagrePoint> {
  const order = new Map<string, DagrePoint>();
  if (wallets.length === 0) return order;

  try {
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({
      rankdir: "LR",
      nodesep: 28,
      ranksep: 84,
      marginx: 0,
      marginy: 0,
      ranker: "network-simplex",
    });

    const ids = new Set(wallets.map((wallet) => wallet.id));
    const hops = new Map(wallets.map((wallet) => [wallet.id, hopOf(wallet)]));
    const ordered = [...wallets].sort(
      (a, b) => hopOf(a) - hopOf(b) || a.chain.localeCompare(b.chain) || a.id.localeCompare(b.id),
    );

    for (const wallet of ordered) {
      g.setNode(wallet.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
    }

    for (const flow of flows) {
      if (!ids.has(flow.from) || !ids.has(flow.to) || flow.from === flow.to) continue;
      const span = (hops.get(flow.to) ?? 0) - (hops.get(flow.from) ?? 0);
      g.setEdge(flow.from, flow.to, { minlen: Math.max(1, span) });
    }

    dagre.layout(g);

    for (const wallet of wallets) {
      const node = g.node(wallet.id) as DagrePoint | undefined;
      if (node && Number.isFinite(node.x) && Number.isFinite(node.y)) {
        order.set(wallet.id, { x: node.x, y: node.y });
      }
    }
  } catch {
    // Hop columns still place every wallet if dagre rejects the graph.
  }

  return order;
}

export function layoutMoney(wallets: Wallet[], flows: Flow[]): MoneyLayout {
  if (wallets.length === 0) {
    return { nodes: [], lanes: [], hops: [], rules: [], width: 0, height: 0 };
  }

  const order = dagreOrder(wallets, flows);
  const onTrail = new Set(flows.filter((flow) => flow.suspicious).flatMap((flow) => [flow.from, flow.to]));
  const hops = wallets.map(hopOf);
  const minHop = Math.min(...hops);
  const maxHop = Math.max(...hops);
  // A crowded hop is wrapped into side-by-side columns, so the board stays readable at any size.
  const columnsIn = (hop: number) =>
    Math.max(
      1,
      ...LANE_ORDER.map((chain) =>
        Math.ceil(wallets.filter((wallet) => wallet.chain === chain && hopOf(wallet) === hop).length / MAX_STACK),
      ),
    );
  const starts = new Map<number, number>();
  let right = LEFT_GUTTER;
  for (let hop = minHop; hop <= maxHop; hop += 1) {
    starts.set(hop, right);
    const count = columnsIn(hop);
    right += count * NODE_WIDTH + (count - 1) * SUB_GAP + COL_GAP;
  }
  const hopX = (hop: number) => starts.get(hop) ?? LEFT_GUTTER;

  const present = LANE_ORDER.filter((chain) => wallets.some((wallet) => wallet.chain === chain));
  const lanes: LaneBand[] = [];
  const placed = new Map<string, { x: number; y: number }>();
  let cursor = HOP_BAND;

  for (const chain of present) {
    const inLane = wallets.filter((wallet) => wallet.chain === chain);
    const byHop = new Map<number, Wallet[]>();
    for (const wallet of inLane) {
      const hop = hopOf(wallet);
      const group = byHop.get(hop);
      if (group) group.push(wallet);
      else byHop.set(hop, [wallet]);
    }

    let maxStack = 1;
    for (const group of byHop.values()) {
      group.sort((a, b) => {
        const trail = Number(onTrail.has(b.id)) - Number(onTrail.has(a.id));
        if (trail !== 0) return trail;
        const ay = order.get(a.id)?.y ?? 0;
        const by = order.get(b.id)?.y ?? 0;
        if (ay !== by) return ay - by;
        return a.id.localeCompare(b.id);
      });
      maxStack = Math.max(maxStack, Math.min(MAX_STACK, group.length));
    }

    const height = LANE_PAD_Y * 2 + maxStack * NODE_HEIGHT + (maxStack - 1) * STACK_GAP;
    for (const [hop, group] of byHop) {
      const rows = Math.min(MAX_STACK, Math.ceil(group.length / Math.ceil(group.length / MAX_STACK)));
      group.forEach((wallet, index) => {
        const column = Math.floor(index / rows);
        const inColumn = Math.min(rows, group.length - column * rows);
        const start = cursor + (height - (inColumn * NODE_HEIGHT + (inColumn - 1) * STACK_GAP)) / 2;
        placed.set(wallet.id, {
          x: hopX(hop) + column * (NODE_WIDTH + SUB_GAP),
          y: start + (index % rows) * (NODE_HEIGHT + STACK_GAP),
        });
      });
    }

    lanes.push({ chain, label: LANE_LABEL[chain], top: cursor, height });
    cursor += height;
  }

  const columns: HopColumn[] = [];
  for (let hop = minHop; hop <= maxHop; hop += 1) {
    columns.push({ hop, x: hopX(hop) });
  }

  const width = right - COL_GAP + RIGHT_PAD;
  const rules = [HOP_BAND, ...lanes.map((lane) => lane.top + lane.height)];

  return {
    nodes: wallets.map((wallet) => {
      const point = placed.get(wallet.id) ?? { x: hopX(hopOf(wallet)), y: HOP_BAND + LANE_PAD_Y };
      return { id: wallet.id, x: point.x, y: point.y };
    }),
    lanes,
    hops: columns,
    rules,
    width,
    height: cursor + BOTTOM_PAD,
  };
}

export function flowStrokeWidth(usd: number, maxUsd: number): number {
  const cap = Math.max(maxUsd, 1);
  const amount = Number.isFinite(usd) ? Math.max(0, usd) : 0;
  const t = Math.min(1, amount / cap);
  return Math.round((1 + t * 3) * 10) / 10;
}

/**
 * Edges on a route from the subject to `flowId`, walking backward.
 * The hovered edge stays included even when it does not reach the subject.
 */
export function traceBackToSubject(
  flowId: string,
  flows: Flow[],
  subjectId: string,
): { edgeIds: Set<string>; nodeIds: Set<string> } | null {
  const start = flows.find((flow) => flow.id === flowId);
  if (!start) return null;

  const outgoing = new Map<string, Flow[]>();
  const incoming = new Map<string, Flow[]>();
  for (const flow of flows) {
    const out = outgoing.get(flow.from);
    if (out) out.push(flow);
    else outgoing.set(flow.from, [flow]);
    const into = incoming.get(flow.to);
    if (into) into.push(flow);
    else incoming.set(flow.to, [flow]);
  }

  const fromSubject = new Set<string>([subjectId]);
  const forward = [subjectId];
  while (forward.length > 0) {
    const node = forward.shift();
    if (!node) break;
    for (const edge of outgoing.get(node) ?? []) {
      if (!fromSubject.has(edge.to)) {
        fromSubject.add(edge.to);
        forward.push(edge.to);
      }
    }
  }

  const edgeIds = new Set<string>([start.id]);
  const nodeIds = new Set<string>([start.from, start.to]);
  if (!fromSubject.has(start.from)) return { edgeIds, nodeIds };

  nodeIds.add(subjectId);
  const seen = new Set<string>([start.from]);
  const backward = [start.from];
  while (backward.length > 0) {
    const node = backward.shift();
    if (!node) break;
    for (const edge of incoming.get(node) ?? []) {
      if (!fromSubject.has(edge.from)) continue;
      edgeIds.add(edge.id);
      nodeIds.add(edge.from);
      if (!seen.has(edge.from)) {
        seen.add(edge.from);
        backward.push(edge.from);
      }
    }
  }

  return { edgeIds, nodeIds };
}
