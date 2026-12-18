import dagre from "@dagrejs/dagre";
import type { CaseEdge, CaseNode, Chain } from "@/contracts/types";

export const NODE_WIDTH = 220;
export const NODE_HEIGHT = 104;

const WRAP = 8;
const ROW_GAP = 18;
const COL_GAP = 36;
const PAD_X = 48;
const PAD_TOP = 36;
const PAD_BOTTOM = 16;
const LANE_GAP = 16;
const EMPTY_HEIGHT = 44;

export interface Lane {
  id: Chain | "sources";
  label: string;
  top: number;
  height: number;
}

const ORDER: Lane["id"][] = ["sources", "ethereum", "arbitrum", "base"];

const LABEL: Record<Lane["id"], string> = {
  sources: "",
  ethereum: "ETH",
  arbitrum: "ARB",
  base: "BASE",
};

export function laneFor(node: CaseNode): Lane["id"] {
  if (node.chain === "ethereum" || node.chain === "arbitrum" || node.chain === "base") return node.chain;
  return "sources";
}

export interface Placement {
  positions: Map<string, { x: number; y: number }>;
  lanes: Lane[];
}

export function placeNodes(nodes: CaseNode[], edges: CaseEdge[]): Placement {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: "LR", ranksep: 128, nodesep: 28, marginx: 24, marginy: 8 });

  for (const node of nodes) {
    graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }

  const ids = new Set(nodes.map((node) => node.id));
  for (const edge of edges) {
    if (edge.status === "rejected") continue;
    if (ids.has(edge.from) && ids.has(edge.to)) graph.setEdge(edge.from, edge.to);
  }

  if (nodes.length > 0) dagre.layout(graph);

  const grouped = new Map<Lane["id"], { id: string; x: number }[]>();
  for (const node of nodes) {
    const lane = laneFor(node);
    const laid = graph.node(node.id);
    const list = grouped.get(lane) ?? [];
    list.push({ id: node.id, x: laid ? laid.x : 0 });
    grouped.set(lane, list);
  }

  const positions = new Map<string, { x: number; y: number }>();
  const lanes: Lane[] = [];
  let cursor = 0;

  for (const id of ORDER) {
    const list = (grouped.get(id) ?? []).sort((a, b) => a.x - b.x || a.id.localeCompare(b.id));
    const rows = list.length === 0 ? 0 : Math.min(WRAP, list.length);
    const height =
      list.length === 0 ? EMPTY_HEIGHT : PAD_TOP + rows * NODE_HEIGHT + (rows - 1) * ROW_GAP + PAD_BOTTOM;
    lanes.push({ id, label: LABEL[id], top: cursor, height });
    list.forEach((item, index) => {
      const column = Math.floor(index / WRAP);
      const row = index % WRAP;
      positions.set(item.id, {
        x: PAD_X + column * (NODE_WIDTH + COL_GAP),
        y: cursor + PAD_TOP + row * (NODE_HEIGHT + ROW_GAP),
      });
    });
    cursor += height + LANE_GAP;
  }

  return { positions, lanes };
}
