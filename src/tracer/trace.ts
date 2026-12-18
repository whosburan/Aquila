import type { LookupLabelResult } from "@/contracts/tools";
import {
  LIMITS,
  type CaseEdge,
  type CaseNode,
  type Chain,
  type EntityLabel,
  type LabelCategory,
} from "@/contracts/types";
import { loadAddressActivity, type ParsedTransfer } from "@/adapters/blockscout";
import type { AdapterDeps, ApiBudget } from "@/adapters/deps";
import { lookupLabel } from "@/labels/lookup";
import { bestBridgeMatch } from "@/tracer/bridge";
import { isTxHash, selectCounterparties, type Flow } from "@/tracer/select";

export interface TraceResult {
  nodes: CaseNode[];
  edges: CaseEdge[];
  apiCalls: number;
  warnings: string[];
}

export interface TraceDeps {
  fetchImpl?: typeof fetch;
  now?: Date;
  lookup?: (input: { chain: Chain; address: string }) => LookupLabelResult | null;
  budget?: ApiBudget;
  apiKey?: string;
}

const TERMINAL = new Set<LabelCategory>(["exchange", "bridge", "mixer", "defi", "sanctioned"]);
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const KNOWN_CHAINS = new Set<Chain>(["ethereum", "arbitrum", "base"]);

interface Job {
  chain: Chain;
  address: string;
  depth: number;
  seed: boolean;
  scoreUsd: number | null;
  scoreValue: number;
  tie: number;
}

interface ResolvedLabel {
  label?: EntityLabel;
  terminal: boolean;
}

export async function trace(
  input: { address: string; chains: Chain[]; depth: number },
  deps: TraceDeps = {},
): Promise<TraceResult> {
  const depth = clampDepth(input.depth);
  const now = deps.now ?? new Date();
  const lookup = deps.lookup ?? lookupLabel;
  const budget = deps.budget ?? { used: 0, max: LIMITS.maxApiCalls };
  const createdAt = now.toISOString();
  const address = input.address.toLowerCase();
  const chains = uniqueChains(input.chains);

  const nodes = new Map<string, CaseNode>();
  const edges: CaseEdge[] = [];
  const edgeIds = new Set<string>();
  const flowsByNode = new Map<string, Flow[]>();
  const expanded = new Set<string>();
  const queued = new Set<string>();
  const deadChains = new Set<Chain>();
  const expansions = new Map<Chain, number>();
  const jobs: Job[] = [];
  let tie = 0;

  const warnings: string[] = [];
  const blockscoutKey = deps.apiKey ?? process.env.BLOCKSCOUT_API_KEY;
  if (!blockscoutKey) warnings.push("BLOCKSCOUT_API_KEY is unset");

  if (!ADDRESS.test(address)) {
    warnings.push("address is not a wallet");
    return { nodes: [], edges: [], apiCalls: budget.used, warnings };
  }

  const adapterDeps: AdapterDeps = {
    fetchImpl: deps.fetchImpl,
    now,
    budget,
    deadChains,
    apiKey: deps.apiKey,
  };

  for (const chain of chains) {
    if (nodes.size >= LIMITS.maxNodes) break;
    ensureNode(nodes, lookup, {
      chain,
      address,
      createdAt,
      addedBy: "tracer",
      isContract: false,
    });
    enqueue(jobs, queued, expanded, {
      chain,
      address,
      depth: 0,
      seed: true,
      scoreUsd: null,
      scoreValue: 0,
      tie: tie++,
    });
  }

  while (jobs.length > 0) {
    if (budget.used >= budget.max) break;
    if (edges.length >= LIMITS.maxEdges) break;

    jobs.sort((a, b) => compareJobs(a, b, expansions));
    const job = jobs.shift();
    if (!job) break;
    const id = nodeId(job.chain, job.address);
    queued.delete(id);
    if (expanded.has(id)) continue;
    expanded.add(id);

    if (job.depth >= depth) continue;
    const node = nodes.get(id);
    if (!node || resolveLabel(lookup, job.chain, job.address).terminal) continue;
    if (deadChains.has(job.chain)) continue;

    expansions.set(job.chain, (expansions.get(job.chain) ?? 0) + 1);
    const activity = await loadAddressActivity(job.chain, job.address, adapterDeps);
    const flows = toFlows(activity);
    flowsByNode.set(id, flows);

    let stop = false;
    for (const row of selectCounterparties(job.address, flows)) {
      if (edges.length >= LIMITS.maxEdges) {
        stop = true;
        break;
      }
      const counterId = nodeId(job.chain, row.address);
      if (!nodes.has(counterId) && nodes.size >= LIMITS.maxNodes) {
        stop = true;
        break;
      }
      if (!isTxHash(row.flow.hash)) continue;

      const counterpartyIsTo = row.flow.to.toLowerCase() === row.address;
      ensureNode(nodes, lookup, {
        chain: job.chain,
        address: row.address,
        createdAt,
        addedBy: "tracer",
        isContract: counterpartyIsTo ? row.flow.toIsContract : row.flow.fromIsContract,
      });
      const fromId = nodeId(job.chain, row.flow.from);
      const toId = nodeId(job.chain, row.flow.to);
      if (!nodes.has(fromId) || !nodes.has(toId)) continue;

      pushEdge(edges, edgeIds, transferEdge(row.flow, fromId, toId));

      if (job.depth + 1 < depth && !resolveLabel(lookup, job.chain, row.address).terminal) {
        enqueue(jobs, queued, expanded, {
          chain: job.chain,
          address: row.address,
          depth: job.depth + 1,
          seed: false,
          scoreUsd: row.scoreUsd,
          scoreValue: row.scoreValue,
          tie: tie++,
        });
      }
    }
    if (stop) break;
  }

  await huntBridges({
    chains,
    nodes,
    edges,
    edgeIds,
    flowsByNode,
    budget,
    deadChains,
    lookup,
    createdAt,
    adapterDeps,
  });

  for (const chain of deadChains) warnings.push(`${chain} Blockscout request failed`);

  return { nodes: [...nodes.values()], edges, apiCalls: budget.used, warnings };
}

