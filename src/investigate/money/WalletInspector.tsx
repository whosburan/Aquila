"use client";

import type { JSX } from "react";
import type { Chain, Flow, Investigation, Wallet } from "@/investigate/types";
import { useSelection } from "@/investigate/selection";
import { ReviewButtons } from "@/investigate/review";
import { EmptyState, MonoAddr, RiskTag, SourceLink, shortAddr } from "@/investigate/ui";

const sans = "font-[family-name:var(--font-geist-sans)]";
const mono = "font-[family-name:var(--font-geist-mono)]";
const linkClass = `${sans} text-[13px] font-medium text-[var(--accent)] underline-offset-2 transition-colors duration-150 ease-[ease] hover:underline motion-reduce:transition-none`;

const CHAIN_NAME: Record<Chain, string> = {
  ethereum: "Ethereum",
  arbitrum: "Arbitrum",
  base: "Base",
  bitcoin: "Bitcoin",
};

const EXPLORER: Record<Chain, string> = {
  ethereum: "https://etherscan.io",
  arbitrum: "https://arbiscan.io",
  base: "https://basescan.org",
  bitcoin: "https://mempool.space",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** Naive timestamps are UTC, so displayed times do not shift with the browser zone. */
function parseTime(value: string): number {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return Date.parse(`${trimmed}T00:00:00Z`);
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(trimmed) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    return Date.parse(`${trimmed.replace(" ", "T")}Z`);
  }
  return Date.parse(trimmed);
}

