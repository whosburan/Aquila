"use client";

import { createContext, useContext, type ReactNode } from "react";
import { Handle, Position, type NodeProps, type NodeTypes } from "@xyflow/react";
import { shortAddr } from "@/investigate/ui";
import { NODE_SIZE, type MindData, type MindNode } from "./layout";

type MindApi = {
  focusId: string | null;
  pick: (id: string, selKind: string, selId: string) => void;
};

export const MindContext = createContext<MindApi | null>(null);

function useMind(): MindApi {
  const value = useContext(MindContext);
  if (!value) {
    throw new Error("Investigation map nodes must render inside MindMap.");
  }
  return value;
}

const PORT = {
  width: 1,
  height: 1,
  minWidth: 0,
  minHeight: 0,
  opacity: 0,
  pointerEvents: "none" as const,
  border: "none",
  background: "transparent",
};

const SIDES = [
  ["left", Position.Left],
  ["right", Position.Right],
  ["top", Position.Top],
  ["bottom", Position.Bottom],
] as const;

function Ports() {
  return (
    <>
      {SIDES.flatMap(([side, position]) => [
        <Handle
          key={`s-${side}`}
          id={`s-${side}`}
          type="source"
          position={position}
          isConnectable={false}
          tabIndex={-1}
          aria-hidden
          className="aqm-port"
          style={PORT}
        />,
        <Handle
          key={`t-${side}`}
          id={`t-${side}`}
          type="target"
          position={position}
          isConnectable={false}
          tabIndex={-1}
          aria-hidden
          className="aqm-port"
          style={PORT}
        />,
      ])}
    </>
  );
}

function Shell({
  id,
  data,
  label,
  children,
}: {
  id: string;
  data: MindData;
  label: string;
  children: ReactNode;
}) {
  const { focusId, pick } = useMind();
  const size = NODE_SIZE[data.kind];
  const pressed = focusId === id;
  return (
    <div
      className="aqm-node-wrap"
      data-depth={data.depth}
      style={{ width: size.width, height: size.height }}
    >
      <Ports />
      <button
        type="button"
        className="aqm-node"
        data-kind={data.kind}
        data-tone={data.tone}
        data-pressed={pressed ? "true" : "false"}
        aria-pressed={pressed}
        aria-label={label}
        onClick={() => pick(id, data.selKind, data.selId)}
      >
        {children}
      </button>
    </div>
  );
}

function Kicker({ data }: { data: MindData }) {
  const markSubjectRisk = data.tone === "subject" && data.risk === "high";
  return (
    <span className="aqm-kicker">
      {data.eyebrow}
      {markSubjectRisk ? <span className="aqm-risk"> · high risk</span> : null}
    </span>
  );
}

function SubjectNode({ id, data }: NodeProps<MindNode>) {
  const label = [data.eyebrow, data.risk === "high" ? "high risk" : "", data.title, data.address]
    .filter(Boolean)
    .join(", ");
  return (
    <Shell id={id} data={data} label={label}>
      <Kicker data={data} />
      {data.address ? <span className="aqm-addr">{shortAddr(data.address)}</span> : null}
      {data.title ? <span className="aqm-meta aqm-clamp">{data.title}</span> : null}
      {data.meta ? <span className="aqm-meta">{data.meta}</span> : null}
    </Shell>
  );
}

function BranchNode({ id, data }: NodeProps<MindNode>) {
  const count = data.title;
  return (
    <Shell id={id} data={data} label={`${data.eyebrow}, ${count}`}>
      <span className="aqm-kicker">{data.eyebrow}</span>
      <span className="aqm-count">{count}</span>
    </Shell>
  );
}

function WalletNode({ id, data }: NodeProps<MindNode>) {
  const label = [data.eyebrow, data.address ? shortAddr(data.address) : "", data.meta]
    .filter(Boolean)
    .join(", ");
  return (
    <Shell id={id} data={data} label={label}>
      <Kicker data={data} />
      {data.address ? <span className="aqm-addr">{shortAddr(data.address)}</span> : null}
      {data.meta ? <span className="aqm-meta aqm-clamp">{data.meta}</span> : null}
    </Shell>
  );
}

function PostNode({ id, data }: NodeProps<MindNode>) {
  return (
    <Shell id={id} data={data} label={`${data.eyebrow} post by ${data.title}`}>
      <Kicker data={data} />
      <span className="aqm-handle">{data.title}</span>
      {data.meta ? <span className="aqm-meta aqm-clamp">{data.meta}</span> : null}
    </Shell>
  );
}

function ClusterNode({ id, data }: NodeProps<MindNode>) {
  const label = [data.eyebrow, data.title, data.meta].filter(Boolean).join(", ");
  return (
    <Shell id={id} data={data} label={label}>
      <Kicker data={data} />
      <span className="aqm-handle">{data.title}</span>
      {data.meta ? <span className="aqm-meta aqm-clamp">{data.meta}</span> : null}
    </Shell>
  );
}

export const nodeTypes = {
  subject: SubjectNode,
  branch: BranchNode,
  wallet: WalletNode,
  post: PostNode,
  cluster: ClusterNode,
} satisfies NodeTypes;
