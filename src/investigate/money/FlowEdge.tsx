"use client";

import { memo, type CSSProperties, type JSX } from "react";
import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, Position, type Edge, type EdgeProps } from "@xyflow/react";
import type { Flow } from "@/investigate/types";
import { useSelection } from "@/investigate/selection";
import { shortAddr } from "@/investigate/ui";

export type FlowEdgeData = {
  flow: Flow;
  dimmed: boolean;
  width: number;
  shift: number;
  fromAddress: string;
  toAddress: string;
};

export type MoneyFlowEdge = Edge<FlowEdgeData, "flow">;

function amountText(flow: Flow): string {
  const amount = flow.amount.trim();
  const token = flow.token.trim();
  if (!token || amount.toUpperCase().endsWith(token.toUpperCase())) return amount || token;
  return `${amount} ${token}`.trim();
}

function confidenceText(flow: Flow): string | null {
  if (flow.kind !== "likely-same-owner" || flow.confidence == null || Number.isNaN(flow.confidence)) {
    return null;
  }
  const percent = flow.confidence <= 1 ? Math.round(flow.confidence * 100) : Math.round(flow.confidence);
  return `${percent}%`;
}

function dashArray(kind: Flow["kind"]): string | undefined {
  if (kind === "likely-same-owner") return "4 4";
  if (kind === "bridge") return "1.2 5";
  return undefined;
}

function strokeColor(flow: Flow, selected: boolean): string {
  if (flow.suspicious) return "#B3261E";
  if (selected) return "#5B6068";
  return "#8A8F96";
}

function FlowEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
}: EdgeProps<MoneyFlowEdge>): JSX.Element | null {
  const { sel } = useSelection();
  if (!data?.flow) return null;

  const selected = sel?.kind === "flow" && sel.id === id;
  const faded = data.dimmed && !selected;
  const vertical = sourcePosition === Position.Top || sourcePosition === Position.Bottom;
  const shift = data.shift ?? 0;
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX: sourceX + (vertical ? shift : 0),
    sourceY: sourceY + (vertical ? 0 : shift),
    targetX: targetX + (vertical ? shift : 0),
    targetY: targetY + (vertical ? 0 : shift),
    sourcePosition,
    targetPosition,
    borderRadius: 8,
    offset: 20,
  });

  const color = strokeColor(data.flow, selected);
  const width = Math.min(4, selected ? data.width + 0.75 : data.width);
  const style: CSSProperties = {
    stroke: color,
    strokeWidth: width,
    strokeDasharray: dashArray(data.flow.kind),
    strokeLinecap: "round",
    strokeLinejoin: "round",
  };
  const confidence = confidenceText(data.flow);
  const bridge = data.flow.kind === "bridge";

  return (
    <>
      <g style={{ opacity: faded ? 0.25 : 1, transition: "opacity 150ms ease" }}>
        <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} interactionWidth={24} />
      </g>
      <EdgeLabelRenderer>
        <div
          className="pointer-events-none absolute flex items-center gap-1.5 rounded-[6px] border border-[color:var(--line)] bg-white px-1.5 py-0.5"
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            opacity: faded ? 0.25 : 1,
            transition: "opacity 150ms ease",
          }}
        >
          <span className="font-mono text-[11px] leading-none text-[var(--ink)] tabular-nums">
            {amountText(data.flow)}
          </span>
          {bridge ? <span className="font-mono text-[10px] leading-none text-[var(--muted)]">bridge</span> : null}
          {confidence ? (
            <span className="font-mono text-[10px] leading-none text-[var(--muted)] tabular-nums">{confidence}</span>
          ) : null}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

export const FlowEdge = memo(FlowEdgeComponent);

export function describeFlow(data: FlowEdgeData): string {
  const flow = data.flow;
  const from = shortAddr(data.fromAddress);
  const to = shortAddr(data.toAddress);
  const parts = [`${amountText(flow)} from ${from} to ${to}`];
  if (flow.suspicious) parts.push("Suspicious");
  if (flow.kind === "bridge") parts.push("Bridge");
  if (flow.kind === "likely-same-owner") {
    const confidence = confidenceText(flow);
    parts.push(confidence ? `Same owner, likely ${confidence}` : "Same owner, likely");
  }
  return parts.join(". ");
}
