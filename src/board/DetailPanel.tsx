"use client";

import { useState, type JSX } from "react";
import type { AgentName, CaseEdge, CaseNode, Chain, EdgeKind, EdgeStatus, Evidence, NodeKind } from "@/contracts/types";
import { postAction } from "./actions";
import { explorerAddr, explorerTx, isHighRisk, shortAddr, type CaseView, type Selection } from "./caseState";
import RiskTag, { type RiskVariant } from "./RiskTag";

const sans = "font-[family-name:var(--font-geist-sans)]";
const mono = "font-[family-name:var(--font-geist-mono)]";
const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B6068]";

const KIND: Record<NodeKind, string> = {
  wallet: "Wallet",
  contract: "Contract",
  entity: "Entity",
  tx: "Transaction",
  article: "Article",
  post: "Post",
  note: "Note",
};

const CHAIN: Record<Chain, string> = {
  ethereum: "Ethereum",
  arbitrum: "Arbitrum",
  base: "Base",
};

const AGENT: Record<AgentName, string> = {
  orchestrator: "Orchestrator",
  tracer: "Tracer",
  "bridge-hunter": "Bridge hunter",
  labeler: "Labeler",
  osint: "OSINT",
  analyst: "Analyst",
  "fact-checker": "Fact-checker",
};

const EDGE_KIND: Record<EdgeKind, string> = {
  transfer: "Transfer",
  claim: "Claim",
  inference: "Guess",
};

const STATUS: Record<EdgeStatus, string> = {
  proposed: "Proposed",
  confirmed: "Confirmed",
  rejected: "Rejected",
  downgraded: "Downgraded",
};

