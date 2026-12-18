import type { Metadata } from "next";
import { TraceBox } from "@/board/startTrace";
import { InvestigateShell } from "@/investigate/InvestigateShell";

export const metadata: Metadata = { title: "Aquila – New trace" };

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
        <TraceBox variant="page" defaultValue={query} />
      </div>
    </InvestigateShell>
  );
}
