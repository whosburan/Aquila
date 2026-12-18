import dagre from "@dagrejs/dagre";
import type { CaseEdge, CaseNode, Chain } from "@/contracts/types";

export const NODE_WIDTH = 220;
export const NODE_HEIGHT = 104;

export interface Lane {
  id: Chain | "sources";
  label: string;
  top: number;
  height: number;
  nodeY: number;
}

export const LANES: Lane[] = [
  { id: "sources", label: "", top: 0, height: 188, nodeY: 44 },
  { id: "ethereum", label: "ETH", top: 208, height: 210, nodeY: 256 },
  { id: "arbitrum", label: "ARB", top: 438, height: 210, nodeY: 486 },
  { id: "base", label: "BASE", top: 668, height: 210, nodeY: 716 },
];

const LANE_BY_ID = new Map(LANES.map((lane) => [lane.id, lane]));

export function laneFor(node: CaseNode): Lane {
  if (node.chain && LANE_BY_ID.has(node.chain)) return LANE_BY_ID.get(node.chain)!;
  return LANE_BY_ID.get("sources")!;
}

export function placeNodes(nodes: CaseNode[], edges: CaseEdge[]): Map<string, { x: number; y: number }> {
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

  dagre.layout(graph);

  const grouped = new Map<string, { id: string; x: number }[]>();
  for (const node of nodes) {
    const lane = laneFor(node);
    const laid = graph.node(node.id);
    const x = laid ? laid.x - NODE_WIDTH / 2 : 0;
    const list = grouped.get(lane.id) ?? [];
    list.push({ id: node.id, x });
    grouped.set(lane.id, list);
  }

  const positions = new Map<string, { x: number; y: number }>();
  for (const lane of LANES) {
    const list = (grouped.get(lane.id) ?? []).sort((a, b) => a.x - b.x || a.id.localeCompare(b.id));
    let cursor = 48;
    for (const item of list) {
      const x = Math.max(item.x, cursor);
      positions.set(item.id, { x, y: lane.nodeY });
      cursor = x + NODE_WIDTH + 36;
    }
  }
  return positions;
}
