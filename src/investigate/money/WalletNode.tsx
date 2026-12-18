"use client";

import { memo, type JSX } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { Wallet } from "@/investigate/types";
import { useSelection } from "@/investigate/selection";
import { MonoAddr } from "@/investigate/ui";
import { NODE_HEIGHT, NODE_WIDTH } from "./moneyLayout";

export type WalletNodeData = {
  wallet: Wallet;
  subject: boolean;
  dimmed: boolean;
};

export type WalletFlowNode = Node<WalletNodeData, "wallet">;

const handleClass = "!h-1.5 !w-1.5 !min-h-0 !min-w-0 !border-0 !bg-transparent !opacity-0";

function eyebrow(wallet: Wallet, subject: boolean): { text: string; risk: string | null; tone: "ink" | "risk" | "muted" } {
  const label = wallet.label.trim() || (subject ? "Subject" : "Wallet");
  const hay = `${label} ${(wallet.tags ?? []).join(" ")}`;
  if (wallet.risk === "high") {
    if (/high risk/i.test(label)) return { text: label, risk: null, tone: "risk" };
    const text = /\bmixer\b/i.test(hay) ? "Mixer" : label;
    return { text: subject ? "Traced wallet" : text, risk: null, tone: "risk" };
  }
  if (subject) return { text: label, risk: null, tone: "ink" };
  return { text: label, risk: null, tone: "muted" };
}

function statusTags(wallet: Wallet): string[] {
  const tags = wallet.tags ?? [];
  const hay = `${wallet.label} ${tags.join(" ")}`.toLowerCase();
  const pills: string[] = [];
  if (/\bfresh\b/.test(hay)) pills.push("Fresh");
  // Money arriving at an exchange may have been cashed out. Money leaving one was not.
  if (wallet.hops > 0 && /exchange|\bcex\b/.test(hay)) pills.push("Cash-out");
  return pills;
}

function toneClass(tone: "ink" | "risk" | "muted"): string {
  if (tone === "risk") return "text-[var(--risk)]";
  if (tone === "ink") return "text-[var(--ink)]";
  return "text-[var(--muted)]";
}

function WalletNodeComponent({ data }: NodeProps<WalletFlowNode>): JSX.Element {
  const { sel, setSel } = useSelection();
  const wallet = data.wallet;
  const eye = eyebrow(wallet, data.subject);
  const tags = statusTags(wallet);
  const selected =
    sel?.id === wallet.id && (sel.kind === "wallet" || sel.kind === "subject");
  const faded = data.dimmed && !selected;
  const high = wallet.risk === "high";

  const border = high
    ? "border-[color:var(--risk)]"
    : data.subject
      ? "border-[color:var(--ink)]"
      : "border-[color:var(--line)] hover:border-[color:var(--accent)]";

  const shadow = selected
    ? high
      ? "shadow-[0_0_0_3px_rgba(179,38,30,0.18)]"
      : "shadow-[0_0_0_3px_rgba(91,96,104,0.22)]"
    : "shadow-[0_1px_2px_rgba(0,0,0,0.04)]";

  const accessible = [
    `Select ${eye.text}${eye.risk ? `, ${eye.risk}` : ""}`,
    wallet.address,
    `received ${wallet.received}, sent ${wallet.sent}`,
    tags.length > 0 ? tags.join(", ") : "",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div
      className={`wallet-card relative rounded-[8px] border bg-white ${border} ${shadow} transition-[border-color,opacity,box-shadow] duration-150 ease-[ease] motion-reduce:transition-none`}
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT, opacity: faded ? 0.25 : 1 }}
    >
      <Handle id="in-left" type="target" position={Position.Left} className={handleClass} />
      <Handle id="out-left" type="source" position={Position.Left} className={handleClass} />
      <Handle id="in-right" type="target" position={Position.Right} className={handleClass} />
      <Handle id="out-right" type="source" position={Position.Right} className={handleClass} />
      <Handle id="in-top" type="target" position={Position.Top} className={handleClass} />
      <Handle id="out-top" type="source" position={Position.Top} className={handleClass} />
      <Handle id="in-bottom" type="target" position={Position.Bottom} className={handleClass} />
      <Handle id="out-bottom" type="source" position={Position.Bottom} className={handleClass} />

      <button
        type="button"
        aria-pressed={selected}
        aria-label={accessible}
        onClick={() => setSel({ kind: "wallet", id: wallet.id })}
        className="absolute inset-0 z-0 rounded-[8px]"
      />

      <div className="pointer-events-none relative z-10 flex h-full flex-col px-3 py-[10px]">
        <div className="flex items-start justify-between gap-1.5">
          <span
            className={`flex min-w-0 items-baseline gap-1 font-mono text-[11px] leading-4 font-medium tracking-[0.06em] uppercase ${toneClass(eye.tone)}`}
          >
            <span className="truncate">{eye.text}</span>
            {eye.risk ? <span className="shrink-0">· {eye.risk}</span> : null}
          </span>
          {tags.length > 0 ? (
            <span className="flex shrink-0 gap-1">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-[6px] border border-[color:var(--line)] bg-white px-1.5 py-px font-mono text-[10px] leading-4 font-medium text-[var(--text-2)]"
                >
                  {tag}
                </span>
              ))}
            </span>
          ) : null}
        </div>
        <div className="aq-addr mt-1 min-w-0">
          <MonoAddr address={wallet.address} />
        </div>
        <div className="mt-1 truncate font-mono text-[12px] leading-4 text-[var(--text-2)] tabular-nums">
          {wallet.hops < 0 || wallet.received === "None seen" ? `sent ${wallet.sent}` : `got ${wallet.received}`}
        </div>
      </div>
    </div>
  );
}

export const WalletNode = memo(WalletNodeComponent);
