import dagre from "@dagrejs/dagre";
import type { CaseEdge, CaseNode, NodeKind } from "@/contracts/types";

export const WALLET_WIDTH = 180;
export const SOURCE_WIDTH = 150;
export const LANE_LABEL_WIDTH = 88;

/** Vertical slot reserved for a card so lane rules stay clear of the next row. */
const CARD_SLOT = 96;
const GAP_X = 36;
const RULE_TO_CARD = 18;
const LANE_AFTER = 28;
const LABEL_HEIGHT = 16;

export type LaneId = "ETH" | "ARB" | "BASE" | "SOURCES";

const LANE_ORDER: LaneId[] = ["ETH", "ARB", "BASE", "SOURCES"];

const SOURCE_KINDS = new Set<NodeKind>(["entity", "article", "post", "note"]);

export function isSourceKind(kind: NodeKind): boolean {
  return SOURCE_KINDS.has(kind);
}

export function laneFor(node: CaseNode): LaneId {
  switch (node.chain) {
    case "ethereum":
      return "ETH";
    case "arbitrum":
      return "ARB";
    case "base":
      return "BASE";
    default:
      return "SOURCES";
  }
}

export function nodeWidth(node: CaseNode): number {
  return isSourceKind(node.kind) ? SOURCE_WIDTH : WALLET_WIDTH;
}

export interface PlacedNode {
  id: string;
  x: number;
  y: number;
  width: number;
}

export interface LaneMark {
  id: LaneId;
  /** Top of the label chip, centered on the rule. */
  y: number;
  ruleY: number;
  ruleWidth: number;
}

export interface BoardLayout {
  nodes: PlacedNode[];
  lanes: LaneMark[];
}

interface Draft {
  id: string;
  x: number;
  width: number;
  createdAt: string;
  lane: LaneId;
}

/**
 * Dagre rankdir LR supplies x. Y is then snapped onto ETH, ARB, BASE, and SOURCES.
 * Nodes in one lane that share a rank are pushed apart so cards never overlap.
 */
export function layoutBoard(nodes: CaseNode[], edges: CaseEdge[]): BoardLayout {
  if (nodes.length === 0) return { nodes: [], lanes: [] };

  const drafts = new Map<string, Draft>();
  for (const node of nodes) {
    drafts.set(node.id, {
      id: node.id,
      x: 0,
      width: nodeWidth(node),
      createdAt: node.createdAt,
      lane: laneFor(node),
    });
  }

  applyDagreX(nodes, edges, drafts);

  const byLane = new Map<LaneId, Draft[]>();
  for (const id of LANE_ORDER) byLane.set(id, []);
  for (const draft of drafts.values()) byLane.get(draft.lane)?.push(draft);
  for (const group of byLane.values()) packRow(group);

  let minX = Infinity;
  for (const draft of drafts.values()) minX = Math.min(minX, draft.x);
  if (Number.isFinite(minX) && minX !== 0) {
    for (const draft of drafts.values()) draft.x -= minX;
  }

  let maxRight = 0;
  for (const draft of drafts.values()) maxRight = Math.max(maxRight, draft.x + draft.width);
  const ruleWidth = Math.max(1, Math.round(maxRight + 28));

  const placed: PlacedNode[] = [];
  const lanes: LaneMark[] = [];
  let ruleY = 20;

  for (const id of LANE_ORDER) {
    const group = byLane.get(id) ?? [];
    if (group.length === 0) continue;
    const cardY = ruleY + RULE_TO_CARD;
    lanes.push({
      id,
      y: ruleY - LABEL_HEIGHT / 2,
      ruleY,
      ruleWidth,
    });
    for (const draft of group) {
      placed.push({
        id: draft.id,
        x: Math.round(draft.x),
        y: cardY,
        width: draft.width,
      });
    }
    ruleY = cardY + CARD_SLOT + LANE_AFTER;
  }

  return { nodes: placed, lanes };
}

function applyDagreX(nodes: CaseNode[], edges: CaseEdge[], drafts: Map<string, Draft>): void {
  const ids = new Set(drafts.keys());
  try {
    const g = new dagre.graphlib.Graph({ multigraph: true, directed: true });
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: "LR", ranksep: 64, nodesep: 24, marginx: 0, marginy: 0 });

    const ordered = [...nodes].sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    );
    for (const node of ordered) {
      g.setNode(node.id, { width: nodeWidth(node), height: CARD_SLOT });
    }
    for (const edge of edges) {
      if (edge.status === "rejected" || edge.from === edge.to) continue;
      if (!ids.has(edge.from) || !ids.has(edge.to)) continue;
      g.setEdge(edge.from, edge.to, { id: edge.id }, edge.id);
    }
    dagre.layout(g);

    let placed = 0;
    for (const node of nodes) {
      const draft = drafts.get(node.id);
      const x = (g.node(node.id) as { x?: number } | undefined)?.x;
      if (!draft || typeof x !== "number" || !Number.isFinite(x)) continue;
      draft.x = x - draft.width / 2;
      placed += 1;
    }
    if (placed === 0) throw new Error("dagre returned no coordinates");
  } catch {
    const perLane = new Map<LaneId, CaseNode[]>();
    for (const node of nodes) {
      const lane = laneFor(node);
      const list = perLane.get(lane) ?? [];
      list.push(node);
      perLane.set(lane, list);
    }
    for (const list of perLane.values()) {
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
      let x = 0;
      for (const node of list) {
        const draft = drafts.get(node.id);
        if (!draft) continue;
        draft.x = x;
        x += draft.width + GAP_X;
      }
    }
  }
}

function packRow(items: Draft[]): void {
  items.sort((a, b) => a.x - b.x || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  let next = 0;
  for (const item of items) {
    if (!Number.isFinite(item.x) || item.x < next) item.x = next;
    next = item.x + item.width + GAP_X;
  }
}
