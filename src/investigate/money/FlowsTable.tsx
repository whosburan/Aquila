"use client";

import { useState, type JSX } from "react";
import type { Chain, Flow, Investigation, Wallet } from "@/investigate/types";
import { useSelection } from "@/investigate/selection";
import { EmptyState, MonoAddr, Panel, shortAddr } from "@/investigate/ui";

const sans = "font-[family-name:var(--font-geist-sans)]";
const mono = "font-[family-name:var(--font-geist-mono)]";

const CHAIN_SHORT: Record<Chain, string> = {
  ethereum: "ETH",
  arbitrum: "ARB",
  base: "BASE",
  bitcoin: "BTC",
};

const EXPLORER: Record<Chain, string> = {
  ethereum: "https://etherscan.io",
  arbitrum: "https://arbiscan.io",
  base: "https://basescan.org",
  bitcoin: "https://mempool.space",
};

type SortKey = "time" | "amount";
type SortDir = "asc" | "desc";

/** Naive timestamps are UTC, so sort order does not shift with the browser zone. */
function parseTime(value: string): number {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return Date.parse(`${trimmed}T00:00:00Z`);
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(trimmed) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    return Date.parse(`${trimmed.replace(" ", "T")}Z`);
  }
  return Date.parse(trimmed);
}

