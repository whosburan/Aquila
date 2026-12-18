import { caseEdgeSchema, caseNodeSchema } from "@/contracts/schemas";
import type { SsePayload } from "@/contracts/events";
import type { AgentEvent, Case, CaseEdge, CaseNode, CaseNotes, CaseSeed } from "@/contracts/types";
import { getDb } from "@/db/index";

type Listener = (payload: SsePayload) => void;

const listeners = new Map<string, Set<Listener>>();
let tuned = false;

function database() {
  const db = getDb();
  if (!tuned) {
    db.pragma("busy_timeout = 5000");
    tuned = true;
  }
  return db;
}

function notify(caseId: string, payload: SsePayload) {
  const group = listeners.get(caseId);
  if (!group) return;
  for (const listener of [...group]) {
    try {
      listener(payload);
    } catch {
      // A closed SSE client must not stop the case.
    }
  }
}

/**
 * Every write below starts its transaction with `immediate`, which takes the write lock first. One
 * that reads first and then writes fails at once when another process wrote in between.
 */
function writeEvent(caseId: string, payload: SsePayload) {
  const db = database();
  const row = db.prepare("SELECT COALESCE(MAX(seq), 0) AS seq FROM events WHERE case_id = ?").get(caseId) as {
    seq: number;
  };
  db.prepare("INSERT INTO events (case_id, seq, json) VALUES (?, ?, ?)").run(
    caseId,
    row.seq + 1,
    JSON.stringify(payload),
  );
}

export function appendEvent(caseId: string, payload: SsePayload): void {
  const db = database();
  db.transaction(() => {
    writeEvent(caseId, payload);
  }).immediate();
  notify(caseId, payload);
}

export function subscribe(caseId: string, listener: Listener): () => void {
  let group = listeners.get(caseId);
  if (!group) {
    group = new Set();
    listeners.set(caseId, group);
  }
  group.add(listener);
  return () => {
    group.delete(listener);
    if (group.size === 0) listeners.delete(caseId);
  };
}

export function createCase(seed: CaseSeed): Case {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const address = seed.address.toLowerCase();
  database()
    .prepare(
      `INSERT INTO cases (id, seed_address, seed_chains, seed_depth, api_calls, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`,
    )
    .run(id, address, JSON.stringify(seed.chains), seed.depth, createdAt);
  return {
    id,
    seed: { address, chains: seed.chains, depth: seed.depth },
    nodes: [],
    edges: [],
    log: [],
    apiCalls: 0,
  };
}

/** The entry that opens another round on a finished case. Its detail is what the investigator wrote. */
export const INSTRUCTION = "instruction";

export const isInstruction = (payload: SsePayload) => payload.event === "agent.event" && payload.data.event.action === INSTRUCTION;
const isEnd = ({ event }: SsePayload) => event === "case.done" || event === "case.error";

/** A case is finished when nothing was asked of the agents after it last ended. */
export function isFinished(events: SsePayload[]): boolean {
  return events.findLastIndex(isEnd) > events.findLastIndex(isInstruction);
}

/** The events without the endings of earlier rounds, so a stream doesn't stop halfway. */
export function currentEvents(events: SsePayload[]): SsePayload[] {
  const resumed = events.findLastIndex(isInstruction);
  return events.filter((payload, index) => index > resumed || !isEnd(payload));
}

/** A new case that starts with everything in a recorded one. */
export function copyCase(seed: CaseSeed, events: SsePayload[]): string {
  const { id } = createCase(seed);
  database().transaction(() => {
    for (const payload of events) {
      if (payload.event === "node.added") saveNode(id, payload.data.node);
      else if (payload.event === "edge.added") saveEdge(id, payload.data.edge);
      else if (payload.event === "edge.updated") replaceEdge(id, payload.data.edge);
      else if (payload.event === "notes.ready") setNotes(id, payload.data.notes);
      else if (payload.event === "case.done") appendEvent(id, { ...payload, data: { ...payload.data, caseId: id } });
      else appendEvent(id, payload);
    }
  }).immediate();
  return id;
}

