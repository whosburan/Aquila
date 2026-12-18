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
import { isTokenContract } from "@/adapters/etherscan";
import type { AdapterDeps, ApiBudget } from "@/adapters/deps";
import { lookupBitcoin } from "@/labels/bitcoin";
import { lookupLabel } from "@/labels/lookup";
import { bestBridgeMatch, type BridgeMatch } from "@/tracer/bridge";
import { isTxHash, selectCounterparties, type Flow, type Follow } from "@/tracer/select";

export interface TraceResult {
  nodes: CaseNode[];
  edges: CaseEdge[];
  apiCalls: number;
  warnings: string[];
}

export interface TraceInput {
  address: string;
  chains: Chain[];
  depth: number;
  /** Which way to follow the money. Both, unless a trail is being continued. */
  follow?: Follow;
  /** Only money that moved from here on, in epoch milliseconds. Set when a trail is being continued. */
  since?: number;
}

export interface TraceDeps {
  fetchImpl?: typeof fetch;
  now?: Date;
  lookup?: (input: { chain: Chain; address: string }) => LookupLabelResult | null;
  budget?: ApiBudget;
  apiKey?: string;
  /** Leaves room on the board for articles and posts. */
  maxNodes?: number;
  /** Stop opening new wallets at this time, in epoch milliseconds. */
  deadline?: number;
  /** Called as each wallet is read, so the board can build live. */
  onProgress?: (graph: { nodes: CaseNode[]; edges: CaseEdge[] }) => void;
  /** Called for every wallet, with what was found, in words for the activity feed. */
  onStep?: (step: { text: string; failed?: boolean; done: number; total: number }) => void;
}

/** Wallets read at the same time. */
const PARALLEL = 5;
/** Transaction hashes kept on one line of the board. */
const MAX_RECEIPTS = 25;

const TERMINAL = new Set<LabelCategory>(["exchange", "bridge", "mixer", "defi", "sanctioned"]);
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const CHAIN_NAME: Record<Chain, string> = { ethereum: "Ethereum", arbitrum: "Arbitrum", base: "Base" };
const KNOWN_CHAINS = new Set<Chain>(["ethereum", "arbitrum", "base"]);

interface Job {
  chain: Chain;
  address: string;
  depth: number;
  seed: boolean;
  follow: Follow;
  /** Money can't leave before it arrives, so only transfers from here on count, or up to here going back. */
  from?: number;
  until?: number;
  scoreUsd: number | null;
  scoreValue: number;
  tie: number;
}

interface ResolvedLabel {
  label?: EntityLabel;
  terminal: boolean;
}

