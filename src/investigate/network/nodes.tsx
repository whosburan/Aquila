"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { useSelection } from "@/investigate/selection";

const SIDES = [
  ["top", Position.Top],
  ["right", Position.Right],
  ["bottom", Position.Bottom],
  ["left", Position.Left],
] as const;

function NodeHandles() {
  return (
    <>
      {SIDES.map(([id, position]) => (
        <span key={id}>
          <Handle id={`${id}-in`} type="target" position={position} isConnectable={false} tabIndex={-1} />
          <Handle id={`${id}-out`} type="source" position={position} isConnectable={false} tabIndex={-1} />
        </span>
      ))}
    </>
  );
}

function text(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  return typeof value === "string" ? value : "";
}

function num(data: Record<string, unknown>, key: string): number {
  const value = data[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function flag(data: Record<string, unknown>, key: string): boolean {
  return data[key] === true;
}

export function ConfidenceMeter({ pct }: { pct: number }) {
  const safe = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <span className="aq-conf">
      <span className="aq-conf-track" aria-hidden="true">
        <span className="aq-conf-fill" style={{ width: `${safe}%` }} />
      </span>
      <span className="aq-conf-pct">{safe}%</span>
    </span>
  );
}

export function EntityNode({ data }: NodeProps) {
  const name = text(data, "name");
  const kind = text(data, "kind");
  const subjectId = text(data, "subjectId");
  const { sel, setSel } = useSelection();
  const selected = sel?.kind === "subject" && sel.id === subjectId;
  return (
    <div className="aq-node-frame">
      <NodeHandles />
      <button
        type="button"
        className={`nodrag nopan aq-node aq-entity is-subject${selected ? " is-selected" : ""}`}
        aria-pressed={selected}
        aria-label={`${name}, ${kind}`}
        onClick={() => setSel({ kind: "subject", id: subjectId })}
      >
        <span className="aq-kicker">Entity</span>
        <span className="aq-entity-name">{name}</span>
        <span className="aq-entity-kind">{kind}</span>
      </button>
    </div>
  );
}

export function HubNode({ data }: NodeProps) {
  const label = text(data, "label");
  const count = num(data, "count");
  const noun = count === 1 ? "hit" : "hits";
  return (
    <div className="aq-node-frame">
      <NodeHandles />
      <div className="aq-node aq-hub" aria-hidden="true">
        <span className="aq-kicker">{label}</span>
        <span className="aq-hub-count">
          {count}
          <span>{noun}</span>
        </span>
      </div>
    </div>
  );
}

export function HitNode({ data }: NodeProps) {
  const hitId = text(data, "hitId");
  const title = text(data, "title");
  const host = text(data, "host");
  const pct = num(data, "pct");
  const sanctions = flag(data, "sanctions");
  const { sel, setSel } = useSelection();
  const selected = sel?.kind === "hit" && sel.id === hitId;
  const label = sanctions
    ? `${title}, ${host}, ${pct}% confidence, sanctions`
    : `${title}, ${host}, ${pct}% confidence`;
  return (
    <div className="aq-node-frame">
      <NodeHandles />
      <button
        type="button"
        className={`nodrag nopan aq-node aq-hit${sanctions ? " is-sanctions" : ""}${selected ? " is-selected" : ""}`}
        aria-pressed={selected}
        aria-label={label}
        onClick={() => setSel({ kind: "hit", id: hitId })}
      >
        <span className="aq-hit-title">{title}</span>
        <span className="aq-hit-host">{host}</span>
        <ConfidenceMeter pct={pct} />
      </button>
    </div>
  );
}

export function WalletNode({ data }: NodeProps) {
  const walletId = text(data, "walletId");
  const shown = text(data, "shown");
  const high = flag(data, "high");
  const { sel, setSel } = useSelection();
  const selected = sel?.kind === "wallet" && sel.id === walletId;
  return (
    <div className="aq-node-frame">
      <NodeHandles />
      <button
        type="button"
        className={`nodrag nopan aq-node aq-chip-node${high ? " is-high" : ""}${selected ? " is-selected" : ""}`}
        aria-pressed={selected}
        aria-label={high ? `Wallet ${shown}, high risk` : `Wallet ${shown}`}
        onClick={() => setSel({ kind: "wallet", id: walletId })}
      >
        <span className="aq-chip-addr">{shown}</span>
        {high ? <span className="aq-chip-risk">High</span> : null}
      </button>
    </div>
  );
}

export const networkNodeTypes = {
  entity: EntityNode,
  hub: HubNode,
  hit: HitNode,
  wallet: WalletNode,
};
