import type { AgentEvent, CaseEdge, CaseNode, CaseNotes } from "./types";

export const SSE_EVENTS = [
  "node.added",
  "edge.added",
  "edge.updated",
  "notes.ready",
  "agent.event",
  "case.done",
  "case.error",
] as const;

export type SseEventName = (typeof SSE_EVENTS)[number];

export interface NodeAdded {
  node: CaseNode;
}
export interface EdgeAdded {
  edge: CaseEdge;
}
export interface EdgeUpdated {
  edge: CaseEdge;
}
export interface NotesReady {
  notes: CaseNotes;
}
export interface AgentEventPayload {
  event: AgentEvent;
}
export interface CaseDone {
  caseId: string;
  stats: { nodes: number; edges: number; apiCalls: number };
}
export interface CaseError {
  message: string;
}

export type SsePayload =
  | { event: "node.added"; data: NodeAdded }
  | { event: "edge.added"; data: EdgeAdded }
  | { event: "edge.updated"; data: EdgeUpdated }
  | { event: "notes.ready"; data: NotesReady }
  | { event: "agent.event"; data: AgentEventPayload }
  | { event: "case.done"; data: CaseDone }
  | { event: "case.error"; data: CaseError };

export function encodeSse(event: SseEventName, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}