export function formatStamp(value?: string): string {
  if (!value) return "—";
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const parsed = new Date(dateOnly ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(parsed.getTime())) return value;
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
  if (dateOnly) return date;
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(parsed);
  return `${date} ${time} UTC`;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function readEvidence(value: unknown): Evidence[] {
  if (!Array.isArray(value)) return [];
  const items: Evidence[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Partial<Evidence>;
    if ((item.type !== "tx" && item.type !== "url") || typeof item.ref !== "string" || item.ref.length === 0) {
      continue;
    }
    items.push({
      type: item.type,
      ref: item.ref,
      quote: typeof item.quote === "string" ? item.quote : undefined,
      date: typeof item.date === "string" ? item.date : undefined,
      sourceType: item.sourceType,
    });
  }
  return items;
}

function chainForHash(hash: string, nodes: CaseNode[], edges: CaseEdge[]): Chain | undefined {
  for (const edge of edges) {
    if (!edge.evidence.some((item) => item.type === "tx" && item.ref === hash)) continue;
    const from = nodes.find((node) => node.id === edge.from);
    const to = nodes.find((node) => node.id === edge.to);
    return from?.chain ?? to?.chain;
  }
  return undefined;
}

function nodeRisk(node: CaseNode, seed: string): { variant: RiskVariant; text: string } | null {
  if (isHighRisk(node)) return { variant: "high", text: "High" };
  if (node.address && seed && node.address.toLowerCase() === seed.toLowerCase()) {
    return { variant: "subject", text: "Subject" };
  }
  const category = node.label?.category;
  if (category === "exchange" || category === "bridge" || category === "defi") {
    return { variant: "low", text: "Low" };
  }
  if (category === "other") return { variant: "medium", text: "Medium" };
  return null;
}

export function endpointName(node?: CaseNode): string {
  if (!node) return "Unknown";
  if (node.title === "named in source") return "named in source";
  if (node.title.trim()) return node.title;
  return shortAddr(node.address);
}

export function EvidenceList({
  items,
  chain,
  nodes = [],
  edges = [],
}: {
  items: Evidence[];
  chain?: Chain;
  nodes?: CaseNode[];
  edges?: CaseEdge[];
}): JSX.Element | null {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item, index) => {
        const itemChain =
          chain ?? (item.type === "tx" ? chainForHash(item.ref, nodes, edges) : undefined);
        const href = item.type === "tx" ? explorerTx(itemChain, item.ref) : item.ref;
        const label = item.type === "tx" ? shortAddr(item.ref) : hostOf(item.ref);
        const linked = item.type === "tx" || item.ref.startsWith("https://");
        return (
          <li key={`${item.type}-${item.ref}-${index}`} className="flex flex-col gap-1">
            {linked ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={`${mono} text-[13px] text-[var(--accent)] underline-offset-2 hover:underline ${focus}`}
              >
                {label}
              </a>
            ) : (
              <span className={`${mono} text-[13px] text-[var(--ink)]`}>{label}</span>
            )}
            {item.quote ? (
              <q className="text-[13px] leading-[1.55] text-[var(--text-2)]">{item.quote}</q>
            ) : null}
            {item.date ? (
              <span className={`${mono} text-[12px] text-[var(--muted)]`}>{formatStamp(item.date)}</span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function Fact({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <>
      <dt className="text-[12px] text-[var(--muted)]">{label}</dt>
      <dd className={`${mono} text-[14px] break-words text-[var(--ink)]`}>{value}</dd>
    </>
  );
}

function Actions({
  caseId,
  selection,
}: {
  caseId: string;
  selection: Exclude<Selection, null>;
}): JSX.Element {
  const key = `${selection.kind}:${selection.id}`;
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [sentKey, setSentKey] = useState<string | null>(null);
  const pending = pendingKey === key;

  async function run(type: "confirm" | "reject") {
    if (pending) return;
    setPendingKey(key);
    await postAction(caseId, type, selection.kind, selection.id);
    setPendingKey((current) => (current === key ? null : current));
    setSentKey(key);
  }

  const button = `${sans} inline-flex h-9 items-center rounded-[var(--r-control)] border border-[var(--line-strong)] bg-white px-3.5 text-[14px] font-medium text-[var(--ink)] transition-[background-color,border-color] duration-150 ease-[ease] hover:border-[var(--accent)] hover:bg-[var(--surface)] disabled:opacity-60 motion-reduce:transition-none ${focus}`;

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-[14px]" aria-busy={pending}>
      <button type="button" className={button} disabled={pending} onClick={() => void run("confirm")}>
        Confirm
      </button>
      <button type="button" className={button} disabled={pending} onClick={() => void run("reject")}>
        Reject
      </button>
      {sentKey === key ? <p className="text-[13px] text-[var(--muted)]">Sent</p> : null}
    </div>
  );
}

function NodeBody({ node, seed }: { node: CaseNode; seed: string }): JSX.Element {
  const risk = nodeRisk(node, seed);
  const privateCard = node.title === "named in source";
  const labelName = privateCard ? undefined : node.label?.name;
  const source = node.label?.source;
  const evidence = readEvidence(node.meta?.evidence);
  const headline = node.address ?? node.title;

  return (
    <>
      <p className={`${mono} text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase`}>
        Selected {KIND[node.kind]}
      </p>
      <p
        className={`text-[17px] font-medium break-all text-[var(--ink)] ${node.address ? mono : sans}`}
      >
        {headline}
      </p>
      {node.address && node.title !== node.address && node.title !== labelName ? (
        <p className="text-[13px] leading-[1.55] text-[var(--text-2)]">{node.title}</p>
      ) : null}
      {labelName || risk ? (
        <p className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--text-2)]">
          {labelName ? <span>{labelName}</span> : null}
          {risk ? <RiskTag variant={risk.variant}>{risk.text}</RiskTag> : null}
        </p>
      ) : null}
      {source && source.startsWith("https://") ? (
        <a
          href={source}
          target="_blank"
          rel="noopener noreferrer"
          className={`text-[13px] text-[var(--accent)] underline-offset-2 hover:underline ${focus}`}
        >
          {hostOf(source)}
        </a>
      ) : null}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-[var(--line)] pt-[14px]">
        <Fact label="Kind" value={KIND[node.kind]} />
        <Fact label="Chain" value={node.chain ? CHAIN[node.chain] : "—"} />
        <Fact label="Added by" value={AGENT[node.addedBy]} />
        <Fact label="Created" value={formatStamp(node.createdAt)} />
      </dl>
      {evidence.length > 0 ? (
        <div className="flex flex-col gap-3 border-t border-[var(--line)] pt-[14px]">
          <p className={`${mono} text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase`}>
            Evidence
          </p>
          <EvidenceList items={evidence} chain={node.chain} />
        </div>
      ) : null}
      {node.address ? (
        <a
          href={explorerAddr(node.chain, node.address)}
          target="_blank"
          rel="noopener noreferrer"
          className={`border-t border-[var(--line)] pt-[14px] text-[13px] font-medium text-[var(--accent)] underline-offset-2 hover:underline ${focus}`}
        >
          Open on block explorer
        </a>
      ) : null}
    </>
  );
}

function EdgeBody({ edge, nodes }: { edge: CaseEdge; nodes: CaseNode[] }): JSX.Element {
  const from = nodes.find((node) => node.id === edge.from);
  const to = nodes.find((node) => node.id === edge.to);
  const amount = edge.amount
    ? `${edge.amount.value} ${edge.amount.token}${
        edge.amount.usd === undefined ? "" : ` · ${formatUsd(edge.amount.usd)}`
      }`
    : null;

  return (
    <>
      <p className={`${mono} text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase`}>
        Selected string
      </p>
      <p className={`${sans} text-[17px] font-medium text-[var(--ink)]`}>{EDGE_KIND[edge.kind]}</p>
      <p className="text-[15px] leading-snug text-[var(--ink)]">
        {endpointName(from)} <span className="text-[var(--muted)]">→</span> {endpointName(to)}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-[var(--line)] pt-[14px]">
        <Fact label="Status" value={STATUS[edge.status]} />
        {amount ? <Fact label="Amount" value={amount} /> : null}
        {edge.time ? <Fact label="Time" value={formatStamp(edge.time)} /> : null}
        {typeof edge.confidence === "number" ? (
          <Fact label="Confidence" value={`${Math.round(edge.confidence * 100)}%`} />
        ) : null}
        <Fact label="Added by" value={AGENT[edge.addedBy]} />
      </dl>
      <div className="flex flex-col gap-3 border-t border-[var(--line)] pt-[14px]">
        <p className={`${mono} text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase`}>
          Evidence
        </p>
        <EvidenceList items={edge.evidence} nodes={nodes} edges={[edge]} />
      </div>
    </>
  );
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

export default function DetailPanel({
  data,
  selection,
  caseId,
}: {
  data: CaseView;
  selection: Selection;
  caseId: string;
}): JSX.Element {
  const node = selection?.kind === "node" ? data.nodes.find((item) => item.id === selection.id) : undefined;
  const edge = selection?.kind === "edge" ? data.edges.find((item) => item.id === selection.id) : undefined;
  const found = Boolean(node || edge);

  return (
    <aside
      aria-label="Selected item"
      aria-live="polite"
      className={`${sans} flex h-full min-w-0 flex-col gap-[14px] rounded-[10px] border border-[var(--line)] bg-white p-[18px] text-[var(--ink)]`}
    >
      {!found || !selection ? (
        <p className="text-[13px] text-[var(--muted)]">Select a card or a string.</p>
      ) : (
        <>
          {node ? <NodeBody node={node} seed={data.seed.address} /> : null}
          {edge ? <EdgeBody edge={edge} nodes={data.nodes} /> : null}
          <Actions caseId={caseId} selection={selection} />
        </>
      )}
    </aside>
  );
}
