import type { CSSProperties } from "react";
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type Edge, type EdgeProps } from "@xyflow/react";
import type { EdgeKind, EdgeStatus } from "@/contracts/types";

function stringPath(sourceX: number, sourceY: number, targetX: number, targetY: number): [string, number, number] {
  const dx = Math.abs(targetX - sourceX);
  const dy = Math.abs(targetY - sourceY);
  if (dy < 56 && dx > 300) {
    const bow = Math.min(96, 42 + dx * 0.02);
    const midX = (sourceX + targetX) / 2;
    const crest = Math.min(sourceY, targetY) - bow;
    return [`M ${sourceX} ${sourceY} Q ${midX} ${crest} ${targetX} ${targetY}`, midX, crest + bow * 0.35];
  }
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY });
  return [path, labelX, labelY];
}

export type StringFlowEdge = Edge<
  { kind: EdgeKind; status: EdgeStatus; caption: string; downgraded: boolean },
  "string"
>;

export function stringStyle(kind: EdgeKind): CSSProperties {
  if (kind === "transfer") return { stroke: "#2f343b", strokeWidth: 2 };
  if (kind === "claim") return { stroke: "#6d7580", strokeWidth: 2, strokeDasharray: "7 5" };
  return { stroke: "#a0a7b1", strokeWidth: 2, strokeDasharray: "1.2 7", strokeLinecap: "round" };
}

export function StringEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  style,
  markerEnd,
}: EdgeProps<StringFlowEdge>) {
  const [path, labelX, labelY] = stringPath(sourceX, sourceY, targetX, targetY);
  return (
    <>
      <BaseEdge id={id} path={path} style={{ ...style, ...stringStyle(data?.kind ?? "transfer") }} markerEnd={markerEnd} />
      {data?.caption ? (
        <EdgeLabelRenderer>
          <div
            className="aquila-string-label nodrag nopan"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            <span>{data.caption}</span>
            {data.downgraded ? <em>downgraded</em> : null}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}
