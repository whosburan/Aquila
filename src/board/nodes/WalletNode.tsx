"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { WALLET_WIDTH } from "../layout";
import CardButton from "./CardButton";

export type WalletNodeData = {
  eyebrow: string;
  addressLine: string;
  fullAddress: string;
  meta: string;
  risk: boolean;
  seed: boolean;
};

const mono = "var(--font-geist-mono), ui-monospace, monospace";
const sans = "var(--font-geist-sans), system-ui, sans-serif";

export default function WalletNode({
  data,
  selected,
}: NodeProps<Node<WalletNodeData & Record<string, unknown>, "wallet">>) {
  const tone = data.risk ? "var(--risk)" : data.seed ? "var(--ink)" : "var(--muted)";

  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <CardButton selected={selected} risk={data.risk} seed={data.seed} width={WALLET_WIDTH}>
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
        <span
          title={data.fullAddress || undefined}
          style={{
            display: "block",
            marginTop: 4,
            overflow: "hidden",
            color: "var(--ink)",
            fontFamily: mono,
            fontSize: 13,
            lineHeight: "16px",
            whiteSpace: "nowrap",
            textOverflow: "ellipsis",
          }}
        >
          {data.addressLine}
        </span>
        {data.meta ? (
          <span
            style={{
              display: "block",
              marginTop: 4,
              color: "var(--text-2)",
              fontFamily: sans,
              fontSize: 12,
              lineHeight: "16px",
            }}
          >
            {data.meta}
          </span>
        ) : null}
      </CardButton>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </>
  );
}
