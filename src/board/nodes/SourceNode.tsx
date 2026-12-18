"use client";

import type { CSSProperties } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { SOURCE_WIDTH } from "../layout";
import CardButton from "./CardButton";

export type SourceNodeData = {
  eyebrow: string;
  title: string;
  risk: boolean;
  seed: boolean;
};

const mono = "var(--font-geist-mono), ui-monospace, monospace";
const sans = "var(--font-geist-sans), system-ui, sans-serif";

const titleStyle: CSSProperties = {
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
  marginTop: 4,
  color: "var(--ink)",
  fontFamily: sans,
  fontSize: 13,
  lineHeight: 1.35,
  wordBreak: "break-word",
};

export default function SourceNode({
  data,
  selected,
}: NodeProps<Node<SourceNodeData & Record<string, unknown>, "source">>) {
  const tone = data.risk ? "var(--risk)" : data.seed ? "var(--ink)" : "var(--muted)";

  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <CardButton selected={selected} risk={data.risk} seed={data.seed} width={SOURCE_WIDTH}>
        <span
          style={{
            display: "block",
            overflow: "hidden",
            color: tone,
            fontFamily: mono,
            fontSize: 11,
            fontWeight: 500,
            letterSpacing: "0.06em",
            lineHeight: "14px",
            textTransform: "uppercase",
            whiteSpace: "nowrap",
            textOverflow: "ellipsis",
          }}
        >
          {data.eyebrow}
        </span>
        <span style={titleStyle}>{data.title}</span>
      </CardButton>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </>
  );
}
