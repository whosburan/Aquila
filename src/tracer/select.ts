import { LIMITS, type Chain } from "@/contracts/types";

const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const TX_HASH = /^0x[0-9a-f]{64}$/;

export interface Flow {
  hash: string;
  from: string;
  to: string;
  time: string;
  timeMs: number;
  chain: Chain;
  value: string;
  valueNum: number;
  token: string;
  usd?: number;
  fromIsContract: boolean;
  toIsContract: boolean;
  bitcoinDestination?: string;
}

/** Which way to follow the money from a wallet. */
export type Follow = "both" | "out" | "in";

export interface SelectedCounterparty {
  address: string;
  /** The largest transfer. */
  flow: Flow;
  /** Every transfer behind the line on the board: one direction, one token, largest first. */
  flows: Flow[];
  scoreUsd: number | null;
  scoreValue: number;
}

export function isTxHash(value: string): boolean {
  return TX_HASH.test(value);
}

/**
 * Keep transfers within ±30 days of the largest one.
 * Largest is the highest USD amount when any priced transfer exists, otherwise the highest token amount.
 */
export function flowsInWindow(flows: Flow[]): Flow[] {
  const usable = flows.filter(
    (flow) =>
      isTxHash(flow.hash) &&
      flow.valueNum > 0 &&
      Number.isFinite(flow.timeMs) &&
      flow.from !== flow.to,
  );
  if (usable.length === 0) return [];
  const anchor = usable.reduce((best, flow) => (betterAnchor(flow, best) ? flow : best));
  return usable.filter((flow) => Math.abs(flow.timeMs - anchor.timeMs) <= WINDOW_MS);
}

function betterAnchor(candidate: Flow, current: Flow): boolean {
  const candidateUsd = candidate.usd;
  const currentUsd = current.usd;
  if (candidateUsd != null && currentUsd != null && candidateUsd !== currentUsd) {
    return candidateUsd > currentUsd;
  }
  if (candidateUsd != null && currentUsd == null) return true;
  if (candidateUsd == null && currentUsd != null) return false;
  if (candidate.valueNum !== current.valueNum) return candidate.valueNum > current.valueNum;
  return candidate.timeMs < current.timeMs;
}

/**
 * Both directions unless told otherwise. Drop a counterparty under $50 when USD is known.
 * When USD is missing, drop it under 0.1% of the node's summed token amount.
 * Then keep the top 8.
 */
export function selectCounterparties(subject: string, flows: Flow[], follow: Follow = "both"): SelectedCounterparty[] {
  const subjectLc = subject.toLowerCase();
  const groups = new Map<string, Flow[]>();

  for (const flow of flowsInWindow(flows)) {
    const from = flow.from.toLowerCase();
    const to = flow.to.toLowerCase();
    let other: string | null = null;
    if (from === subjectLc && to !== subjectLc && follow !== "in") other = to;
    else if (to === subjectLc && from !== subjectLc && follow !== "out") other = from;
    if (!other) continue;
    const list = groups.get(other);
    if (list) list.push(flow);
    else groups.set(other, [flow]);
  }

  const rows: SelectedCounterparty[] = [];
  for (const [address, list] of groups) {
    const priced = list.filter((flow) => flow.usd != null);
    const scoreUsd = priced.length > 0 ? priced.reduce((sum, flow) => sum + (flow.usd ?? 0), 0) : null;
    const scoreValue = list.reduce((sum, flow) => sum + flow.valueNum, 0);
    const flow = list.reduce((best, item) => (preferFlow(item, best) ? item : best));
    const same = list
      .filter((item) => item.from === flow.from && item.token === flow.token)
      .sort((a, b) => b.valueNum - a.valueNum);
    rows.push({ address, flow, flows: same, scoreUsd, scoreValue });
  }

  const nodeValue = rows.reduce((sum, row) => sum + row.scoreValue, 0);
  const kept = rows.filter((row) => {
    if (row.scoreUsd != null) return row.scoreUsd >= LIMITS.dustUsd;
    if (nodeValue <= 0) return false;
    return row.scoreValue / nodeValue >= LIMITS.dustShare;
  });

  kept.sort((a, b) => {
    const aUsd = a.scoreUsd;
    const bUsd = b.scoreUsd;
    if (aUsd != null && bUsd != null && aUsd !== bUsd) return bUsd - aUsd;
    if (aUsd != null && bUsd == null) return -1;
    if (aUsd == null && bUsd != null) return 1;
    if (a.scoreValue !== b.scoreValue) return b.scoreValue - a.scoreValue;
    return a.address.localeCompare(b.address);
  });

  return kept.slice(0, LIMITS.topFlows);
}

function preferFlow(candidate: Flow, current: Flow): boolean {
  const candidateUsd = candidate.usd;
  const currentUsd = current.usd;
  if (candidateUsd != null && currentUsd != null && candidateUsd !== currentUsd) {
    return candidateUsd > currentUsd;
  }
  if (candidateUsd != null && currentUsd == null) return true;
  if (candidateUsd == null && currentUsd != null) return false;
  return candidate.valueNum > current.valueNum;
}
