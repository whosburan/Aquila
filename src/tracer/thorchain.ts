import type { CaseEdge } from "@/contracts/types";

/** THORChain's public record of what happened to a deposit. Needs no key. */
export const payoutUrl = (hash: string) =>
  `https://gateway.liquify.com/chain/thorchain_midgard/v2/actions?txid=${hash.slice(2).toUpperCase()}`;

/** How much Bitcoin THORChain says it paid to this address for this deposit, or null if it doesn't say so. */
export async function bitcoinPaid(hash: string, address: string, fetcher: typeof fetch = fetch): Promise<number | null> {
  try {
    const response = await fetcher(payoutUrl(hash), { signal: AbortSignal.timeout(7_000) });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      actions?: { status?: string; out?: { address?: string; coins?: { asset?: string; amount?: string }[] }[] }[];
    };
    const sats = (body.actions ?? [])
      .filter((action) => action.status === "success")
      .flatMap((action) => action.out ?? [])
      .filter((out) => out.address === address)
      .flatMap((out) => out.coins ?? [])
      .filter((coin) => coin.asset === "BTC.BTC")
      .reduce((sum, coin) => sum + Number(coin.amount ?? 0), 0);
    return sats > 0 ? sats / 1e8 : null;
  } catch {
    return null;
  }
}

/** Add THORChain's record to a Bitcoin swap, for its largest deposit. Returns the Bitcoin paid, or null. */
export async function confirmSwap(edge: CaseEdge, address: string, fetcher?: typeof fetch): Promise<number | null> {
  const hash = edge.evidence.find((item) => item.type === "tx")?.ref;
  const paid = hash ? await bitcoinPaid(hash, address, fetcher) : null;
  if (!hash || paid === null) return null;
  edge.evidence.push({ type: "url", ref: payoutUrl(hash), sourceType: "other" });
  edge.confidence = 0.99;
  return paid;
}
