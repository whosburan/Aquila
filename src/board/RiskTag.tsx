import type { JSX, ReactNode } from "react";

export type RiskVariant = "high" | "medium" | "low" | "subject";

const VARIANT: Record<RiskVariant, { color: string; background: string; border: string }> = {
  high: {
    color: "var(--risk)",
    background: "var(--risk-bg)",
    border: "rgba(179, 38, 30, 0.25)",
  },
  medium: {
    color: "var(--accent)",
    background: "#F2F3F4",
    border: "var(--line)",
  },
  low: {
    color: "var(--text-2)",
    background: "#ffffff",
    border: "var(--line)",
  },
  subject: {
    color: "var(--ink)",
    background: "#ffffff",
    border: "var(--ink)",
  },
};

export default function RiskTag({
  variant,
  children,
}: {
  variant: RiskVariant;
  children: ReactNode;
}): JSX.Element {
  const tone = VARIANT[variant];
  return (
    <span
      className="inline-flex items-center rounded-[var(--r-control)] border px-2 py-0.5 text-[12px] font-medium leading-4"
      style={{ color: tone.color, background: tone.background, borderColor: tone.border }}
    >
      {children}
    </span>
  );
}
