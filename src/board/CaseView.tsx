"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { isHighRisk, shortAddr, type CaseView, type Selection } from "@/board/caseState";
import { useCase } from "@/board/useCase";
import FlowBoard from "@/board/FlowBoard";
import DetailPanel from "@/board/DetailPanel";
import { MentionsTable, NotesView, TransactionsTable } from "@/board/Tables";

const TABS = [
  ["overview", "Overview"],
  ["transactions", "Transactions"],
  ["mentions", "Mentions"],
  ["notes", "Notes"],
] as const;

type Tab = (typeof TABS)[number][0];

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent,#5B6068)]";

function tabFromHash(hash: string): Tab | null {
  const name = hash.replace(/^#/, "");
  for (const [id] of TABS) {
    if (id === name) return id;
  }
  return null;
}

function RiskTag({ high }: { high: boolean }) {
  const tone = high
    ? "border-[color:rgba(179,38,30,0.25)] bg-[var(--risk-bg,#FCEEEC)] text-[var(--risk,#B3261E)]"
    : "border-[color:var(--line,#EAEAEA)] bg-white text-[var(--text-2,#4D4D4D)]";
  return (
    <span
      className={`inline-flex items-center rounded-[var(--r-control,6px)] border px-2 py-0.5 font-[family-name:var(--font-geist-mono)] text-[11px] font-medium tracking-[0.06em] uppercase ${tone}`}
    >
      {high ? "High" : "Low"}
    </span>
  );
}

function StatusPill({ status }: { status: CaseView["status"] }) {
  const label = {
    loading: "Loading",
    live: "Live",
    done: "Done",
    error: "Error",
  }[status];
  const tone =
    status === "error"
      ? "border-[color:rgba(179,38,30,0.25)] bg-[var(--risk-bg,#FCEEEC)] text-[var(--risk,#B3261E)]"
      : status === "live"
        ? "border-[color:var(--line,#EAEAEA)] bg-white text-[var(--accent,#5B6068)]"
        : status === "done"
          ? "border-[color:var(--line,#EAEAEA)] bg-[var(--surface,#FAFAFA)] text-[var(--ink,#0A0A0A)]"
          : "border-[color:var(--line,#EAEAEA)] bg-white text-[var(--muted,#666666)]";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 font-[family-name:var(--font-geist-mono)] text-[11px] font-medium ${tone}`}
    >
      {label}
    </span>
  );
}

export default function CaseView({ id }: { id: string }) {
  const data = useCase(id);
  const [selection, setSelection] = useState<Selection>(null);
  const [tab, setTab] = useState<Tab>("overview");

  useEffect(() => {
    function sync() {
      const next = tabFromHash(window.location.hash);
      if (next) setTab(next);
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  function selectTab(next: Tab) {
    setTab(next);
    const hash = `#${next}`;
    if (window.location.hash !== hash) {
      window.history.replaceState(null, "", hash);
    }
  }

  function onTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const index = TABS.findIndex(([tabId]) => tabId === tab);
    let next: Tab | null = null;
    if (event.key === "ArrowRight") next = TABS[(index + 1) % TABS.length][0];
    else if (event.key === "ArrowLeft") next = TABS[(index - 1 + TABS.length) % TABS.length][0];
    else if (event.key === "Home") next = TABS[0][0];
    else if (event.key === "End") next = TABS[TABS.length - 1][0];
    if (!next) return;
    event.preventDefault();
    selectTab(next);
    document.getElementById(next)?.focus();
  }

  const nodes = data.nodes ?? [];
  const edges = data.edges ?? [];
  const openEdges = edges.filter((edge) => edge.status !== "rejected");
  const high = nodes.some((node) => isHighRisk(node));
  const apiCalls = data.stats?.apiCalls ?? data.apiCalls ?? 0;
  const stats = [
    ["Nodes", nodes.length],
    ["Transfers", openEdges.filter((edge) => edge.kind === "transfer").length],
    ["Claims", openEdges.filter((edge) => edge.kind === "claim").length],
    ["Guesses", openEdges.filter((edge) => edge.kind === "inference").length],
    ["API calls", apiCalls],
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.03em] text-[var(--ink,#0A0A0A)]">
          Case <span className="break-all">{id}</span>
          {" · "}
          <span className="font-[family-name:var(--font-geist-mono)] font-normal tracking-normal">
            {shortAddr(data.seed?.address)}
          </span>
        </h1>
        <RiskTag high={high} />
        <StatusPill status={data.status} />
      </div>

      <dl className="m-0 grid grid-cols-3 overflow-hidden rounded-[var(--r-card,8px)] border border-[color:var(--line,#EAEAEA)] min-[900px]:grid-cols-5">
        {stats.map(([label, value]) => (
          <div
            key={label}
            className="border-l border-[color:var(--line,#EAEAEA)] px-4 py-[14px] first:border-l-0 max-[899px]:[&:nth-child(3n+1)]:border-l-0 max-[899px]:[&:nth-child(n+4)]:border-t"
          >
            <dt className="font-[family-name:var(--font-geist-mono)] text-[11px] font-medium tracking-[0.06em] text-[var(--muted,#666666)] uppercase">
              {label}
            </dt>
            <dd className="m-0 mt-1 font-[family-name:var(--font-geist-mono)] text-[20px] font-medium tracking-[-0.02em] text-[var(--ink,#0A0A0A)] tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      {data.error ? (
        <p
          role="status"
          className="rounded-[var(--r-control,6px)] border border-[color:var(--line,#EAEAEA)] bg-[var(--surface,#FAFAFA)] px-3 py-2 text-[13px] leading-normal text-[var(--text-2,#4D4D4D)]"
        >
          {data.error}
        </p>
      ) : null}

      <div
        role="tablist"
        aria-label="Case"
        onKeyDown={onTabKey}
        className="flex h-10 items-end gap-5 border-b border-[color:var(--line,#EAEAEA)]"
      >
        {TABS.map(([tabId, label]) => {
          const selected = tab === tabId;
          return (
            <button
              key={tabId}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`panel-${tabId}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => selectTab(tabId)}
              className={[
                "-mb-px h-10 border-b-2 text-[14px] transition-colors duration-150 motion-reduce:transition-none",
                FOCUS,
                selected
                  ? "border-[var(--ink,#0A0A0A)] font-medium text-[var(--ink,#0A0A0A)]"
                  : "border-transparent text-[var(--muted,#666666)] hover:text-[var(--ink,#0A0A0A)]",
              ].join(" ")}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div
        id="panel-overview"
        role="tabpanel"
        aria-labelledby="overview"
        hidden={tab !== "overview"}
        className="flex flex-col gap-4 min-[1200px]:flex-row"
      >
        {tab === "overview" ? (
          <>
            <div className="h-[480px] min-w-0 max-[899px]:overflow-x-auto min-[1200px]:flex-[999_1_520px]">
              <div className="h-full max-[899px]:min-w-[820px] [&>*]:h-full">
                <FlowBoard data={data} selection={selection} onSelect={setSelection} />
              </div>
            </div>
            <div className="min-w-0 min-[1200px]:flex-[1_1_280px] min-[1200px]:[&>*]:h-full">
              <DetailPanel data={data} selection={selection} caseId={id} />
            </div>
          </>
        ) : null}
      </div>

      <div
        id="panel-transactions"
        role="tabpanel"
        aria-labelledby="transactions"
        hidden={tab !== "transactions"}
        className="max-[899px]:overflow-x-auto"
      >
        <TransactionsTable data={data} selection={selection} onSelect={setSelection} />
      </div>

      <div
        id="panel-mentions"
        role="tabpanel"
        aria-labelledby="mentions"
        hidden={tab !== "mentions"}
        className="max-[899px]:overflow-x-auto"
      >
        <MentionsTable data={data} selection={selection} onSelect={setSelection} />
      </div>

      <div id="panel-notes" role="tabpanel" aria-labelledby="notes" hidden={tab !== "notes"}>
        <NotesView data={data} />
      </div>
    </div>
  );
}
