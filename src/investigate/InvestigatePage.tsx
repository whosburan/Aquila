"use client";

import { postAction } from "@/board/actions";
import { TraceBox } from "@/board/startTrace";
import { useCase } from "@/board/useCase";
import { caseToInvestigation } from "@/investigate/fromCase";
import { AgentFeed } from "@/investigate/AgentFeed";
import { InvestigateShell } from "@/investigate/InvestigateShell";
import NotesTab from "@/investigate/NotesTab";
import { ProgressCard, useProgress } from "@/investigate/ProgressCard";
import { saveTrace } from "@/investigate/savedTraces";
import { useStable } from "@/investigate/stable";
import { ReviewProvider, type Decision } from "@/investigate/review";
import { SelectionProvider } from "@/investigate/selection";
import type { Investigation } from "@/investigate/types";
import { MonoAddr, RiskTag } from "@/investigate/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import "@/investigate/live.css";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";

const PAGE_CSS = `
.inv-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
}
.inv-case {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.inv-case-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}
.inv-title {
  margin: 0;
  color: #0a0a0a;
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1.2;
}
.inv-title-addr > span > span {
  color: #0a0a0a;
  font-family: var(--font-mono), "Geist Mono", ui-monospace, monospace;
  font-size: 24px;
  font-weight: 500;
  letter-spacing: 0;
  line-height: 1.2;
}
.inv-kind {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 1px solid #eaeaea;
  border-radius: 6px;
  background: #ffffff;
  color: #4d4d4d;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  white-space: nowrap;
}
.inv-summary {
  margin: 0;
  max-width: 78ch;
  color: #4d4d4d;
  font-size: 15px;
  line-height: 1.6;
}
.inv-stats {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  margin: 0;
  overflow: hidden;
  border: 1px solid #eaeaea;
  border-radius: 8px;
}
.inv-stats > div {
  min-width: 0;
  padding: 14px 16px;
}
.inv-stats > div + div {
  border-left: 1px solid #eaeaea;
}
.inv-stats dt,
.inv-stats dd {
  margin: 0;
}
.inv-stats dt {
  color: #666666;
  font-family: var(--font-mono), "Geist Mono", ui-monospace, monospace;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.06em;
  line-height: 1.3;
  text-transform: uppercase;
}
.inv-stats dd {
  margin-top: 6px;
  color: #0a0a0a;
  font-family: var(--font-mono), "Geist Mono", ui-monospace, monospace;
  font-size: 20px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.inv-tabs-block {
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
}
.inv-tablist {
  display: flex;
  gap: 20px;
  border-bottom: 1px solid #eaeaea;
}
.inv-tab {
  display: inline-flex;
  align-items: center;
  height: 40px;
  margin: 0 0 -1px;
  padding: 0;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: #666666;
  font-family: inherit;
  font-size: 14px;
  font-weight: 400;
  line-height: 1;
  cursor: pointer;
}
.inv-tab:hover {
  color: #0a0a0a;
}
.inv-tab[aria-selected="true"] {
  color: #0a0a0a;
  font-weight: 500;
  border-bottom-color: #0a0a0a;
}
.inv-panel {
  min-width: 0;
}
.inv-money-stack {
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
}
.inv-money {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 24px;
}
.inv-money-main {
  display: flex;
  flex-direction: column;
  gap: 24px;
  flex: 999 1 520px;
  min-width: 0;
}
.inv-money-side {
  flex: 1 1 280px;
  width: 340px;
  max-width: 340px;
  min-width: 0;
}
.inv-loading {
  margin: 0;
  color: #666666;
  font-size: 13px;
}
@media (prefers-reduced-motion: no-preference) {
  .inv-tab {
    transition: color 150ms ease, border-color 150ms ease;
  }
}
@media (max-width: 1199px) {
  .inv-money {
    flex-direction: column;
  }
  .inv-money-main,
  .inv-money-side {
    flex: none;
    width: 100%;
    max-width: none;
  }
}
@media (max-width: 899px) {
  .inv-stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .inv-stats > div + div {
    border-top: 0;
    border-left: 0;
  }
  .inv-stats > div:nth-child(3n + 2),
  .inv-stats > div:nth-child(3n + 3) {
    border-left: 1px solid #eaeaea;
  }
  .inv-stats > div:nth-child(n + 4) {
    border-top: 1px solid #eaeaea;
  }
}
.inv-live { padding: 10px 14px; border: 1px solid #eaeaea; border-radius: 8px; font-size: 14px; line-height: 1.45; }
.inv-live.is-error { margin: 0; border-color: rgba(179, 38, 30, 0.25); background: #fceeec; color: #b3261e; }
.inv-listed { margin: 0; color: #666; font-size: 13px; line-height: 1.5; }
.inv-listed a { color: #0a0a0a; text-underline-offset: 2px; }
.inv-empty { padding: 72px 24px; border: 1px dashed #d4d4d4; border-radius: 10px; text-align: center; }
.inv-empty h2 { margin: 0 0 6px; font-size: 16px; font-weight: 600; }
.inv-empty p { margin: 0 auto; max-width: 52ch; color: #666; font-size: 14px; line-height: 1.55; }
.inv-foot { padding-top: 16px; border-top: 1px solid #eaeaea; color: #666; font-size: 12px; line-height: 1.5; }
.rv { margin-top: 14px; padding-top: 14px; border-top: 1px solid #eaeaea; }
.rv-status { margin: 0 0 8px; color: #666; font-size: 12px; }
.rv-row { display: flex; gap: 8px; }
.rv-row button { flex: 1; height: 34px; border: 1px solid #d4d4d4; border-radius: 6px; background: #fff; color: #0a0a0a; font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; }
.rv-row button:hover:not(:disabled) { border-color: #5b6068; }
.rv-row button:disabled { opacity: 0.45; cursor: default; }
.rv-message { margin: 8px 0 0; color: #4d4d4d; font-size: 12px; }
.rc { max-height: 190px; margin: 6px 0 0; padding: 0; overflow: auto; list-style: none; }
.rc li { display: flex; justify-content: space-between; gap: 8px; padding: 3px 0; font-family: var(--font-geist-mono), monospace; font-size: 12px; }
.rc a { color: #5b6068; } .rc time { color: #666; }
.rc-quote { margin: 8px 0 0; color: #4d4d4d; font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }
.nt { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 380px); gap: 40px; align-items: start; }
.nt h2 { margin: 0 0 12px; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; }
.nt-main { display: flex; flex-direction: column; gap: 36px; min-width: 0; }
.nt-timeline, .nt-list, .nt-log ol { margin: 0; padding: 0; list-style: none; }
.nt-timeline li { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: 16px; padding: 14px 0; border-top: 1px solid #eaeaea; }
.nt-timeline time { color: #666; font-family: var(--font-geist-mono), monospace; font-size: 12px; line-height: 1.7; }
.nt-timeline p, .nt-list p { margin: 0; max-width: 68ch; font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.nt-list li { padding: 12px 0; border-top: 1px solid #eaeaea; }
.nt .nt-receipts { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 4px; font-family: var(--font-geist-mono), monospace; font-size: 12px; }
.nt-receipts a { color: #5b6068; text-underline-offset: 2px; }
.nt-empty { margin: 0; color: #666; font-size: 14px; }
.nt-log { padding: 18px; border: 1px solid #eaeaea; border-radius: 10px; background: #fafafa; }
.nt-log li { display: grid; grid-template-columns: 62px 88px minmax(0, 1fr); gap: 8px; padding: 6px 0; font-size: 12px; line-height: 1.5; }
.nt-log time { color: #666; font-family: var(--font-geist-mono), monospace; } .nt-log span { font-weight: 500; }
.nt-log p { margin: 0; color: #4d4d4d; overflow-wrap: anywhere; } .nt-log .is-error p { color: #b3261e; }
@media (max-width: 1099px) { .nt { grid-template-columns: minmax(0, 1fr); } }
.inv-tab { flex: none; white-space: nowrap; }
@media (max-width: 599px) { .inv-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .inv-stats > div:nth-child(n) { border-left: 0; border-top: 0; } .inv-stats > div:nth-child(even) { border-left: 1px solid #eaeaea; } .inv-stats > div:nth-child(n + 3) { border-top: 1px solid #eaeaea; } .inv-stats dd { font-size: 17px; } .inv-tablist { overflow-x: auto; overflow-y: hidden; scrollbar-width: none; } .nt-timeline li { grid-template-columns: minmax(0, 1fr); gap: 2px; } .nt-log li { grid-template-columns: 62px minmax(0, 1fr); } .nt-log p { grid-column: 1 / -1; } }
`;

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "money", label: "Money flow" },
  { id: "social", label: "Social" },
  { id: "network", label: "Web sources" },
  { id: "notes", label: "Case notes" },
] as const;