function formatStamp(value: string, withTime: boolean): string {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value.trim())) return value;
  const parsed = parseTime(value);
  if (Number.isNaN(parsed)) return value;
  const date = new Date(parsed);
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = MONTHS[date.getUTCMonth()] ?? "";
  if (!withTime) return `${day} ${month} ${date.getUTCFullYear()}`;
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${day} ${month} ${hours}:${minutes}`;
}

function formatUsd(usd: number): string {
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Number.isInteger(usd) || Math.abs(usd) >= 100 ? 0 : 2,
  }).format(usd);
  return formatted.replaceAll("-", "−");
}

function findWallet(wallets: Wallet[], id: string | undefined): Wallet | undefined {
  if (!id) return undefined;
  const byId = wallets.find((wallet) => wallet.id === id);
  if (byId) return byId;
  const lower = id.toLowerCase();
  return wallets.find((wallet) => wallet.address.toLowerCase() === lower);
}

function subjectWallet(inv: Investigation): Wallet | undefined {
  const wallets = inv.wallets ?? [];
  return findWallet(wallets, inv.subjectWalletId) ?? wallets[0];
}

function kindLabel(kind: Flow["kind"]): string {
  if (kind === "bridge") return "Cross-chain swap";
  if (kind === "likely-same-owner") return "Same owner, likely";
  return "Transfer";
}

function confidenceLabel(value: number | undefined): string {
  if (value === undefined || Number.isNaN(value)) return "—";
  const percent = value <= 1 ? Math.round(value * 100) : Math.round(value);
  return `${percent}%`;
}

function partyLabel(wallet: Wallet | undefined, fallback: string): string {
  const label = wallet?.label.trim();
  if (label) return label;
  if (wallet?.address) return shortAddr(wallet.address);
  return shortAddr(fallback);
}

function amountText(flow: Flow): string {
  const amount = flow.amount.trim();
  const token = flow.token.trim();
  if (!token || amount.toUpperCase().endsWith(token.toUpperCase())) return amount;
  return `${amount} ${token}`;
}

function chainPair(from: Wallet | undefined, to: Wallet | undefined): string {
  const left = from ? CHAIN_NAME[from.chain] : "";
  const right = to ? CHAIN_NAME[to.chain] : "";
  if (left && right && left !== right) return `${left} → ${right}`;
  return left || right || "—";
}

function Fact({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-[var(--muted)]">{label}</dt>
      <dd className={`${mono} mt-0.5 text-[14px] break-words text-[var(--ink)] tabular-nums`}>{value}</dd>
    </div>
  );
}

function SuspiciousTag(): JSX.Element {
  return (
    <span className="inline-flex items-center rounded-[var(--r-control)] border border-[rgba(179,38,30,0.25)] bg-[var(--risk-bg)] px-2 py-0.5 text-[12px] font-medium leading-4 text-[var(--risk)]">
      Main trail
    </span>
  );
}

function WalletBody({ wallet }: { wallet: Wallet }): JSX.Element {
  const tags = wallet.tags ?? [];
  const sources = wallet.sources ?? [];
  return (
    <>
      <div className="flex flex-col gap-1">
        <p className={`${mono} text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase`}>Selected wallet</p>
        <p className={`${mono} mt-1 text-[17px] font-medium break-all text-[var(--ink)]`} aria-label={wallet.address}>
          <span aria-hidden="true">{shortAddr(wallet.address)}</span>
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          {wallet.label.trim() ? <span className="text-[13px] text-[var(--text-2)]">{wallet.label}</span> : null}
          <RiskTag risk={wallet.risk} />
        </p>
      </div>
      <dl className="mt-[14px] grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[var(--line)] pt-[14px]">
        <Fact label="Received" value={wallet.received} />
        <Fact label="Sent" value={wallet.sent} />
        <Fact label="Position" value={wallet.hops === 0 ? "Traced wallet" : wallet.hops < 0 ? `${-wallet.hops} before` : `${wallet.hops} after`} />
        <Fact label="First transfer here" value={formatStamp(wallet.firstSeen, false)} />
        <Fact label="Chain" value={CHAIN_NAME[wallet.chain]} />
      </dl>
      {tags.length > 0 ? (
        <ul className="mt-[14px] flex flex-wrap gap-1.5" aria-label="Tags">
          {tags.map((tag) => (
            <li
              key={tag}
              className={`${mono} rounded-[var(--r-control)] border border-[var(--line)] px-2 py-0.5 text-[11px] tracking-[0.04em] text-[var(--text-2)] uppercase`}
            >
              {tag}
            </li>
          ))}
        </ul>
      ) : null}
      {wallet.note.trim() ? (
        <p className="mt-[14px] border-t border-[var(--line)] pt-[14px] text-[13px] leading-[1.55] text-[var(--text-2)]">
          {wallet.note}
        </p>
      ) : null}
      <div className="mt-[14px] flex flex-col gap-2 border-t border-[var(--line)] pt-[14px]">
        <p className={`${mono} text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase`}>Sources</p>
        {sources.length === 0 ? (
          <EmptyState text="No source on this wallet." />
        ) : (
          <ul className="flex flex-col gap-2">
            {sources.map((source, index) => (
              <li key={`${source.kind}-${source.url}-${index}`}>
                <SourceLink source={source} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <a
        href={`${EXPLORER[wallet.chain]}/address/${wallet.address}`}
        target="_blank"
        rel="noopener noreferrer"
        className={`${linkClass} mt-[14px] border-t border-[var(--line)] pt-[14px]`}
      >
        Open on block explorer
      </a>
    </>
  );
}

function FlowBody({ inv, flow }: { inv: Investigation; flow: Flow }): JSX.Element {
  const wallets = inv.wallets ?? [];
  const from = findWallet(wallets, flow.from);
  const to = findWallet(wallets, flow.to);
  const chain = from?.chain ?? to?.chain ?? "ethereum";
  const fromAddress = from?.address ?? flow.from;
  const toAddress = to?.address ?? flow.to;
  return (
    <>
      <div className="flex flex-col gap-2">
        <p className={`${mono} text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase`}>Selected flow</p>
        <p className="flex flex-wrap items-center gap-2">
          <MonoAddr address={fromAddress} />
          <span aria-hidden="true" className="text-[13px] text-[var(--muted)]">
            →
          </span>
          <span className="sr-only">to</span>
          <MonoAddr address={toAddress} />
        </p>
        <p className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--text-2)]">
          <span>{partyLabel(from, flow.from)}</span>
          <span aria-hidden="true">→</span>
          <span className="sr-only">to</span>
          <span>{partyLabel(to, flow.to)}</span>
          {flow.suspicious ? <SuspiciousTag /> : null}
        </p>
      </div>
      <dl className="mt-[14px] grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[var(--line)] pt-[14px]">
        <Fact label="Amount" value={amountText(flow)} />
        <Fact label="USD" value={formatUsd(flow.usd)} />
        <Fact label="First transfer" value={formatStamp(flow.time, true)} />
        <Fact label="Kind" value={kindLabel(flow.kind)} />
        <Fact label="Certainty" value={flow.kind === "transfer" ? "Onchain fact" : `Guess, ${confidenceLabel(flow.confidence)} sure`} />
        <Fact label="Chain" value={chainPair(from, to)} />
      </dl>
      <div className="mt-[14px] flex flex-col gap-1 border-t border-[var(--line)] pt-[14px]">
        <p className={`${mono} text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase`}>{(flow.receipts?.length ?? 1) > 1 ? `Receipts · ${flow.receipts!.length} transactions` : "Receipt"}</p>
        {flow.receipts?.[0]?.quote ? <p className="rc-quote">{flow.receipts[0].quote}</p> : null}
        {flow.proof ? (
          <p className="rc-quote">
            {flow.proof.text}.{" "}
            <a className="underline" href={flow.proof.url} target="_blank" rel="noopener noreferrer">
              See the record
            </a>
          </p>
        ) : null}
        <ul className="rc">
          {(flow.receipts ?? []).map((receipt) => (
            <li key={receipt.hash}>
              <a href={`${EXPLORER[chain]}/tx/${receipt.hash}`} target="_blank" rel="noopener noreferrer">
                {shortAddr(receipt.hash, 6)}
              </a>
              <time dateTime={receipt.date}>{receipt.date}</time>
            </li>
          ))}
        </ul>
      </div>
      <ReviewButtons id={flow.id} status={flow.status} />
    </>
  );
}

export function WalletInspector({ inv }: { inv: Investigation }): JSX.Element {
  const { sel } = useSelection();
  const flows = inv.flows ?? [];
  const flow = sel?.kind === "flow" ? flows.find((item) => item.id === sel.id) : undefined;
  const selectedWallet = sel?.kind === "wallet" ? findWallet(inv.wallets ?? [], sel.id) : undefined;
  const wallet = flow ? undefined : (selectedWallet ?? subjectWallet(inv));

  return (
    <aside
      aria-label={flow ? "Selected flow" : "Selected wallet"}
      aria-live="polite"
      className={`${sans} flex w-[var(--panel)] max-w-full shrink-0 flex-col self-start rounded-[10px] border border-[var(--line)] bg-white p-[18px]`}
    >
      {flow ? (
        <FlowBody inv={inv} flow={flow} />
      ) : wallet ? (
        <WalletBody wallet={wallet} />
      ) : (
        <EmptyState text="No wallet in this case." />
      )}
    </aside>
  );
}

export default WalletInspector;