export async function trace(
  input: TraceInput,
  deps: TraceDeps = {},
): Promise<TraceResult> {
  const depth = clampDepth(input.depth);
  const now = deps.now ?? new Date();
  const lookup = deps.lookup ?? lookupLabel;
  const budget = deps.budget ?? { used: 0, max: LIMITS.maxApiCalls };
  const createdAt = now.toISOString();
  const address = input.address.toLowerCase();
  const chains = uniqueChains(input.chains);

  const maxNodes = Math.min(deps.maxNodes ?? LIMITS.maxNodes, LIMITS.maxNodes);

  const nodes = new Map<string, CaseNode>();
  const edges: CaseEdge[] = [];
  const edgeFlows = new Map<string, Flow[]>();
  const flowsByNode = new Map<string, Flow[]>();
  const queued = new Set<string>();
  const deadChains = new Set<Chain>();
  const failedWallets: string[] = [];
  let jobs: Job[] = [];
  let tie = 0;

  const warnings: string[] = [];
  const blockscoutKey = deps.apiKey ?? process.env.BLOCKSCOUT_API_KEY;
  if (!blockscoutKey) warnings.push("BLOCKSCOUT_API_KEY is unset");

  if (!ADDRESS.test(address)) {
    warnings.push("address is not a wallet");
    return { nodes: [], edges: [], apiCalls: budget.used, warnings };
  }

  let done = 0;
  const told = new Set<string>();
  const step = (text: string, failed = false) => deps.onStep?.({ text, done, total: queued.size, ...(failed ? { failed } : {}) });
  const adapterDeps: AdapterDeps = {
    fetchImpl: deps.fetchImpl,
    now,
    budget,
    deadChains,
    apiKey: deps.apiKey,
    onRetry: (wallet) => {
      if (told.has(wallet)) return;
      told.add(wallet);
      step(`${shortAddress(wallet)} is slow to load, trying again`);
    },
    onBackup: (wallet) => {
      if (told.has(`backup:${wallet}`)) return;
      told.add(wallet).add(`backup:${wallet}`);
      step(`Blockscout is slow with ${shortAddress(wallet)}, reading it from Etherscan instead`);
    },
  };
  const outOfTime = () => deps.deadline !== undefined && Date.now() >= deps.deadline;
  const progress = () => deps.onProgress?.({ nodes: [...nodes.values()], edges: [...edges] });

  for (const chain of chains) {
    if (nodes.size >= maxNodes) break;
    ensureNode(nodes, lookup, { chain, address, createdAt, addedBy: "tracer", isContract: false });
    queued.add(nodeId(chain, address));
    jobs.push({ chain, address, depth: 0, seed: true, follow: input.follow ?? "both", ...(input.since ? { from: input.since } : {}), scoreUsd: null, scoreValue: 0, tie: tie++ });
  }

  progress();

  /** Put one wallet's largest counterparties on the board and queue them for the next hop. */
  const apply = (job: Job, flows: Flow[], next: Job[]) => {
    const possible = flows.filter((flow) => flow.timeMs >= (job.from ?? 0) && flow.timeMs <= (job.until ?? Infinity));
    for (const row of selectCounterparties(job.address, possible, job.follow)) {
      if (edges.length >= LIMITS.maxEdges) return;
      if (!isTxHash(row.flow.hash)) continue;
      if (!nodes.has(nodeId(job.chain, row.address)) && nodes.size >= maxNodes) continue;

      const outgoing = row.flow.to === row.address;
      ensureNode(nodes, lookup, {
        chain: job.chain,
        address: row.address,
        createdAt,
        addedBy: "tracer",
        isContract: outgoing ? row.flow.toIsContract : row.flow.fromIsContract,
      });
      const edge = transferEdge(row.flows, nodeId(job.chain, row.flow.from), nodeId(job.chain, row.flow.to));
      if (!edgeFlows.has(edge.id)) {
        edgeFlows.set(edge.id, row.flows);
        edges.push(edge);
      }

      const id = nodeId(job.chain, row.address);
      if (job.depth + 1 >= depth || queued.has(id) || isTokenContract(row.address)) continue;
      if (resolveLabel(lookup, job.chain, row.address).terminal) continue;
      queued.add(id);
      next.push({
        chain: job.chain,
        address: row.address,
        depth: job.depth + 1,
        seed: false,
        // Money that left keeps being followed forward, money that came in keeps being followed back.
        follow: outgoing ? "out" : "in",
        ...(outgoing
          ? { from: Math.min(...row.flows.map((flow) => flow.timeMs)) }
          : { until: Math.max(...row.flows.map((flow) => flow.timeMs)) }),
        scoreUsd: row.scoreUsd,
        scoreValue: row.scoreValue,
        tie: tie++,
      });
    }
  };

  while (jobs.length > 0 && jobs[0].depth < depth) {
    const batch = jobs
      .filter((job) => !resolveLabel(lookup, job.chain, job.address).terminal || job.seed)
      .sort(compareJobs);
    const next: Job[] = [];
    const loaded: (Flow[] | undefined)[] = [];
    let applied = 0;
    let cursor = 0;
    const worker = async () => {
      while (cursor < batch.length) {
        const index = cursor++;
        const job = batch[index];
        if (budget.used >= budget.max || outOfTime() || deadChains.has(job.chain)) loaded[index] = [];
        else {
          const { rows, failed } = await loadAddressActivity(job.chain, job.address, adapterDeps, {
            first: job.seed,
            maxPages: job.seed ? 3 : undefined,
          });
          if (failed && !deadChains.has(job.chain)) failedWallets.push(job.address);
          loaded[index] = toFlows(rows);
          flowsByNode.set(nodeId(job.chain, job.address), loaded[index]);
          done += 1;
          const where = `${shortAddress(job.address)} on ${CHAIN_NAME[job.chain]}`;
          const count = loaded[index].length;
          if (deadChains.has(job.chain)) step(`${CHAIN_NAME[job.chain]} could not be read`, true);
          else if (failed) step(`${where} could not be read, moving on`, true);
          else step(`${where}: ${count === 0 ? "no transfers worth following" : `read ${count} transfer${count === 1 ? "" : "s"}`}`);
        }
        // The traced wallet goes on the board the moment a chain is read, so a slow chain holds nothing up.
        if (job.seed) apply(job, loaded[index]!, next);
        // Later wallets finish in any order, but go on the board in order, so a run is repeatable.
        else for (; loaded[applied]; applied += 1) apply(batch[applied], loaded[applied]!, next);
        progress();
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, batch.length) }, worker));
    jobs = next;
  }

  const graph = { nodes, edges, edgeFlows, lookup, createdAt, maxNodes };
  followIntoBitcoin(graph);
  progress();
  if (!outOfTime()) await huntBridges({ ...graph, chains, flowsByNode, budget, deadChains, adapterDeps });

  for (const chain of deadChains) warnings.push(`${chain} Blockscout request failed`);
  for (const wallet of failedWallets) warnings.push(`Blockscout could not read ${shortAddress(wallet)}, skipped`);
  if (outOfTime()) warnings.push("time limit reached, smaller flows were not followed");

  return { nodes: [...nodes.values()], edges, apiCalls: budget.used, warnings };
}