type TabId = (typeof TABS)[number]["id"];


function TabFallback() {
  return <p className="inv-loading">Loading…</p>;
}

type TabProps = { inv: Investigation };

const MindMap = dynamic<TabProps>(() => import("@/investigate/overview/MindMap").then((mod) => mod.default), {
  ssr: false,
  loading: TabFallback,
});

const MoneyTab = dynamic<TabProps>(() => import("@/investigate/money/MoneyTab").then((mod) => mod.default), {
  ssr: false,
  loading: TabFallback,
});

const WalletInspector = dynamic<TabProps>(
  () => import("@/investigate/money/WalletInspector").then((mod) => mod.WalletInspector),
  { ssr: false, loading: TabFallback },
);

const TxTimeline = dynamic<TabProps>(
  () => import("@/investigate/money/TxTimeline").then((mod) => mod.TxTimeline),
  { ssr: false, loading: TabFallback },
);

const FlowsTable = dynamic<TabProps>(() => import("@/investigate/money/FlowsTable").then((mod) => mod.FlowsTable), {
  ssr: false,
  loading: TabFallback,
});

const SocialTab = dynamic<TabProps>(() => import("@/investigate/social/SocialTab").then((mod) => mod.default), {
  ssr: false,
  loading: TabFallback,
});

const NetworkTab = dynamic<TabProps>(() => import("@/investigate/network/NetworkTab").then((mod) => mod.default), {
  ssr: false,
  loading: TabFallback,
});

