import type { Flow } from "@/tracer/select";

const WINDOW_MINUTES = 60;
const AMOUNT_BAND = 0.02;

export interface BridgeMatch {
  flow: Flow;
  sameAddress: boolean;
  confidence: number;
  amountDeltaRatio: number;
}

/**
 * Same-address arrivals score higher than a fresh address.
 * Exact amount and time land at 1. A match on the 2% / 60 minute edge stays above 0.
 */
export function bridgeConfidence(input: {
  amountDeltaRatio: number;
  minutes: number;
  sameAddress: boolean;
}): number {
  const amountScore = 1 - Math.min(Math.max(input.amountDeltaRatio, 0) / AMOUNT_BAND, 1);
  const timeScore = 1 - Math.min(Math.max(input.minutes, 0) / WINDOW_MINUTES, 1);
  const quality = 0.6 * amountScore + 0.4 * timeScore;
  const score = input.sameAddress ? 0.7 + 0.3 * quality : 0.45 + 0.4 * quality;
  return Math.round(Math.min(1, Math.max(0, score)) * 100) / 100;
}

export function bestBridgeMatch(input: {
  source: Flow;
  sender: string;
  candidates: Flow[];
}): BridgeMatch | null {
  const sender = input.sender.toLowerCase();
  const matches: BridgeMatch[] = [];

  for (const flow of input.candidates) {
    if (flow.chain === input.source.chain) continue;
    if (flow.hash === input.source.hash) continue;
    const minutes = Math.abs(flow.timeMs - input.source.timeMs) / 60_000;
    if (minutes > WINDOW_MINUTES) continue;
    const ratio = amountRatio(input.source, flow);
    if (ratio == null) continue;
    const sameAddress = flow.to.toLowerCase() === sender;
    matches.push({
      flow,
      sameAddress,
      amountDeltaRatio: ratio,
      confidence: bridgeConfidence({ amountDeltaRatio: ratio, minutes, sameAddress }),
    });
  }

  matches.sort((a, b) => {
    if (a.sameAddress !== b.sameAddress) return a.sameAddress ? -1 : 1;
    if (a.confidence !== b.confidence) return b.confidence - a.confidence;
    return a.flow.hash.localeCompare(b.flow.hash);
  });

  return matches[0] ?? null;
}

function amountRatio(source: Flow, dest: Flow): number | null {
  if (source.usd != null && dest.usd != null && source.usd > 0 && dest.usd > 0) {
    const ratio = Math.abs(dest.usd - source.usd) / source.usd;
    return ratio <= AMOUNT_BAND ? ratio : null;
  }
  if (source.token.toLowerCase() === dest.token.toLowerCase() && source.valueNum > 0) {
    const ratio = Math.abs(dest.valueNum - source.valueNum) / source.valueNum;
    return ratio <= AMOUNT_BAND ? ratio : null;
  }
  return null;
}