interface Graph {
  nodes: Map<string, CaseNode>;
  edges: CaseEdge[];
  edgeFlows: Map<string, Flow[]>;
  lookup: (input: { chain: Chain; address: string }) => LookupLabelResult | null;
  createdAt: string;
  maxNodes: number;
}

/**
 * A THORChain or MAYAChain deposit names the Bitcoin address to pay. That is the sender's own
 * instruction, recorded onchain, but the payout happens on another chain, so it stays a guess.
 */
function followIntoBitcoin(graph: Graph): void {
  for (const edge of [...graph.edges]) {
    const byDestination = new Map<string, Flow[]>();
    for (const flow of graph.edgeFlows.get(edge.id) ?? []) {
      if (!flow.bitcoinDestination) continue;
      byDestination.set(flow.bitcoinDestination, [...(byDestination.get(flow.bitcoinDestination) ?? []), flow]);
    }
    for (const [address, flows] of byDestination) {
      const id = `bitcoin:${address}`;
      if (graph.edges.length >= LIMITS.maxEdges) return;
      if (!graph.nodes.has(id)) {
        if (graph.nodes.size >= graph.maxNodes) continue;
        const label = lookupBitcoin(address);
        graph.nodes.set(id, {
          id,
          kind: "wallet",
          address,
          title: label?.name ?? shortAddress(address),
          ...(label ? { label } : {}),
          meta: { network: "bitcoin" },
          addedBy: "bridge-hunter",
          createdAt: graph.createdAt,
        });
      }
      const total = sum(flows);
      graph.edges.push({
        id: `swap:${edge.from}:${address}`,
        from: edge.to,
        to: id,
        kind: "inference",
        amount: { value: total.value, token: flows[0].token, ...(total.usd != null ? { usd: total.usd } : {}) },
        time: total.time,
        evidence: receipts(flows).map((item, index) =>
          index === 0 ? { ...item, quote: `The swap memo asks for Bitcoin to be sent to ${address}` } : item,
        ),
        confidence: 0.95,
        status: "proposed",
        addedBy: "bridge-hunter",
      });
    }
  }
}

