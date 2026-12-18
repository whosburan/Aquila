import type { Metadata } from "next";
import Link from "next/link";
import { NewTraceCard } from "@/board/NewTraceCard";
import { TraceBox } from "@/board/startTrace";
import { InvestigateShell } from "@/investigate/InvestigateShell";
import demo from "../../../../data/demo/case.json";

export const metadata: Metadata = { title: "Aquila – New trace" };

const INPUT = "new-trace-address";

// Counted from the saved case, so the card can't drift from what the case shows.
const addresses = (demo.nodes as { address?: string }[]).filter((node) => node.address).length;
const intoBitcoin = Math.max(
  ...(demo.edges as { kind: string; to: string; amount?: { usd?: number } }[])
    .filter((edge) => edge.kind === "inference" && edge.to.startsWith("bitcoin:"))
    .map((edge) => edge.amount?.usd ?? 0),
);

export default async function NewTrace({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim() ?? "";
  return (
    <InvestigateShell>
      <div className="tb-page-body">
        <h1>New trace</h1>
        <p>
          Paste a wallet address. Aquila follows its largest transfers two steps on Ethereum and Arbitrum, names known
          addresses, and looks for public reporting. It takes about a minute.
        </p>
        <TraceBox variant="page" defaultValue={query} inputId={INPUT} />
        <div className="tb-cards">
          <Link href="/app/case/demo" className="tb-card tb-card-demo">
            <span className="tb-card-tag">Demo case</span>
            <strong>The Bybit hack, followed into Bitcoin</strong>
            <span>
              In February 2025, hackers stole about $1.5 billion from the exchange Bybit. This case starts at a wallet on
              the FBI&apos;s list and follows ${(intoBitcoin / 1e6).toFixed(1)} million through THORChain to a Bitcoin address.
            </span>
            <span className="tb-card-end">
              {addresses} addresses, {demo.edges.length} links
              <span aria-hidden="true">Open →</span>
            </span>
          </Link>
          <NewTraceCard inputId={INPUT} />
        </div>
      </div>
    </InvestigateShell>
  );
}
