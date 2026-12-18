import type { SseEventName } from "@/contracts/events";
import type { AgentEvent, CaseEdge, CaseNode, CaseNotes, EdgeStatus } from "@/contracts/types";

export interface BoardState {
  caseId: string;
  nodes: CaseNode[];
  edges: CaseEdge[];
  notes?: CaseNotes;
  log: AgentEvent[];
  done: boolean;
  error?: string;
  stats?: { nodes: number; edges: number; apiCalls: number };
}

export type BoardAction =
  | { type: "reset"; caseId: string }
  | { type: "sse"; name: SseEventName; data: unknown }
  | { type: "edge-status"; id: string; status: EdgeStatus }
  | { type: "node-flag"; id: string; flag: "hidden" | "pinned"; value: boolean };

export function emptyBoard(caseId = "mock"): BoardState {
  return { caseId, nodes: [], edges: [], log: [], done: false };
}

function asRecord(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== "object") return null;
  return data as Record<string, unknown>;
}

function isNode(value: unknown): value is CaseNode {
  if (!value || typeof value !== "object") return false;
  const node = value as CaseNode;
  return Boolean(node.id && node.title && node.kind && node.addedBy);
}

function isEdge(value: unknown): value is CaseEdge {
  if (!value || typeof value !== "object") return false;
  const edge = value as CaseEdge;
  return Boolean(edge.id && edge.from && edge.to && edge.kind && edge.status && edge.addedBy);
}

function upsertNode(nodes: CaseNode[], node: CaseNode): CaseNode[] {
  const index = nodes.findIndex((item) => item.id === node.id);
  if (index === -1) return [...nodes, node];
  const next = nodes.slice();
  next[index] = node;
  return next;
}

function upsertEdge(edges: CaseEdge[], edge: CaseEdge): CaseEdge[] {
  const index = edges.findIndex((item) => item.id === edge.id);
  if (index === -1) return [...edges, edge];
  const next = edges.slice();
  next[index] = edge;
  return next;
}

export function applySse(state: BoardState, name: SseEventName, data: unknown): BoardState {
  const record = asRecord(data);
  if (name === "node.added") {
    if (!record || !isNode(record.node)) return state;
    return { ...state, nodes: upsertNode(state.nodes, record.node) };
  }
  if (name === "edge.added" || name === "edge.updated") {
    if (!record || !isEdge(record.edge)) return state;
    return { ...state, edges: upsertEdge(state.edges, record.edge) };
  }
  if (name === "notes.ready") {
    if (!record || !record.notes || typeof record.notes !== "object") return state;
    return { ...state, notes: record.notes as CaseNotes };
  }
  if (name === "agent.event") {
    if (!record || !record.event || typeof record.event !== "object") return state;
    const event = record.event as AgentEvent;
    if (!event.agent || !event.action) return state;
    const seen = state.log.some((item) => item.at === event.at && item.agent === event.agent && item.action === event.action);
    if (seen) return state;
    return { ...state, log: [...state.log, event] };
  }
  if (name === "case.done") {
    const stats = record?.stats as BoardState["stats"];
    const caseId = typeof record?.caseId === "string" ? record.caseId : state.caseId;
    return { ...state, done: true, caseId, stats, error: undefined };
  }
  if (name === "case.error") {
    const message = typeof record?.message === "string" ? record.message : "The case stream failed.";
    return { ...state, error: message };
  }
  return state;
}

export function reduceBoard(state: BoardState, action: BoardAction): BoardState {
  if (action.type === "reset") return emptyBoard(action.caseId);
  if (action.type === "sse") return applySse(state, action.name, action.data);
  if (action.type === "edge-status") {
    return {
      ...state,
      edges: state.edges.map((edge) => (edge.id === action.id ? { ...edge, status: action.status } : edge)),
    };
  }
  return {
    ...state,
    nodes: state.nodes.map((node) => (node.id === action.id ? { ...node, [action.flag]: action.value } : node)),
  };
}