function formatStamp(value: string): string {
  const parsed = parseTime(value);
  if (Number.isNaN(parsed)) return value;
  const date = new Date(parsed);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = String(date.getUTCDate()).padStart(2, "0");
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${day} ${months[date.getUTCMonth()]} ${hours}:${minutes}`;
}

function findWallet(wallets: Wallet[], id: string): Wallet | undefined {
  const byId = wallets.find((wallet) => wallet.id === id);
  if (byId) return byId;
  const lower = id.toLowerCase();
  return wallets.find((wallet) => wallet.address.toLowerCase() === lower);
}

function chainLabel(from: Wallet | undefined, to: Wallet | undefined): string {
  const left = from ? CHAIN_SHORT[from.chain] : "";
  const right = to ? CHAIN_SHORT[to.chain] : "";
  if (left && right && left !== right) return `${left} → ${right}`;
  return left || right || "—";
}

function amountText(flow: Flow): string {
  const amount = flow.amount.trim();
  const token = flow.token.trim();
  if (!token || amount.toUpperCase().endsWith(token.toUpperCase())) return amount;
  return `${amount} ${token}`;
}

function headerLabel(align: "left" | "right"): string {
  return `${mono} h-9 px-4 text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase ${
    align === "right" ? "text-right" : "text-left"
  }`;
}

function Flag({ flow }: { flow: Flow }): JSX.Element {
  if (flow.suspicious) {
    return (
      <span className="inline-flex items-center rounded-[var(--r-control)] border border-[rgba(179,38,30,0.25)] bg-[var(--risk-bg)] px-2 py-0.5 text-[12px] font-medium leading-4 whitespace-nowrap text-[var(--risk)]">
        Main trail
      </span>
    );
  }
  if (flow.kind === "bridge") {
    return (
      <span className="inline-flex items-center rounded-[var(--r-control)] border border-[var(--line)] bg-[#F2F3F4] px-2 py-0.5 text-[12px] font-medium leading-4 whitespace-nowrap text-[var(--accent)]">
        Bridge
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-[var(--r-control)] border border-[var(--line)] bg-white px-2 py-0.5 text-[12px] font-medium leading-4 whitespace-nowrap text-[var(--text-2)]">
      None
    </span>
  );
}

function SortHeader({
  label,
  sortKey,
  sort,
  align,
  onSort,
}: {
  label: string;
  sortKey: SortKey;
  sort: { key: SortKey; dir: SortDir };
  align: "left" | "right";
  onSort: (key: SortKey) => void;
}): JSX.Element {
  const active = sort.key === sortKey;
  const direction = sort.dir === "asc" ? "ascending" : "descending";
  return (
    <th scope="col" aria-sort={active ? direction : "none"} className={headerLabel(align)}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        aria-label={active ? `Sort by ${label.toLowerCase()}, currently ${direction}` : `Sort by ${label.toLowerCase()}`}
        className={`${mono} inline-flex h-9 items-center gap-1 bg-transparent text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase transition-colors duration-150 ease-[ease] hover:text-[var(--ink)] motion-reduce:transition-none ${
          align === "right" ? "ml-auto" : ""
        }`}
      >
        {label}
        <span aria-hidden="true">{active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}</span>
      </button>
    </th>
  );
}

export function FlowsTable({ inv }: { inv: Investigation }): JSX.Element {
  const { sel, setSel } = useSelection();
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "amount", dir: "desc" });
  const wallets = inv.wallets ?? [];
  const flows = inv.flows ?? [];

  function toggleSort(key: SortKey) {
    setSort((current) => {
      if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
      return { key, dir: key === "amount" ? "desc" : "asc" };
    });
  }

  const rows = flows.slice().sort((a, b) => {
    const sign = sort.dir === "asc" ? 1 : -1;
    if (sort.key === "amount" && a.usd !== b.usd) return (a.usd - b.usd) * sign;
    const byTime = parseTime(a.time) - parseTime(b.time);
    if (!Number.isNaN(byTime) && byTime !== 0) return byTime * sign;
    return a.id.localeCompare(b.id) * sign;
  });

  return (
    <Panel title="Transactions" count={rows.length}>
      <div className={`${sans} -m-4 overflow-x-auto`}>
        <table className="w-full min-w-[880px] border-collapse text-left">
          <caption className="sr-only">Transactions</caption>
          <thead className="bg-[var(--surface)]">
            <tr>
              <SortHeader label="Time" sortKey="time" sort={sort} align="left" onSort={toggleSort} />
              <th scope="col" className={headerLabel("left")}>
                From
              </th>
              <th scope="col" className={headerLabel("left")}>
                To
              </th>
              <SortHeader label="Amount" sortKey="amount" sort={sort} align="right" onSort={toggleSort} />
              <th scope="col" className={headerLabel("left")}>
                Chain
              </th>
              <th scope="col" className={headerLabel("left")}>
                Flag
              </th>
              <th scope="col" className={headerLabel("left")}>
                Tx
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-4">
                  <EmptyState text="No transactions in this case." />
                </td>
              </tr>
            ) : (
              rows.map((flow) => {
                const from = findWallet(wallets, flow.from);
                const to = findWallet(wallets, flow.to);
                const selected = sel?.kind === "flow" && sel.id === flow.id;
                const chain = from?.chain ?? to?.chain ?? "ethereum";
                return (
                  <tr
                    key={flow.id}
                    aria-selected={selected}
                    onClick={() => setSel({ kind: "flow", id: flow.id })}
                    className={`h-11 cursor-pointer border-t border-[var(--line)] text-[13px] text-[var(--ink)] transition-colors duration-150 ease-[ease] motion-reduce:transition-none ${
                      selected ? "bg-[#F4F5F6]" : "hover:bg-[var(--surface)]"
                    }`}
                  >
                    <td className="px-4 whitespace-nowrap">
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSel({ kind: "flow", id: flow.id })}
                        className={`${mono} bg-transparent text-left text-[13px] text-[var(--ink)]`}
                      >
                        {formatStamp(flow.time)}
                      </button>
                    </td>
                    <td className="px-4 whitespace-nowrap">
                      <MonoAddr address={from?.address ?? flow.from} />
                    </td>
                    <td className="px-4 whitespace-nowrap">
                      <MonoAddr address={to?.address ?? flow.to} />
                    </td>
                    <td className={`${mono} px-4 text-right whitespace-nowrap tabular-nums`}>{amountText(flow)}</td>
                    <td className={`${mono} px-4 whitespace-nowrap`}>{chainLabel(from, to)}</td>
                    <td className="px-4 whitespace-nowrap">
                      <Flag flow={flow} />
                    </td>
                    <td className="px-4 whitespace-nowrap">
                      {flow.hash ? (
                        <a
                          href={`${EXPLORER[chain]}/tx/${flow.hash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Transaction ${flow.hash} on the block explorer`}
                          className={`${mono} text-[13px] text-[var(--accent)] underline-offset-2 transition-colors duration-150 ease-[ease] hover:underline motion-reduce:transition-none`}
                        >
                          {shortAddr(flow.hash)}
                        </a>
                      ) : (
                        <span className="text-[var(--muted)]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export default FlowsTable;