async function huntBridges(input: {
  chains: Chain[];
  nodes: Map<string, CaseNode>;
  edges: CaseEdge[];
  edgeIds: Set<string>;
  flowsByNode: Map<string, Flow[]>;
  budget: ApiBudget;
  deadChains: Set<Chain>;
  lookup: (input: { chain: Chain; address: string }) => LookupLabelResult | null;
  createdAt: string;
  adapterDeps: AdapterDeps;
}): Promise<void> {
  const triggers = input.edges.filter((edge) => edge.kind === "transfer");

  for (const edge of triggers) {
    if (input.edges.length >= LIMITS.maxEdges) return;
    const bridgeNode = input.nodes.get(edge.to);
    const sourceNode = input.nodes.get(edge.from);
    if (bridgeNode?.label?.category !== "bridge") continue;
    if (!sourceNode?.address || !sourceNode.chain) continue;

    const sourceFlow = findFlow(input.flowsByNode, edge);
    if (!sourceFlow) continue;

    for (const chain of input.chains) {
      if (chain === sourceNode.chain || input.deadChains.has(chain)) continue;
      const senderKey = nodeId(chain, sourceNode.address);
      if (input.flowsByNode.has(senderKey)) continue;
      if (input.budget.used >= input.budget.max) break;
      const activity = await loadAddressActivity(chain, sourceNode.address, input.adapterDeps);
      input.flowsByNode.set(senderKey, toFlows(activity));
    }

    const candidates = input.chains
      .filter((chain) => chain !== sourceNode.chain)
      .flatMap((chain) => flowsOnChain(input.flowsByNode, chain));
    const match = bestBridgeMatch({
      source: sourceFlow,
      sender: sourceNode.address,
      candidates,
    });
    if (!match || !isTxHash(match.flow.hash)) continue;

    const destId = nodeId(match.flow.chain, match.flow.to);
    if (!input.nodes.has(destId) && input.nodes.size >= LIMITS.maxNodes) continue;
    ensureNode(input.nodes, input.lookup, {
      chain: match.flow.chain,
      address: match.flow.to,
      createdAt: input.createdAt,
      addedBy: "bridge-hunter",
      isContract: match.flow.toIsContract,
    });

    pushEdge(
      input.edges,
      input.edgeIds,
      inferenceEdge(bridgeNode, destId, sourceFlow, match.flow, match.confidence),
    );
  }
}

function inferenceEdge(
  bridgeNode: CaseNode,
  destId: string,
  source: Flow,
  dest: Flow,
  confidence: number,
): CaseEdge {
  return {
    id: `infer:${source.hash}:${dest.hash}`,
    from: bridgeNode.id,
    to: destId,
    kind: "inference",
    amount: {
      value: dest.value,
      token: dest.token,
      ...(dest.usd != null ? { usd: dest.usd } : {}),
    },
    time: dest.time,
    evidence: [
      {
        type: "tx",
        ref: source.hash,
        quote: "Transfer into the bridge.",
        date: source.time.slice(0, 10),
      },
      {
        type: "tx",
        ref: dest.hash,
        quote: "Amount matches within 2 percent and 60 minutes.",
        date: dest.time.slice(0, 10),
      },
    ],
    confidence,
    status: "proposed",
    addedBy: "bridge-hunter",
  };
}

function flowsOnChain(flowsByNode: Map<string, Flow[]>, chain: Chain): Flow[] {
  const rows: Flow[] = [];
  for (const [key, flows] of flowsByNode) {
    if (key.startsWith(`${chain}:`)) rows.push(...flows);
  }
  return rows;
}

