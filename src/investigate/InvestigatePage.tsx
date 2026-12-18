"use client";

import { InvestigateShell } from "@/investigate/InvestigateShell";
import { getInvestigation } from "@/investigate/mockData";
import { SelectionProvider } from "@/investigate/selection";
import type { Investigation } from "@/investigate/types";
import { MonoAddr, RiskTag } from "@/investigate/ui";
import dynamic from "next/dynamic";
import { useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";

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
`;

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "money", label: "Money flow" },
  { id: "social", label: "Social" },
  { id: "network", label: "Network" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const KIND_LABEL: Record<Investigation["queryKind"], string> = {
  wallet: "Wallet",
  name: "Name",
  company: "Company",
};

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
  if (id === "overview" || id === "money" || id === "social" || id === "network") return id;
  return "overview";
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

export default function InvestigatePage({ query }: { query?: string }) {
  const inv = getInvestigation(query);
  const tab = useSyncExternalStore(subscribeHash, readHash, readHashServer);
  const subject = inv.wallets.find((wallet) => wallet.id === inv.subjectWalletId);
  const stats = [
    { label: "Total in", value: inv.stats.totalIn },
    { label: "Total out", value: inv.stats.totalOut },
    { label: "Wallets", value: String(inv.stats.wallets) },
    { label: "Hops", value: String(inv.stats.hops) },
    { label: "Posts", value: String(inv.stats.posts) },
    { label: "Web hits", value: String(inv.stats.hits) },
  ];

  return (
    <InvestigateShell query={query}>
      <style>{PAGE_CSS}</style>
      <SelectionProvider key={`${inv.id}:${query ?? ""}`}>
        <div className="inv-page">
          <header className="inv-case">
            <div className="inv-case-row">
              <h1 className="inv-title">
                Case 0142 ·{" "}
                {subject?.address ? (
                  <span className="inv-title-addr">
                    <MonoAddr address={subject.address} />
                  </span>
                ) : (
                  inv.subjectName
                )}
              </h1>
              <RiskTag risk={inv.risk} />
              <span className="inv-kind">{KIND_LABEL[inv.queryKind]}</span>
            </div>
            {inv.summary ? <p className="inv-summary">{inv.summary}</p> : null}
          </header>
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
            <TabPanel id="overview" active={tab === "overview"}>
              <MindMap inv={inv} />
            </TabPanel>
            <TabPanel id="money" active={tab === "money"}>
              <div className="inv-money-stack">
                <div className="inv-money">
                  <div className="inv-money-main">
                    <MoneyTab inv={inv} />
                  </div>
                  <div className="inv-money-side">
                    <WalletInspector inv={inv} />
                  </div>
                </div>
                <TxTimeline inv={inv} />
              </div>
            </TabPanel>
            <TabPanel id="social" active={tab === "social"}>
              <SocialTab inv={inv} />
            </TabPanel>
            <TabPanel id="network" active={tab === "network"}>
              <NetworkTab inv={inv} />
            </TabPanel>
          </div>
        </div>
      </SelectionProvider>
    </InvestigateShell>
  );
}