async function huntBridges(
  input: Graph & {
    chains: Chain[];
    flowsByNode: Map<string, Flow[]>;
    budget: ApiBudget;
    deadChains: Set<Chain>;
    adapterDeps: AdapterDeps;
  },
): Promise<void> {
  for (const edge of input.edges.filter((item) => item.kind === "transfer")) {
    if (input.edges.length >= LIMITS.maxEdges) return;
    const bridgeNode = input.nodes.get(edge.to);
    const sourceNode = input.nodes.get(edge.from);
    if (bridgeNode?.label?.category !== "bridge") continue;
    if (!sourceNode?.address || !sourceNode.chain) continue;
    const deposits = (input.edgeFlows.get(edge.id) ?? []).filter((flow) => !flow.bitcoinDestination);
    if (deposits.length === 0) continue;

    for (const chain of input.chains) {
      if (chain === sourceNode.chain || input.deadChains.has(chain)) continue;
      const senderKey = nodeId(chain, sourceNode.address);
      if (input.flowsByNode.has(senderKey)) continue;
      if (input.budget.used >= input.budget.max) break;
      const { rows } = await loadAddressActivity(chain, sourceNode.address, input.adapterDeps, { maxPages: 1 });
      input.flowsByNode.set(senderKey, toFlows(rows));
    }

    const candidates = input.chains
      .filter((chain) => chain !== sourceNode.chain)
      .flatMap((chain) => flowsOnChain(input.flowsByNode, chain));
    let best: { source: Flow; match: BridgeMatch } | null = null;
    for (const source of deposits) {
      const match = bestBridgeMatch({ source, sender: sourceNode.address, candidates });
      if (match && isTxHash(match.flow.hash) && (!best || match.confidence > best.match.confidence)) best = { source, match };
    }
    if (!best) continue;

    const { source, match } = best;
    const destId = nodeId(match.flow.chain, match.flow.to);
    if (!input.nodes.has(destId) && input.nodes.size >= input.maxNodes) continue;
    ensureNode(input.nodes, input.lookup, {
      chain: match.flow.chain,
      address: match.flow.to,
      createdAt: input.createdAt,
      addedBy: "bridge-hunter",
      isContract: match.flow.toIsContract,
    });
    const guess = inferenceEdge(bridgeNode, destId, source, match.flow, match.confidence);
    if (!input.edges.some((item) => item.id === guess.id)) input.edges.push(guess);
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

/** Totals for one line on the board. Blockscout amounts are exact, the sum is rounded to 6 decimals. */
function sum(flows: Flow[]): { value: string; usd?: number; time: string } {
  const value = flows.length === 1 ? flows[0].value : String(Number(flows.reduce((n, f) => n + f.valueNum, 0).toFixed(6)));
  const priced = flows.every((flow) => flow.usd != null);
  const usd = priced ? Math.round(flows.reduce((n, f) => n + (f.usd ?? 0), 0) * 100) / 100 : undefined;
  const first = flows.reduce((best, flow) => (flow.timeMs < best.timeMs ? flow : best));
  return { value, time: first.time, ...(usd != null ? { usd } : {}) };
}

function receipts(flows: Flow[]): CaseEdge["evidence"] {
  const hashes = new Map(flows.map((flow) => [flow.hash, flow]));
  return [...hashes.values()]
    .slice(0, MAX_RECEIPTS)
    .map((flow) => ({ type: "tx", ref: flow.hash, date: flow.time.slice(0, 10) }));
}

/** One line per pair of wallets: the total of every transfer, with each transaction as a receipt. */
function transferEdge(flows: Flow[], fromId: string, toId: string): CaseEdge {
  const total = sum(flows);
  return {
    id: `transfer:${fromId}:${toId}:${flows[0].token}`,
    from: fromId,
    to: toId,
    kind: "transfer",
    amount: { value: total.value, token: flows[0].token, ...(total.usd != null ? { usd: total.usd } : {}) },
    time: total.time,
    evidence: receipts(flows),
    status: "proposed",
    addedBy: "tracer",
  };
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

function compareJobs(a: Job, b: Job): number {
  if (a.scoreUsd != null && b.scoreUsd != null && a.scoreUsd !== b.scoreUsd) return b.scoreUsd - a.scoreUsd;
  if ((a.scoreUsd != null) !== (b.scoreUsd != null)) return a.scoreUsd != null ? -1 : 1;
  if (a.scoreValue !== b.scoreValue) return b.scoreValue - a.scoreValue;
  return a.tie - b.tie;
}

function toFlows(rows: ParsedTransfer[]): Flow[] {
  const flows: Flow[] = [];
  for (const row of rows) {
    if (!row.to || !isTxHash(row.hash)) continue;
    // A token nobody prices is usually a scam airdrop, often one named "ETH" or "USDT".
    if (row.tokenAddress && row.usd == null) continue;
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
      ...(row.bitcoinDestination ? { bitcoinDestination: row.bitcoinDestination } : {}),
    });
  }
  return flows;
}

function nodeId(chain: Chain, address: string): string {
  return `${chain}:${address.toLowerCase()}`;
}

function shortAddress(value: string): string {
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
