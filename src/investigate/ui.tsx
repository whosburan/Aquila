"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { Risk, Source } from "./types";

const hover =
  "transition-[color,background-color,border-color] duration-150 ease-[ease] motion-reduce:transition-none";

const RISK: Record<
  Risk,
  { label: string; color: string; background: string; border: string; dashed?: boolean }
> = {
  high: {
    label: "High risk",
    color: "var(--risk)",
    background: "var(--risk-bg)",
    border: "rgba(179, 38, 30, 0.25)",
  },
  medium: {
    label: "Medium",
    color: "var(--accent)",
    background: "#F2F3F4",
    border: "var(--line)",
  },
  low: {
    label: "Low",
    color: "var(--text-2)",
    background: "#ffffff",
    border: "var(--line)",
  },
  subject: {
    label: "Subject",
    color: "var(--ink)",
    background: "#ffffff",
    border: "var(--ink)",
  },
  unknown: {
    label: "Unknown",
    color: "var(--text-2)",
    background: "#ffffff",
    border: "var(--line-strong)",
    dashed: true,
  },
};

export function shortAddr(a: string, chars = 4): string {
  const value = a.trim();
  if (!Number.isFinite(chars) || chars < 1) return value;
  const n = Math.floor(chars);
  const head = /^0x/i.test(value) ? 2 + n : n;
  if (value.length <= head + n) return value;
  return `${value.slice(0, head)}…${value.slice(-n)}`;
}

export function RiskTag({ risk }: { risk: Risk }) {
  const tone = RISK[risk];
  return (
    <span
      className="inline-flex items-center rounded-[6px] border px-2 py-0.5 text-[12px] font-medium leading-4 whitespace-nowrap"
      style={{
        color: tone.color,
        background: tone.background,
        borderColor: tone.border,
        borderStyle: tone.dashed ? "dashed" : "solid",
      }}
    >
      {tone.label}
    </span>
  );
}

export function MonoAddr({ address, chars = 4 }: { address: string; chars?: number }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  function copy(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (!navigator.clipboard?.writeText) return;
    void navigator.clipboard.writeText(address).then(
      () => {
        setCopied(true);
        if (timer.current !== null) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), 1500);
      },
      () => setCopied(false),
    );
  }

  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 align-middle">
      <span
        title={address}
        className="truncate font-mono text-[13px] leading-none text-[var(--ink)]"
      >
        {shortAddr(address, chars)}
      </span>
      <button
        type="button"
        onClick={copy}
        className={`inline-flex h-6 shrink-0 items-center rounded-[6px] border bg-white px-1.5 font-mono text-[11px] leading-none ${hover} ${
          copied
            ? "border-[color:var(--accent)] text-[var(--ink)]"
            : "border-[color:var(--line)] text-[var(--muted)] hover:border-[color:var(--accent)] hover:text-[var(--ink)]"
        }`}
      >
        <span className="sr-only">{copied ? "Copied" : `Copy address ${address}`}</span>
        <span aria-hidden="true">{copied ? "Copied" : "Copy"}</span>
      </button>
    </span>
  );
}

export function SourceLink({ source }: { source: Source }) {
  const kind = source.kind.replace(/-/g, " ");
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group inline-flex max-w-full items-baseline gap-1.5 text-[14px] leading-5 text-[var(--accent)]"
    >
      <span className="shrink-0 rounded-[4px] border border-[color:var(--line)] px-[5px] py-px font-mono text-[10px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase">
        {kind}
      </span>
      <span className="min-w-0 underline-offset-2 group-hover:underline">{source.label}</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export function Panel({
  title,
  count,
  children,
  actions,
}: {
  title: string;
  count?: number | string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-[8px] border border-[color:var(--line)] bg-white">
      <header className="flex items-center justify-between gap-3 border-b border-[color:var(--line)] px-4 py-3">
        <h2 className="flex min-w-0 items-baseline gap-2 text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
          <span className="truncate">{title}</span>
          {count != null ? (
            <span className="shrink-0 font-mono text-[12px] font-medium text-[var(--muted)] tabular-nums">
              {count}
            </span>
          ) : null}
        </h2>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <p className="text-[13px] leading-normal text-[var(--muted)]">{text}</p>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex items-center rounded-[4px] border border-[color:var(--line)] bg-white px-[5px] py-px font-mono text-[11px] leading-none font-medium text-[var(--muted)]">
      {children}
    </kbd>
  );
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="font-mono text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase">
        {label}
      </div>
      <div className="mt-1.5 font-mono text-[20px] leading-none font-medium tracking-[-0.02em] text-[var(--ink)] tabular-nums">
        {value}
      </div>
    </div>
  );
}
