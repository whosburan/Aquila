import type { SsePayload } from "../contracts/events";
import type {
  AgentEvent,
  Case,
  CaseEdge,
  CaseNode,
  CaseSeed,
  Chain,
  LabelCategory,
} from "../contracts/types";

export type CaseView = Case & {
  status: "loading" | "live" | "done" | "error";
  error?: string;
  stats?: { nodes: number; edges: number; apiCalls: number };
};

export type Selection = { kind: "node" | "edge"; id: string } | null;

export const HIGH_RISK: LabelCategory[] = ["mixer", "sanctioned", "exploiter"];

/** Used when GET /api/cases/:id fails and no node has supplied an address yet. */
const FALLBACK_SEED: CaseSeed = {
  address: "0x1111111111111111111111111111111111111111",
  chains: ["ethereum", "arbitrum", "base"],
  depth: 2,
};

const EXPLORERS: Record<Chain, string> = {
  ethereum: "https://etherscan.io",
  arbitrum: "https://arbiscan.io",
  base: "https://basescan.org",
};

export function initialCaseView(id: string): CaseView {
  return {
    id,
    seed: { ...FALLBACK_SEED, chains: [...FALLBACK_SEED.chains] },
    nodes: [],
    edges: [],
    log: [],
    status: "loading",
  };
}

export function viewFromCase(c: Case): CaseView {
  const nodes = c.nodes ?? [];
  return {
    ...c,
    nodes,
    edges: c.edges ?? [],
    log: c.log ?? [],
    status: nodes.length > 0 ? "live" : "loading",
  };
}

export function isHighRisk(node?: CaseNode): boolean {
  const category = node?.label?.category;
  return category !== undefined && HIGH_RISK.includes(category);
}

/** `0x1234…abcd` — four hex digits, ellipsis, four hex digits. */
export function shortAddr(address?: string): string {
  if (!address) return "";
  const value = address.trim();
  if (value.length <= 10) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

export function explorerTx(chain: Chain | undefined, hash: string): string {
  return `${explorerOrigin(chain)}/tx/${hash}`;
}

export function explorerAddr(chain: Chain | undefined, addr: string): string {
  return `${explorerOrigin(chain)}/address/${addr}`;
}

/** A transfer that touches a mixer, sanctioned entity, or exploiter. */
export function isSuspicious(edge: CaseEdge, nodes: CaseNode[]): boolean {
  if (edge.kind !== "transfer") return false;
  return isHighRisk(nodes.find((node) => node.id === edge.from)) || isHighRisk(nodes.find((node) => node.id === edge.to));
}

export function applyEvent(state: CaseView, payload: SsePayload): CaseView {
  switch (payload.event) {
    case "node.added":
      return addNode(state, payload.data?.node);
    case "edge.added":
      return addEdge(state, payload.data?.edge);
    case "edge.updated":
      return updateEdge(state, payload.data?.edge);
    case "notes.ready":
      return addNotes(state, payload.data?.notes);
    case "agent.event":
      return addLog(state, payload.data?.event);
    case "case.done":
      return finish(state, payload.data?.stats);
    case "case.error":
      return {
        ...state,
        status: "error",
        error: payload.data?.message || "Case failed",
      };
    default:
      return state;
  }
}

function addNode(state: CaseView, node: CaseNode | undefined): CaseView {
  if (!node?.id) return state;
  // A card is sent again when an agent learns more about it.
  if (state.nodes.some((row) => row.id === node.id))
    return { ...state, nodes: state.nodes.map((row) => (row.id === node.id ? node : row)) };
  return {
    ...state,
    seed: seedFromNode(state, node),
    nodes: [...state.nodes, node],
    status: live(state.status),
  };
}

function addEdge(state: CaseView, edge: CaseEdge | undefined): CaseView {
  if (!edge?.id || state.edges.some((row) => row.id === edge.id)) return state;
  return { ...state, edges: [...state.edges, edge], status: live(state.status) };
}

function updateEdge(state: CaseView, edge: CaseEdge | undefined): CaseView {
  if (!edge?.id) return state;
  const index = state.edges.findIndex((row) => row.id === edge.id);
  const edges = index === -1 ? [...state.edges, edge] : state.edges.map((row, i) => (i === index ? edge : row));
  return { ...state, edges, status: live(state.status) };
}

function addNotes(state: CaseView, notes: Case["notes"]): CaseView {
  if (!notes || typeof notes.summary !== "string") return state;
  return { ...state, notes, status: live(state.status) };
}

function addLog(state: CaseView, event: AgentEvent | undefined): CaseView {
  if (!event?.at || !event.agent || !event.action) return state;
  const duplicate = state.log.some(
    (row) => row.at === event.at && row.agent === event.agent && row.action === event.action && row.detail === event.detail,
  );
  if (duplicate) return state;
  return { ...state, log: [...state.log, event], status: live(state.status) };
}

function finish(state: CaseView, stats: CaseView["stats"]): CaseView {
  if (!stats) return { ...state, status: "done" };
  const next = {
    nodes: Number(stats.nodes) || 0,
    edges: Number(stats.edges) || 0,
    apiCalls: Number(stats.apiCalls) || 0,
  };
  return { ...state, status: "done", stats: next, apiCalls: next.apiCalls };
}

function live(status: CaseView["status"]): CaseView["status"] {
  return status === "done" || status === "error" ? status : "live";
}

// ponytail: only the address is learned from the first wallet. Chain list stays the fallback until GET returns a seed.
function seedFromNode(state: CaseView, node: CaseNode): CaseSeed {
  if (!node.address || state.nodes.some((row) => row.address)) return state.seed;
  if (!sameSeed(state.seed, FALLBACK_SEED)) return state.seed;
  return { ...state.seed, chains: [...state.seed.chains], address: node.address };
}

function sameSeed(a: CaseSeed, b: CaseSeed): boolean {
  return (
    a.address.toLowerCase() === b.address.toLowerCase() &&
    a.depth === b.depth &&
    a.chains.length === b.chains.length &&
    a.chains.every((chain, index) => chain === b.chains[index])
  );
}

function explorerOrigin(chain: Chain | undefined): string {
  return (chain && EXPLORERS[chain]) || EXPLORERS.ethereum;
}