function parseHash(hash: string): TabId {
  const id = hash.startsWith("#") ? hash.slice(1) : hash;
  return TABS.find((item) => item.id === id)?.id ?? "overview";
}

function subscribeHash(onStoreChange: () => void) {
  window.addEventListener("hashchange", onStoreChange);
  window.addEventListener("popstate", onStoreChange);
  return () => {
    window.removeEventListener("hashchange", onStoreChange);
    window.removeEventListener("popstate", onStoreChange);
  };
}

function readHash(): TabId {
  return parseHash(window.location.hash);
}

function readHashServer(): TabId {
  return "overview";
}

function selectTab(id: TabId) {
  if (window.location.hash !== `#${id}`) {
    window.location.hash = id;
  }
  document.getElementById(`inv-tab-${id}`)?.focus();
}

function onTabsKeyDown(event: KeyboardEvent<HTMLDivElement>) {
  const tab = parseHash(window.location.hash);
  const index = TABS.findIndex((item) => item.id === tab);
  if (index < 0) return;
  let next = index;
  if (event.key === "ArrowRight" || event.key === "ArrowDown") {
    next = (index + 1) % TABS.length;
  } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
    next = (index - 1 + TABS.length) % TABS.length;
  } else if (event.key === "Home") {
    next = 0;
  } else if (event.key === "End") {
    next = TABS.length - 1;
  } else {
    return;
  }
  event.preventDefault();
  selectTab(TABS[next].id);
}

