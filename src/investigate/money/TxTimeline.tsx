"use client";

import { Fragment, type JSX } from "react";
import type { Chain, Flow, Investigation, Wallet } from "@/investigate/types";
import { useSelection } from "@/investigate/selection";
import { EmptyState, Panel, shortAddr } from "@/investigate/ui";

const sans = "font-[family-name:var(--font-geist-sans)]";
const mono = "font-[family-name:var(--font-geist-mono)]";

const CHAINS: Chain[] = ["ethereum", "arbitrum", "base", "bitcoin"];
const CHAIN_SHORT: Record<Chain, string> = {
  ethereum: "ETH",
  arbitrum: "ARB",
  base: "BASE",
  bitcoin: "BTC",
};

const DAY = 86_400_000;

/** The axis covers the case's own dates, in whole UTC days, with at most 7 marks. */
function axisOf(flows: Flow[]): { start: number; end: number; marks: number[] } {
  const times = flows.map((flow) => parseTime(flow.time)).filter((time) => !Number.isNaN(time));
  if (times.length === 0) return { start: 0, end: DAY, marks: [] };
  const start = Math.floor(Math.min(...times) / DAY) * DAY;
  const end = Math.max(start + DAY, Math.ceil((Math.max(...times) + 1) / DAY) * DAY);
  const step = Math.max(1, Math.ceil((end - start) / DAY / 6)) * DAY;
  const marks: number[] = [];
  for (let at = start; at <= end; at += step) marks.push(at);
  return { start, end, marks };
}

const dayLabel = (time: number) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(time);

/** Naive timestamps are UTC, so the axis does not shift with the browser zone. */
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

function formatUsd(usd: number): string {
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Number.isInteger(usd) || Math.abs(usd) >= 100 ? 0 : 2,
  }).format(usd);
  return formatted.replaceAll("-", "−");
}

function findWallet(wallets: Wallet[], id: string): Wallet | undefined {
  const byId = wallets.find((wallet) => wallet.id === id);
  if (byId) return byId;
  const lower = id.toLowerCase();
  return wallets.find((wallet) => wallet.address.toLowerCase() === lower);
}

function sourceChain(wallets: Wallet[], flow: Flow): Chain | undefined {
  return findWallet(wallets, flow.from)?.chain ?? findWallet(wallets, flow.to)?.chain;
}

type Axis = ReturnType<typeof axisOf>;

function timeFraction(value: string, axis: Axis): number {
  const parsed = parseTime(value);
  if (Number.isNaN(parsed)) return 0.5;
  return Math.min(1, Math.max(0, (parsed - axis.start) / (axis.end - axis.start)));
}

function centerPercent(fraction: number): number {
  return 6 + fraction * 88;
}

function dotSize(usd: number, maxUsd: number): number {
  const scale = Math.sqrt(Math.max(usd, 0) / Math.max(maxUsd, 1));
  return Math.round(8 + scale * 8);
}

function kindLabel(kind: Flow["kind"]): string {
  if (kind === "bridge") return "Cross-chain swap";
  if (kind === "likely-same-owner") return "Same owner, likely";
  return "Transfer";
}

function layoutRow(flows: Flow[], axis: Axis): Array<{ flow: Flow; fraction: number; dy: number }> {
  const ordered = flows
    .map((flow) => ({ flow, fraction: timeFraction(flow.time, axis) }))
    .sort((a, b) => a.fraction - b.fraction || a.flow.id.localeCompare(b.flow.id));
  let previous = -1;
  let slot = 0;
  return ordered.map((item) => {
    if (previous >= 0 && item.fraction - previous < 0.03) slot = (slot + 1) % 3;
    else slot = 0;
    previous = item.fraction;
    const dy = slot === 0 ? 0 : slot === 1 ? -8 : 8;
    return { flow: item.flow, fraction: item.fraction, dy };
  });
}

