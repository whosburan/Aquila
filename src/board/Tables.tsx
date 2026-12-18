"use client";

import type { JSX, ReactNode } from "react";
import type { CaseEdge, CaseNode, CaseNotes } from "@/contracts/types";
import { explorerTx, isSuspicious, shortAddr, type CaseView, type Selection } from "./caseState";
import { EvidenceList, endpointName, formatStamp, hostOf, readEvidence } from "./DetailPanel";
import RiskTag from "./RiskTag";

const sans = "font-[family-name:var(--font-geist-sans)]";
const mono = "font-[family-name:var(--font-geist-mono)]";
const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B6068]";

function partyName(node?: CaseNode): string {
  if (!node) return "Unknown";
  if (node.title === "named in source") return "named in source";
  if (node.address) return shortAddr(node.address);
  if (node.title.trim()) return node.title;
  return "Unknown";
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

function TableFrame({ title, count, children }: { title: string; count: number; children: ReactNode }): JSX.Element {
  return (
    <div className={`${sans} overflow-hidden rounded-[var(--r-card)] border border-[var(--line)] bg-white`}>
      <div className="flex items-baseline justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink)]">{title}</h2>
        <span className={`${mono} text-[12px] text-[var(--muted)]`}>{count}</span>
      </div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

function headerClass(align: "left" | "right" = "left"): string {
  return `${mono} h-9 px-4 text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase ${
    align === "right" ? "text-right" : "text-left"
  }`;
}

function rowClass(selected: boolean): string {
  return `h-11 cursor-pointer border-t border-[var(--line)] text-[13px] text-[var(--ink)] ${
    selected ? "bg-[#F4F5F6]" : "hover:bg-[var(--surface)]"
  }`;
}

export function TransactionsTable({
  data,
  selection,
  onSelect,
}: {
  data: CaseView;
  selection: Selection;
  onSelect: (s: Selection) => void;
}): JSX.Element {
  const rows = data.edges
    .filter((edge) => edge.kind === "transfer" && edge.status !== "rejected")
    .slice()
    .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  const byId = new Map(data.nodes.map((node) => [node.id, node]));

  return (
    <TableFrame title="Transactions" count={rows.length}>
      <table className="w-full min-w-[760px] border-collapse text-left">
        <caption className="sr-only">Transactions</caption>
        <thead className="bg-[var(--surface)]">
          <tr>
            <th scope="col" className={headerClass()}>
              Time
            </th>
            <th scope="col" className={headerClass()}>
              From
            </th>
            <th scope="col" className={headerClass()}>
              To
            </th>
            <th scope="col" className={headerClass("right")}>
              Amount
            </th>
            <th scope="col" className={headerClass()}>
              Flag
            </th>
            <th scope="col" className={headerClass()}>
              Tx
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-4 text-[13px] text-[var(--muted)]">
                No transactions in this case.
              </td>
            </tr>
          ) : (
            rows.map((edge) => (
              <TransactionRow
                key={edge.id}
                edge={edge}
                from={byId.get(edge.from)}
                to={byId.get(edge.to)}
                selected={selection?.kind === "edge" && selection.id === edge.id}
                suspicious={isSuspicious(edge, data.nodes)}
                onSelect={onSelect}
              />
            ))
          )}
        </tbody>
      </table>
    </TableFrame>
  );
}

function TransactionRow({
  edge,
  from,
  to,
  selected,
  suspicious,
  onSelect,
}: {
  edge: CaseEdge;
  from?: CaseNode;
  to?: CaseNode;
  selected: boolean;
  suspicious: boolean;
  onSelect: (s: Selection) => void;
}): JSX.Element {
  const tx = edge.evidence.find((item) => item.type === "tx");
  const amount = edge.amount
    ? `${edge.amount.value} ${edge.amount.token}${
        edge.amount.usd === undefined ? "" : ` · ${formatUsd(edge.amount.usd)}`
      }`
    : "—";

  return (
    <tr onClick={() => onSelect({ kind: "edge", id: edge.id })} className={rowClass(selected)}>
      <td className="px-4 whitespace-nowrap">
        <button
          type="button"
          aria-pressed={selected}
          onClick={(event) => {
            event.stopPropagation();
            onSelect({ kind: "edge", id: edge.id });
          }}
          className={`${mono} bg-transparent text-left ${focus}`}
        >
          {formatStamp(edge.time)}
        </button>
      </td>
      <td className={`${mono} px-4 whitespace-nowrap`} title={from?.address}>
        {partyName(from)}
      </td>
      <td className={`${mono} px-4 whitespace-nowrap`} title={to?.address}>
        {partyName(to)}
      </td>
      <td className={`${mono} px-4 text-right whitespace-nowrap tabular-nums`}>{amount}</td>
      <td className="px-4 whitespace-nowrap">
        {suspicious ? <RiskTag variant="high">Suspicious</RiskTag> : <RiskTag variant="low">None</RiskTag>}
      </td>
      <td className="px-4 whitespace-nowrap">
        {tx ? (
          <a
            href={explorerTx(from?.chain ?? to?.chain, tx.ref)}
            target="_blank"
            rel="noopener noreferrer"
            className={`${mono} text-[var(--accent)] underline-offset-2 hover:underline ${focus}`}
          >
            {shortAddr(tx.ref)}
          </a>
        ) : (
          "—"
        )}
      </td>
    </tr>
  );
}

function linkedTo(nodeId: string, edges: CaseEdge[], nodes: CaseNode[]): string {
  const names = new Set<string>();
  for (const edge of edges) {
    if (edge.kind !== "claim" || edge.status === "rejected") continue;
    const otherId = edge.from === nodeId ? edge.to : edge.to === nodeId ? edge.from : "";
    if (!otherId) continue;
    names.add(partyName(nodes.find((node) => node.id === otherId)));
  }
  return names.size > 0 ? [...names].join(", ") : "—";
}

function mentionSource(node: CaseNode): { href?: string; host: string; date?: string } {
  const evidence = readEvidence(node.meta?.evidence);
  const url = evidence.find((item) => item.type === "url" && item.ref.startsWith("https://"));
  const dated = evidence.find((item) => item.date);
  return {
    href: url?.ref,
    host: url ? hostOf(url.ref) : "—",
    date: dated?.date ?? node.createdAt,
  };
}

export function MentionsTable({
  data,
  selection,
  onSelect,
}: {
  data: CaseView;
  selection: Selection;
  onSelect: (s: Selection) => void;
}): JSX.Element {
  const rows = data.nodes
    .filter((node) => (node.kind === "article" || node.kind === "post") && !node.hidden)
    .slice()
    .sort((a, b) => (mentionSource(a).date ?? "").localeCompare(mentionSource(b).date ?? ""));

  return (
    <TableFrame title="Mentions" count={rows.length}>
      <table className="w-full min-w-[720px] border-collapse text-left">
        <caption className="sr-only">Mentions</caption>
        <thead className="bg-[var(--surface)]">
          <tr>
            <th scope="col" className={headerClass()}>
              Title
            </th>
            <th scope="col" className={headerClass()}>
              Source
            </th>
            <th scope="col" className={headerClass()}>
              Date
            </th>
            <th scope="col" className={headerClass()}>
              Linked to
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-4 py-4 text-[13px] text-[var(--muted)]">
                No public mentions found.
              </td>
            </tr>
          ) : (
            rows.map((node) => {
              const source = mentionSource(node);
              const selected = selection?.kind === "node" && selection.id === node.id;
              return (
                <tr
                  key={node.id}
                  onClick={() => onSelect({ kind: "node", id: node.id })}
                  className={rowClass(selected)}
                >
                  <td className="min-w-[220px] px-4">
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect({ kind: "node", id: node.id });
                      }}
                      className={`bg-transparent text-left ${focus}`}
                    >
                      {node.title}
                    </button>
                  </td>
                  <td className="px-4 whitespace-nowrap">
                    {source.href ? (
                      <a
                        href={source.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`text-[var(--accent)] underline-offset-2 hover:underline ${focus}`}
                      >
                        {source.host}
                      </a>
                    ) : (
                      source.host
                    )}
                  </td>
                  <td className={`${mono} px-4 whitespace-nowrap`}>{formatStamp(source.date)}</td>
                  <td className={`${mono} px-4`}>{linkedTo(node.id, data.edges, data.nodes)}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </TableFrame>
  );
}

function SectionLabel({ children }: { children: string }): JSX.Element {
  return (
    <h3 className={`${mono} text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase`}>
      {children}
    </h3>
  );
}

function NotesBody({ notes, data }: { notes: CaseNotes; data: CaseView }): JSX.Element {
  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      <p className="text-[15px] leading-[1.6] text-[var(--text-2)]">{notes.summary}</p>
      <div className="flex flex-col gap-3">
        <SectionLabel>Timeline</SectionLabel>
        <ol className="flex flex-col gap-3">
          {notes.timeline.map((entry, index) => (
            <li key={`${entry.time}-${index}`} className="flex flex-col gap-1">
              <p className={`${mono} text-[12px] text-[var(--muted)]`}>{formatStamp(entry.time)}</p>
              <p className="text-[13px] leading-[1.55] text-[var(--ink)]">{entry.event}</p>
              <EvidenceList items={entry.evidence} nodes={data.nodes} edges={data.edges} />
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-col gap-3">
        <SectionLabel>Patterns</SectionLabel>
        <ul className="flex flex-col gap-3">
          {notes.patterns.map((pattern, index) => (
            <li key={`${pattern.name}-${index}`} className="flex flex-col gap-1">
              <p className="text-[13px] font-medium text-[var(--ink)]">{pattern.name}</p>
              <p className="text-[13px] text-[var(--text-2)]">
                {pattern.nodes
                  .map((id) => endpointName(data.nodes.find((node) => node.id === id)))
                  .join(", ")}
              </p>
              <EvidenceList items={pattern.evidence} nodes={data.nodes} edges={data.edges} />
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-3">
        <SectionLabel>Open questions</SectionLabel>
        <ul className="list-disc pl-4 text-[13px] leading-[1.55] text-[var(--text-2)]">
          {notes.openQuestions.map((question, index) => (
            <li key={`${question}-${index}`}>{question}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function NotesView({ data }: { data: CaseView }): JSX.Element {
  return (
    <section
      aria-label="Notes"
      className={`${sans} overflow-hidden rounded-[var(--r-card)] border border-[var(--line)] bg-white`}
    >
      <div className="flex items-baseline justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink)]">Notes</h2>
      </div>
      {data.notes ? (
        <NotesBody notes={data.notes} data={data} />
      ) : (
        <p className="px-4 py-4 text-[13px] text-[var(--muted)]">Notes appear when the analyst finishes.</p>
      )}
    </section>
  );
}