function findFlow(flowsByNode: Map<string, Flow[]>, edge: CaseEdge): Flow | null {
  const ref = edge.evidence.find((item) => item.type === "tx")?.ref;
  if (!ref) return null;
  for (const flows of flowsByNode.values()) {
    const found = flows.find(
      (flow) =>
        flow.hash === ref &&
        (edge.amount == null || (flow.token === edge.amount.token && flow.value === edge.amount.value)),
    );
    if (found) return found;
  }
  return null;
}

function transferEdge(flow: Flow, fromId: string, toId: string): CaseEdge {
  return {
    id: `transfer:${flow.hash}:${flow.from}:${flow.to}:${flow.token}`,
    from: fromId,
    to: toId,
    kind: "transfer",
    amount: {
      value: flow.value,
      token: flow.token,
      ...(flow.usd != null ? { usd: flow.usd } : {}),
    },
    time: flow.time,
    evidence: [{ type: "tx", ref: flow.hash, date: flow.time.slice(0, 10) }],
    status: "proposed",
    addedBy: "tracer",
  };
}

function pushEdge(edges: CaseEdge[], edgeIds: Set<string>, edge: CaseEdge): void {
  if (edgeIds.has(edge.id) || edges.length >= LIMITS.maxEdges) return;
  edgeIds.add(edge.id);
  edges.push(edge);
}

function ensureNode(
  nodes: Map<string, CaseNode>,
  lookup: (input: { chain: Chain; address: string }) => LookupLabelResult | null,
  input: {
    chain: Chain;
    address: string;
    createdAt: string;
    addedBy: CaseNode["addedBy"];
    isContract: boolean;
  },
): CaseNode {
  const id = nodeId(input.chain, input.address);
  const existing = nodes.get(id);
  if (existing) return existing;
  const resolved = resolveLabel(lookup, input.chain, input.address);
  const node: CaseNode = {
    id,
    kind: input.isContract ? "contract" : "wallet",
    chain: input.chain,
    address: input.address.toLowerCase(),
    title: resolved.label?.name ?? shortAddress(input.address),
    ...(resolved.label ? { label: resolved.label } : {}),
    addedBy: input.addedBy,
    createdAt: input.createdAt,
  };
  nodes.set(id, node);
  return node;
}

function resolveLabel(
  lookup: (input: { chain: Chain; address: string }) => LookupLabelResult | null,
  chain: Chain,
  address: string,
): ResolvedLabel {
  const found = lookup({ chain, address: address.toLowerCase() });
  if (!found) return { terminal: false };
  const terminal = TERMINAL.has(found.category);
  if (!found.source.startsWith("https://")) return { terminal };
  return { terminal, label: found };
}

function enqueue(jobs: Job[], queued: Set<string>, expanded: Set<string>, job: Job): void {
  const id = nodeId(job.chain, job.address);
  if (expanded.has(id) || queued.has(id)) return;
  queued.add(id);
  jobs.push(job);
}

function compareJobs(a: Job, b: Job, expansions: Map<Chain, number>): number {
  if (a.seed !== b.seed) return a.seed ? -1 : 1;
  if (a.scoreUsd != null && b.scoreUsd != null && a.scoreUsd !== b.scoreUsd) return b.scoreUsd - a.scoreUsd;
  if ((a.scoreUsd != null) !== (b.scoreUsd != null)) return a.scoreUsd != null ? -1 : 1;
  if (a.scoreValue !== b.scoreValue) return b.scoreValue - a.scoreValue;
  const aExp = expansions.get(a.chain) ?? 0;
  const bExp = expansions.get(b.chain) ?? 0;
  if (aExp !== bExp) return aExp - bExp;
  return a.tie - b.tie;
}

function toFlows(rows: ParsedTransfer[]): Flow[] {
  const flows: Flow[] = [];
  for (const row of rows) {
    if (!row.to || !isTxHash(row.hash)) continue;
    const timeMs = Date.parse(row.time);
    const valueNum = Number(row.value);
    if (!Number.isFinite(timeMs) || !Number.isFinite(valueNum)) continue;
    flows.push({
      hash: row.hash,
      from: row.from.toLowerCase(),
      to: row.to.toLowerCase(),
      time: row.time,
      timeMs,
      chain: row.chain,
      value: row.value,
      valueNum,
      token: row.token,
      ...(row.usd != null ? { usd: row.usd } : {}),
      fromIsContract: row.fromIsContract,
      toIsContract: row.toIsContract,
    });
  }
  return flows;
}

function nodeId(chain: Chain, address: string): string {
  return `${chain}:${address.toLowerCase()}`;
}

function shortAddress(address: string): string {
  const value = address.toLowerCase();
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

function clampDepth(depth: number): number {
  if (!Number.isFinite(depth)) return LIMITS.depth;
  return Math.max(0, Math.min(LIMITS.depth, Math.floor(depth)));
}

function uniqueChains(chains: Chain[]): Chain[] {
  const seen = new Set<Chain>();
  const out: Chain[] = [];
  for (const chain of chains) {
    if (seen.has(chain) || !KNOWN_CHAINS.has(chain)) continue;
    seen.add(chain);
    out.push(chain);
  }
  return out;
}