export function TxTimeline({ inv }: { inv: Investigation }): JSX.Element {
  const { sel, setSel } = useSelection();
  const wallets = inv.wallets ?? [];
  const flows = inv.flows ?? [];
  const maxUsd = flows.reduce((max, flow) => Math.max(max, flow.usd), 0);
  const axis = axisOf(flows);
  // A lane only for chains this case touches.
  const chains = CHAINS.filter((chain) => flows.some((flow) => sourceChain(wallets, flow) === chain));

  return (
    <Panel title="Timeline" count={flows.length}>
      {flows.length === 0 ? (
        <EmptyState text="No transactions in this case." />
      ) : (
        <div className={`${sans} -m-4 overflow-x-auto p-4`}>
          <div className="min-w-[560px]">
            <div
              role="group"
              aria-label={`Timeline from ${dayLabel(axis.start)} to ${dayLabel(axis.end)} ${new Date(axis.end).getUTCFullYear()}`}
              className="relative"
              style={{ height: 34 + chains.length * 64 }}
            >
              <p className="sr-only">
                Each dot is one flow. Red dots are on the main trail. Dot size follows the USD value. Choose a dot to inspect
                that flow.
              </p>
              <div className="pointer-events-none absolute top-0 right-0 bottom-[22px] left-[52px]">
                <svg
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  {chains.map((chain, index) => (
                    <line
                      key={chain}
                      x1="0"
                      x2="100"
                      y1={(index + 0.5) * (100 / chains.length)}
                      y2={(index + 0.5) * (100 / chains.length)}
                      stroke="var(--line)"
                      strokeWidth="1"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                  {axis.marks.map((day) => {
                    const x = centerPercent((day - axis.start) / (axis.end - axis.start));
                    return (
                      <line
                        key={day}
                        x1={x}
                        x2={x}
                        y1="0"
                        y2="100"
                        stroke="var(--line)"
                        strokeWidth="1"
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}
                </svg>
              </div>
              <div className="relative grid h-full grid-cols-[52px_minmax(0,1fr)]"
                style={{ gridTemplateRows: `repeat(${chains.length}, 1fr) 22px` }}>
                {chains.map((chain) => {
                  const row = layoutRow(flows.filter((flow) => sourceChain(wallets, flow) === chain), axis);
                  return (
                    <Fragment key={chain}>
                      <div
                        className={`${mono} flex items-center pr-2 text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase`}
                      >
                        {CHAIN_SHORT[chain]}
                      </div>
                      <div className="relative">
                        {row.map(({ flow, fraction, dy }) => {
                          const from = findWallet(wallets, flow.from);
                          const to = findWallet(wallets, flow.to);
                          const selected = sel?.kind === "flow" && sel.id === flow.id;
                          const size = dotSize(flow.usd, maxUsd);
                          const tipBelow = chain === "ethereum";
                          const align =
                            fraction < 0.18 ? "left-0" : fraction > 0.82 ? "right-0" : "left-1/2 -translate-x-1/2";
                          const fromText = shortAddr(from?.address ?? flow.from);
                          const toText = shortAddr(to?.address ?? flow.to);
                          return (
                            <button
                              key={flow.id}
                              type="button"
                              aria-pressed={selected}
                              aria-describedby={`flow-tip-${flow.id}`}
                              aria-label={`${flow.suspicious ? "Main trail" : kindLabel(flow.kind)}, ${flow.amount} ${flow.token}, ${formatUsd(flow.usd)}, ${formatStamp(flow.time)}, ${fromText} to ${toText}`}
                              onClick={() => setSel({ kind: "flow", id: flow.id })}
                              className={`group absolute z-[1] cursor-pointer rounded-full bg-transparent hover:z-20 focus-visible:z-20 ${
                                selected ? "z-[2]" : ""
                              }`}
                              style={{
                                width: 24,
                                height: 24,
                                left: `calc(${centerPercent(fraction)}% - 12px)`,
                                top: `calc(50% - 12px + ${dy}px)`,
                              }}
                            >
                              <span
                                aria-hidden="true"
                                className="absolute top-1/2 left-1/2 block -translate-x-1/2 -translate-y-1/2 rounded-full"
                                style={{
                                  width: size,
                                  height: size,
                                  background: flow.suspicious ? "var(--risk)" : "var(--accent)",
                                  boxShadow: selected
                                    ? flow.suspicious
                                      ? "0 0 0 3px rgba(179, 38, 30, 0.18)"
                                      : "0 0 0 3px rgba(91, 96, 104, 0.22)"
                                    : undefined,
                                }}
                              />
                              <span
                                id={`flow-tip-${flow.id}`}
                                role="tooltip"
                                className={`pointer-events-none absolute z-20 hidden w-max max-w-[240px] rounded-[var(--r-control)] border border-[var(--line)] bg-white px-2 py-1.5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] group-hover:block group-focus-visible:block ${align} ${
                                  tipBelow ? "top-full mt-1.5" : "bottom-full mb-1.5"
                                }`}
                              >
                                <span className={`${mono} block text-[12px] text-[var(--ink)] tabular-nums`}>
                                  {flow.amount} {flow.token} · {formatUsd(flow.usd)}
                                </span>
                                <span className={`${mono} block text-[11px] text-[var(--muted)]`}>
                                  {formatStamp(flow.time)}
                                </span>
                                <span className="block text-[12px] text-[var(--text-2)]">
                                  {fromText} → {toText}
                                </span>
                                <span
                                  className={`block text-[12px] ${flow.suspicious ? "font-medium text-[var(--risk)]" : "text-[var(--text-2)]"}`}
                                >
                                  {flow.suspicious ? "Main trail" : kindLabel(flow.kind)}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </Fragment>
                  );
                })}
                <div />
                <div className="relative border-t border-[var(--line)]">
                  {axis.marks.map((day) => (
                    <span
                      key={day}
                      className={`${mono} absolute top-1 -translate-x-1/2 text-[11px] tracking-[0.04em] text-[var(--muted)]`}
                      style={{ left: `${centerPercent((day - axis.start) / (axis.end - axis.start))}%` }}
                    >
                      {dayLabel(day)}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[var(--text-2)]" aria-label="Timeline key">
              <li className="inline-flex items-center gap-2">
                <span className="inline-block size-2 rounded-full bg-[var(--risk)]" aria-hidden="true" />
                Main trail
              </li>
              <li className="inline-flex items-center gap-2">
                <span className="inline-block size-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                Other transfers
              </li>
              <li className="text-[var(--muted)]">Dot size follows the USD value.</li>
            </ul>
          </div>
        </div>
      )}
    </Panel>
  );
}

export default TxTimeline;
