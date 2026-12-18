"use client";

import type { ReactNode } from "react";

export default function CardButton({
  selected,
  risk,
  seed,
  width,
  children,
}: {
  selected: boolean;
  risk: boolean;
  seed: boolean;
  width: number;
  children: ReactNode;
}) {
  const border = risk ? "var(--risk)" : seed ? "var(--ink)" : "var(--line)";
  const shadow = selected
    ? `${risk ? "0 0 0 3px rgba(179,38,30,.18)" : "0 0 0 3px rgba(91,96,104,.22)"}, var(--shadow)`
    : "var(--shadow)";

  return (
    <button
      type="button"
      aria-pressed={selected}
      className="aq-flow-card"
      style={{
        display: "block",
        width,
        boxSizing: "border-box",
        margin: 0,
        padding: "10px 12px",
        textAlign: "left",
        background: "#fff",
        border: `1px solid ${border}`,
        borderRadius: "var(--r-card, 8px)",
        boxShadow: shadow,
        cursor: "pointer",
        font: "inherit",
        color: "inherit",
      }}
    >
      {children}
    </button>
  );
}