export function listEvents(caseId: string): SsePayload[] {
  const rows = database()
    .prepare("SELECT json FROM events WHERE case_id = ? ORDER BY seq ASC")
    .all(caseId) as { json: string }[];
  const payloads: SsePayload[] = [];
  for (const row of rows) {
    const payload = JSON.parse(row.json) as SsePayload;
    if (payload && typeof payload.event === "string" && payload.data) payloads.push(payload);
  }
  return payloads;
}

export function getCase(id: string): Case | null {
  const row = database()
    .prepare(
      `SELECT id, seed_address, seed_chains, seed_depth, notes_json, fingerprint, api_calls
       FROM cases WHERE id = ?`,
    )
    .get(id) as
    | {
        id: string;
        seed_address: string;
        seed_chains: string;
        seed_depth: number;
        notes_json: string | null;
        fingerprint: string | null;
        api_calls: number;
      }
    | undefined;
  if (!row) return null;

  const nodeRows = database()
    .prepare("SELECT json FROM nodes WHERE case_id = ? ORDER BY rowid ASC")
    .all(id) as { json: string }[];
  const edgeRows = database()
    .prepare("SELECT json FROM edges WHERE case_id = ? ORDER BY rowid ASC")
    .all(id) as { json: string }[];
  const log: AgentEvent[] = [];
  for (const payload of listEvents(id)) {
    if (payload.event === "agent.event") log.push(payload.data.event);
  }

  return {
    id: row.id,
    seed: {
      address: row.seed_address,
      chains: JSON.parse(row.seed_chains) as Case["seed"]["chains"],
      depth: row.seed_depth,
    },
    nodes: nodeRows.map((entry) => JSON.parse(entry.json) as CaseNode),
    edges: edgeRows.map((entry) => JSON.parse(entry.json) as CaseEdge),
    notes: row.notes_json ? (JSON.parse(row.notes_json) as CaseNotes) : undefined,
    log,
    fingerprint: row.fingerprint ?? undefined,
    apiCalls: row.api_calls,
  };
}

export function setApiCalls(caseId: string, apiCalls: number): void {
  database().prepare("UPDATE cases SET api_calls = ? WHERE id = ?").run(apiCalls, caseId);
}

/** Add a card, or update it if it is already on the board. Either way the board is told. */
export function saveNode(caseId: string, node: CaseNode): void {
  const parsed = caseNodeSchema.safeParse(node);
  if (!parsed.success) throw new Error(`Node ${node.id} does not match the case contract`);
  const db = database();
  const payload: SsePayload = { event: "node.added", data: { node } };
  db.transaction(() => {
    db.prepare(
      "INSERT INTO nodes (case_id, id, json) VALUES (?, ?, ?) ON CONFLICT(case_id, id) DO UPDATE SET json = excluded.json",
    ).run(caseId, node.id, JSON.stringify(node));
    writeEvent(caseId, payload);
  }).immediate();
  notify(caseId, payload);
}

export function replaceNode(caseId: string, node: CaseNode): void {
  const parsed = caseNodeSchema.safeParse(node);
  if (!parsed.success) throw new Error(`Node ${node.id} does not match the case contract`);
  database()
    .prepare("UPDATE nodes SET json = ? WHERE case_id = ? AND id = ?")
    .run(JSON.stringify(node), caseId, node.id);
}

