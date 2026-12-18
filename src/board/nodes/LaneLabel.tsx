"use client";

import type { Node, NodeProps } from "@xyflow/react";

export type LaneNodeData = { label: string };

export default function LaneLabel({ data }: NodeProps<Node<LaneNodeData & Record<string, unknown>, "lane">>) {
  return (
    <div
      style={{
        display: "inline-block",
        paddingRight: 8,
        background: "var(--surface)",
        color: "var(--muted)",
        fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
        fontSize: 11,
        fontWeight: 500,
        letterSpacing: "0.06em",
        lineHeight: "16px",
        textTransform: "uppercase",
        whiteSpace: "nowrap",
        pointerEvents: "none",
      }}
    >
      {data.label}
    </div>
  );
}
