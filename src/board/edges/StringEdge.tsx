"use client";

import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type Edge, type EdgeProps } from "@xyflow/react";

export type StringEdgeData = {
  kind: "transfer" | "claim" | "inference";
  suspicious: boolean;
  downgraded: boolean;
  confidence: number | null;
  amount: string | null;
};

type StringEdgeType = Edge<StringEdgeData & Record<string, unknown>, "string">;

export default function StringEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<StringEdgeType>) {
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 8,
  });

  const kind = data?.kind ?? "transfer";
  const suspicious = Boolean(data?.suspicious);
  const color = suspicious ? "var(--risk)" : "var(--silver)";
  const dash = suspicious ? undefined : kind === "claim" ? "4 4" : kind === "inference" ? "1 4" : undefined;

  const chips: string[] = [];
  if (selected && kind === "transfer" && data?.amount) chips.push(data.amount);
  if (kind === "inference" && typeof data?.confidence === "number") {
    chips.push(`${Math.round(data.confidence * 100)}%`);
  }
  if (data?.downgraded) chips.push("downgraded");

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={20}
        style={{
          stroke: color,
          strokeWidth: selected ? 2.25 : 1.5,
          strokeDasharray: dash,
          strokeLinecap: kind === "inference" && !suspicious ? "round" : "butt",
          fill: "none",
        }}
        vectorEffect="non-scaling-stroke"
      />
      {chips.length > 0 ? (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
              pointerEvents: "none",
            }}
          >
            {chips.map((chip) => (
              <span
                key={chip}
                style={{
                  padding: "1px 5px",
                  border: "1px solid var(--line)",
                  borderRadius: 4,
                  background: "#fff",
                  color: "var(--text-2)",
                  fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
                  fontSize: 11,
                  fontVariantNumeric: "tabular-nums",
                  lineHeight: "14px",
                  whiteSpace: "nowrap",
                }}
              >
                {chip}
              </span>
            ))}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}