export function saveEdge(caseId: string, edge: CaseEdge): void {
  const parsed = caseEdgeSchema.safeParse(edge);
  if (!parsed.success) throw new Error(`Edge ${edge.id} does not match the case contract`);
  const db = database();
  const from = db.prepare("SELECT 1 AS ok FROM nodes WHERE case_id = ? AND id = ?").get(caseId, edge.from);
  const to = db.prepare("SELECT 1 AS ok FROM nodes WHERE case_id = ? AND id = ?").get(caseId, edge.to);
  if (!from || !to) throw new Error(`Edge ${edge.id} is missing an endpoint`);
  const payload: SsePayload = { event: "edge.added", data: { edge } };
  db.transaction(() => {
    db.prepare("INSERT INTO edges (case_id, id, json) VALUES (?, ?, ?)").run(caseId, edge.id, JSON.stringify(edge));
    writeEvent(caseId, payload);
  }).immediate();
  notify(caseId, payload);
}

export function replaceEdge(caseId: string, edge: CaseEdge): void {
  const parsed = caseEdgeSchema.safeParse(edge);
  if (!parsed.success) throw new Error(`Edge ${edge.id} does not match the case contract`);
  const payload: SsePayload = { event: "edge.updated", data: { edge } };
  const db = database();
  db.transaction(() => {
    const result = db
      .prepare("UPDATE edges SET json = ? WHERE case_id = ? AND id = ?")
      .run(JSON.stringify(edge), caseId, edge.id);
    if (result.changes === 0) throw new Error(`Edge ${edge.id} was not stored`);
    writeEvent(caseId, payload);
  }).immediate();
  notify(caseId, payload);
}

export function setNotes(caseId: string, notes: CaseNotes): void {
  const payload: SsePayload = { event: "notes.ready", data: { notes } };
  const db = database();
  db.transaction(() => {
    db.prepare("UPDATE cases SET notes_json = ? WHERE id = ?").run(JSON.stringify(notes), caseId);
    writeEvent(caseId, payload);
  }).immediate();
  notify(caseId, payload);
}

export function markDone(caseId: string): void {
  const current = getCase(caseId);
  if (!current) throw new Error(`Case ${caseId} was not created`);
  appendEvent(caseId, {
    event: "case.done",
    data: {
      caseId,
      stats: {
        nodes: current.nodes.length,
        edges: current.edges.length,
        apiCalls: current.apiCalls ?? 0,
      },
    },
  });
}

export function markError(caseId: string, message: string): void {
  appendEvent(caseId, { event: "case.error", data: { message } });
}

export interface BoardAction {
  type: "confirm" | "reject" | "hide" | "pin";
  target: "node" | "edge";
  id: string;
}

function logAction(caseId: string, action: string, detail: string) {
  const event: AgentEvent = {
    at: new Date().toISOString(),
    agent: "orchestrator",
    action,
    detail,
  };
  appendEvent(caseId, { event: "agent.event", data: { event } });
}

export function applyAction(
  caseId: string,
  action: BoardAction,
): { ok: true; node?: CaseNode; edge?: CaseEdge } | { ok: false; status: number; error: string } {
  const current = getCase(caseId);
  if (!current) return { ok: false, status: 404, error: "Case not found" };

  if (action.target === "edge") {
    if (action.type === "pin" || action.type === "hide") {
      return { ok: false, status: 400, error: "pin and hide apply to nodes" };
    }
    const edge = current.edges.find((item) => item.id === action.id);
    if (!edge) return { ok: false, status: 404, error: "Edge not found" };
    const next: CaseEdge = {
      ...edge,
      status: action.type === "confirm" ? "confirmed" : "rejected",
    };
    replaceEdge(caseId, next);
    logAction(caseId, action.type, edge.id);
    return { ok: true, edge: next };
  }

  if (action.type === "confirm" || action.type === "reject") {
    return { ok: false, status: 400, error: "confirm and reject apply to edges" };
  }
  const node = current.nodes.find((item) => item.id === action.id);
  if (!node) return { ok: false, status: 404, error: "Node not found" };
  const next: CaseNode =
    action.type === "pin" ? { ...node, pinned: true } : { ...node, hidden: true };
  replaceNode(caseId, next);
  logAction(caseId, action.type, node.id);
  return { ok: true, node: next };
}
