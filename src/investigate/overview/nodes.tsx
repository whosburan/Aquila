"use client";

import { createContext, useContext, type ReactNode } from "react";
import { Handle, Position, type NodeProps, type NodeTypes } from "@xyflow/react";
import { shortAddr } from "@/investigate/ui";
import { NODE_SIZE, type MindData, type MindIcon, type MindNode } from "./layout";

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

const ICON: Record<MindIcon, ReactNode> = {
  wallet: <path d="M2.5 4.5h10a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 1 12V4a1.5 1.5 0 0 1 1.5-1.5H11M11 9h.01" />,
  bridge: <path d="M1 11.500h14M3 11.500V7c3 2 7 2 10 0v4.500M8 8.500v3" />,
  exchange: <path d="M2 6h11l-3-3M14 10H3l3 3" />,
  bitcoin: <path d="M5 2.500h4.200a2.6 2.6 0 0 1 0 5.200H5zM5 7.700h5a2.9 2.9 0 0 1 0 5.800H5zM5 2.500v11M7 1v1.500M7 13.500V15" />,
  x: <path d="M2.5 2.500l11 11M13.5 2.500l-11 11" />,
  web: <path d="M8 1.500a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM1.5 8h13M8 1.500c2 2 2.6 4 2.6 6.500S10 12.5 8 14.500C6 12.5 5.4 10.5 5.4 8S6 3.5 8 1.500z" />,
  official: <path d="M8 1.5 2 4v1.500h12V4zM3.5 5.500V12M6.5 5.500V12M9.5 5.500V12M12.5 5.500V12M1.5 14h13" />,
  list: <path d="M5.5 4h8.500M5.5 8h8.500M5.5 12h8.500M2 4h.01M2 8h.01M2 12h.01" />,
};

function Icon({ name }: { name: MindIcon }) {
  return (
    <span className="aqm-icon" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {ICON[name]}
      </svg>
    </span>
  );
}

/** Every card is a button that opens its details. The arrow says so. */
function Card({ id, data, label, children }: { id: string; data: MindData; label: string; children: ReactNode }) {
  const { focusId, pick } = useMind();
  const size = NODE_SIZE[data.kind];
  const pressed = focusId === id;
  return (
    <div className="aqm-node-wrap" data-depth={data.depth} style={{ width: size.width, height: size.height }}>
      <Ports />
      <button
        type="button"
        className="aqm-node nopan"
        data-kind={data.kind}
        data-tone={data.tone}
        data-icon={data.icon}
        data-weak={data.warning ? "true" : undefined}
        data-pressed={pressed ? "true" : "false"}
        aria-pressed={pressed}
        aria-label={`${label}. Show details`}
        onClick={() => pick(id, data.selKind, data.selId)}
      >
        <Icon name={data.icon} />
        <span className="aqm-body">{children}</span>
        <svg className="aqm-go" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

function SubjectNode({ id, data }: NodeProps<MindNode>) {
  const named = data.title && !data.title.startsWith("0x") ? data.title : "";
  return (
    <Card id={id} data={data} label={["Traced wallet", data.address, named].filter(Boolean).join(", ")}>
      <span className="aqm-kicker">{data.eyebrow}</span>
      {data.address ? <span className="aqm-addr">{shortAddr(data.address)}</span> : null}
      {named ? <span className="aqm-meta aqm-clamp">{named}</span> : null}
    </Card>
  );
}

function BranchNode({ id, data }: NodeProps<MindNode>) {
  return (
    <Card id={id} data={data} label={`${data.eyebrow}, ${data.title}`}>
      <span className="aqm-kicker">{data.eyebrow}</span>
      <span className="aqm-count">{data.title}</span>
    </Card>
  );
}

function WalletNode({ id, data }: NodeProps<MindNode>) {
  return (
    <Card id={id} data={data} label={[data.eyebrow, shortAddr(data.address), data.meta].filter(Boolean).join(", ")}>
      <span className="aqm-kicker">{data.eyebrow}</span>
      <span className="aqm-addr">{shortAddr(data.address)}</span>
      {data.meta ? <span className="aqm-meta">{data.meta}</span> : null}
    </Card>
  );
}

function SourceNode({ id, data }: NodeProps<MindNode>) {
  return (
    <Card id={id} data={data} label={[data.eyebrow, data.title, data.warning].filter(Boolean).join(", ")}>
      <span className="aqm-kicker">
        <span className="aqm-host">{data.eyebrow}</span>
        {data.warning ? <em>{data.warning}</em> : null}
      </span>
      <span className="aqm-says">{data.title}</span>
    </Card>
  );
}

export const nodeTypes = {
  subject: SubjectNode,
  branch: BranchNode,
  wallet: WalletNode,
  post: SourceNode,
  cluster: SourceNode,
} satisfies NodeTypes;