function TabPanel({ id, active, children }: { id: TabId; active: boolean; children: ReactNode }) {
  return (
    <div
      role="tabpanel"
      id={`inv-panel-${id}`}
      aria-labelledby={`inv-tab-${id}`}
      hidden={!active}
      className="inv-panel"
    >
      {active ? children : null}
    </div>
  );
}

export default function InvestigatePage({ id }: { id: string }) {
  const recorded = id === "demo";
  const { view: stored, skip, replay, resume } = useCase(id, recorded);
  const router = useRouter();
  const [decisions, setDecisions] = useState<Record<string, "confirmed" | "rejected">>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const tab = useSyncExternalStore(subscribeHash, readHash, readHashServer);

  const view = useMemo(
    () => ({
      ...stored,
      edges: stored.edges.map((edge) => (decisions[edge.id] ? { ...edge, status: decisions[edge.id] } : edge)),
    }),
    [stored, decisions],
  );
  const inv = useStable(useMemo(() => caseToInvestigation(view), [view]));
  const progress = useProgress(view, recorded);

  const review = useCallback(
    async (edgeId: string, decision: Decision) => {
      setBusy(edgeId);
      const result = await postAction(id, decision, "edge", edgeId);
      setBusy(null);
      if (result === "failed") {
        setMessage("That was not saved. Try again.");
        return;
      }
      setDecisions((current) => ({ ...current, [edgeId]: decision === "confirm" ? "confirmed" : "rejected" }));
      setMessage(result === "read-only" ? "Shown here only. This sample case can't be changed." : "Saved.");
    },
    [id],
  );
  const reviewApi = useMemo(() => ({ review, busy, message }), [review, busy, message]);

  const subject = inv.wallets.find((wallet) => wallet.id === inv.subjectWalletId);
  const address = subject?.address ?? view.seed.address;
  const known = subject && !["Traced wallet", "Unlabeled wallet"].includes(subject.label) ? subject.label : "";
  const endedAt = view.status === "done" && view.log.length > 0 ? Date.parse(view.log[view.log.length - 1].at) : 0;
  useEffect(() => {
    // The recording and the sample are always one click away already.
    if (endedAt > 0 && address && id !== "demo" && id !== "mock") saveTrace({ id, address, name: known, at: endedAt });
  }, [endedAt, address, id, known]);
  const empty = inv.wallets.length === 0;
  const finished = view.status === "done" || view.status === "error";
  const searching = !finished && inv.flows.length === 0;
  const stats = [
    // Nothing found yet is not the same as nothing there.
    { label: "Came in", value: searching ? "…" : inv.stats.totalIn },
    { label: "Went out", value: searching ? "…" : inv.stats.totalOut },
    { label: "Addresses", value: String(inv.stats.wallets) },
    { label: "Hops out", value: String(inv.stats.hops) },
    { label: "Posts", value: String(inv.stats.posts) },
    { label: "Web sources", value: String(inv.stats.hits) },
  ];

  if (view.status === "error" && !address)
    return (
      <InvestigateShell>
        <div className="tb-page-body">
          <h1>No case here</h1>
          <p>{view.error}</p>
          <TraceBox variant="page" />
        </div>
      </InvestigateShell>
    );

  return (
    <InvestigateShell
      id={id}
      address={address}
      onReplay={recorded && finished ? replay : undefined}
      share={finished ? undefined : progress.share}
    >
      <style>{PAGE_CSS}</style>
      <ReviewProvider value={reviewApi}>
        <SelectionProvider key={inv.id}>
          <div className="inv-page">
            <header className="inv-case">
              <div className="inv-case-row">
                <h1 className="inv-title">
                  {address ? (
                    <span className="inv-title-addr">
                      <MonoAddr address={address} />
                    </span>
                  ) : (
                    "Loading case…"
                  )}
                </h1>
                {subject && subject.risk !== "subject" ? <RiskTag risk={subject.risk} /> : null}
                {subject?.label ? <span className="inv-kind">{subject.label}</span> : null}
              </div>
              {inv.summary ? <p className="inv-summary">{inv.summary}</p> : null}
              {subject?.sources.length ? (
                <p className="inv-listed">
                  {subject.note}{" "}
                  <a href={subject.sources[0].url} target="_blank" rel="noopener noreferrer">
                    See the source
                  </a>
                </p>
              ) : null}
            </header>
            <ProgressCard view={view} progress={progress} recorded={recorded} onSkip={recorded ? skip : undefined} />
            <section aria-label="Case totals">
              <dl className="inv-stats">
                {stats.map((stat) => (
                  <div key={stat.label}>
                    <dt>{stat.label}</dt>
                    <dd>{stat.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <div className="inv-tabs-block">
              <div
                role="tablist"
                aria-label="Investigation sections"
                aria-orientation="horizontal"
                className="inv-tablist"
                onKeyDown={onTabsKeyDown}
              >
                {TABS.map((item) => {
                  const selected = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      id={`inv-tab-${item.id}`}
                      className="inv-tab"
                      aria-selected={selected}
                      aria-controls={`inv-panel-${item.id}`}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => selectTab(item.id)}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              {tab === "overview" ? (
                <div role="tabpanel" id="inv-panel-overview" aria-labelledby="inv-tab-overview" className="ov">
                  {empty ? (
                    <div className="ov-wait">
                      {finished ? null : (
                        <div className="ov-dots" aria-hidden="true">
                          <i />
                          <i />
                          <i />
                        </div>
                      )}
                      <div>
                        <h2>{finished ? "Nothing to show for this wallet" : "Looking for transfers"}</h2>
                        <p>
                          {finished
                            ? "No transfers above $50 were found on Ethereum or Arbitrum, or the data provider could not be reached. The agents' messages say which."
                            : "Wallets appear here as soon as the first transfers are read. Busy wallets can take half a minute."}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <MindMap inv={inv} />
                  )}
                  <AgentFeed
                    view={view}
                    progress={progress}
                    wallets={inv.wallets}
                    // The recording itself never changes, so its first follow-up opens a copy.
                    onContinue={(caseId) => (caseId === id ? resume() : router.push(`/app/case/${encodeURIComponent(caseId)}`))}
                  />
                </div>
              ) : empty && tab !== "notes" ? (
                <div className="inv-empty">
                  <h2>{finished ? "Nothing to show for this wallet" : "Looking for transfers"}</h2>
                  <p>
                    {finished
                      ? "No transfers above $50 were found on Ethereum or Arbitrum, or the data provider could not be reached. The case notes tab lists every step."
                      : "Wallets appear here as soon as the first transfers are read. That usually takes about 15 seconds."}
                  </p>
                </div>
              ) : (
                <>
                  <TabPanel id="money" active={tab === "money"}>
                    <div className="inv-money-stack">
                      <MoneyTab inv={inv} />
                      <div className="inv-money">
                        <div className="inv-money-side">
                          <WalletInspector inv={inv} />
                        </div>
                        <div className="inv-money-main">
                          <TxTimeline inv={inv} />
                          <FlowsTable inv={inv} />
                        </div>
                      </div>
                    </div>
                  </TabPanel>
                  <TabPanel id="social" active={tab === "social"}>
                    <SocialTab inv={inv} />
                  </TabPanel>
                  <TabPanel id="network" active={tab === "network"}>
                    <NetworkTab inv={inv} />
                  </TabPanel>
                  <TabPanel id="notes" active={tab === "notes"}>
                    <NotesTab view={view} />
                  </TabPanel>
                </>
              )}
            </div>
            <footer className="inv-foot">Investigative aid, not legal evidence. Verify every source before publishing or acting.</footer>
          </div>
        </SelectionProvider>
      </ReviewProvider>
    </InvestigateShell>
  );
}
