"use client";

import { createContext, memo, useContext, useEffect, useMemo, useRef, type JSX } from "react";
import {
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import type { Investigation, Post, Risk } from "../types";
import { EmptyState, MonoAddr, shortAddr } from "../ui";
import {
  formatReach,
  layoutMentionMap,
  NODE_SIZE,
  stanceLabel,
  type MentionLayout,
  type Side,
} from "./model";

type GraphContextValue = {
  activeHandle: string | null;
  selectedWalletId: string | null;
  linked: ReadonlySet<string>;
  onToggleHandle: (handleKey: string) => void;
  onSelectWallet: (walletId: string) => void;
};

const GraphContext = createContext<GraphContextValue | null>(null);

const POSITION: Record<Side, Position> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
};

const SIDES: Side[] = ["top", "right", "bottom", "left"];

const RISK_COLOR = "#B3261E";
const SILVER = "#8A8F96";

function isRisk(value: unknown): value is Risk {
  return value === "high" || value === "medium" || value === "low" || value === "subject" || value === "unknown";
}

function isStance(value: unknown): value is Post["stance"] {
  return value === "flagging" || value === "promoting" || value === "neutral";
}

function isPlatform(value: unknown): value is Post["platform"] {
  return value === "x" || value === "telegram" || value === "reddit" || value === "forum";
}

function HiddenHandles({ type }: { type: "source" | "target" }) {
  return (
    <>
      {SIDES.map((side) => (
        <Handle key={`${type}-${side}`} id={side} type={type} position={POSITION[side]} isConnectable={false} />
      ))}
    </>
  );
}

function walletKicker(label: string, risk: Risk, subject: boolean): string {
  if (subject) return risk === "high" ? "Subject · high risk" : "Subject";
  if (risk === "high") return `${label} · high risk`;
  return label;
}

const WalletNode = memo(function WalletNode({ data }: NodeProps): JSX.Element {
  const graph = useContext(GraphContext);
  const walletId = String(data.walletId ?? "");
  const label = String(data.label ?? "Wallet");
  const address = String(data.address ?? "");
  const risk = isRisk(data.risk) ? data.risk : "unknown";
  const subject = data.subject === true;
  const selected = graph?.selectedWalletId === walletId;
  const dim = Boolean(graph?.activeHandle) && !graph?.linked.has(walletId) && !selected;
  const kicker = walletKicker(label, risk, subject);
  return (
    <div className={dim ? "soc-node-shell is-dim" : "soc-node-shell"}>
      <HiddenHandles type="target" />
      <button
        type="button"
        className="soc-node-hit nodrag nopan"
        aria-pressed={selected}
        aria-label={`Select ${kicker}, ${shortAddr(address)}`}
        onClick={() => graph?.onSelectWallet(walletId)}
      />
      <div
        className={[
          "soc-node",
          "soc-wallet",
          "soc-node-face",
          subject ? "is-subject" : "",
          !subject && risk === "high" ? "is-high" : "",
          selected ? "is-selected" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span className="soc-map-kicker">{kicker}</span>
        <span className="soc-map-addr">
          <MonoAddr address={address} chars={4} />
        </span>
      </div>
    </div>
  );
});

const AccountNode = memo(function AccountNode({ data }: NodeProps): JSX.Element {
  const graph = useContext(GraphContext);
  const handleKey = String(data.handleKey ?? "");
  const handle = String(data.handle ?? "unknown account");
  const platform = isPlatform(data.platform) ? data.platform : "forum";
  const stance = isStance(data.stance) ? data.stance : "neutral";
  const reach = typeof data.reach === "number" ? data.reach : 0;
  const active = graph?.activeHandle === handleKey;
  const dim = Boolean(graph?.activeHandle) && !active;
  const platformName = platform === "x" ? "X" : platform.charAt(0).toUpperCase() + platform.slice(1);
  return (
    <div className="soc-node-shell">
      <HiddenHandles type="source" />
      <button
        type="button"
        className={["soc-node", "soc-account", "nodrag", "nopan", active ? "is-on" : "", dim ? "is-dim" : ""]
          .filter(Boolean)
          .join(" ")}
        aria-pressed={active}
        aria-label={active ? `Clear filter for ${handle}` : `Filter posts from ${handle}`}
        title={handle}
        onClick={() => graph?.onToggleHandle(handleKey)}
      >
        <span className="soc-map-top">
          <span className="soc-badge">{platformName}</span>
          <span className={`soc-map-stance is-${stance}`}>{stanceLabel(stance)}</span>
        </span>
        <span className="soc-map-handle">{handle}</span>
        <span className="soc-map-reach">{formatReach(reach)} reach</span>
      </button>
    </div>
  );
});

const nodeTypes = { wallet: WalletNode, account: AccountNode };

function flowNodes(layout: MentionLayout): Node[] {
  const wallets: Node[] = layout.wallets.map((wallet) => ({
    id: wallet.id,
    type: "wallet",
    position: { x: wallet.x, y: wallet.y },
    data: {
      walletId: wallet.walletId,
      label: wallet.label,
      address: wallet.address,
      risk: wallet.risk,
      subject: wallet.subject,
    },
    style: { width: NODE_SIZE.wallet.w, height: NODE_SIZE.wallet.h, transition: "none" },
    draggable: false,
    selectable: false,
    focusable: false,
    deletable: false,
  }));
  const accounts: Node[] = layout.accounts.map((account) => ({
    id: account.id,
    type: "account",
    position: { x: account.x, y: account.y },
    data: {
      handleKey: account.handleKey,
      handle: account.handle,
      platform: account.platform,
      reach: account.reach,
      stance: account.stance,
    },
    style: { width: NODE_SIZE.account.w, height: NODE_SIZE.account.h, transition: "none" },
    draggable: false,
    selectable: false,
    focusable: false,
    deletable: false,
  }));
  return [...wallets, ...accounts];
}

function flowEdges(layout: MentionLayout, activeHandle: string | null): Edge[] {
  return layout.edges.map((edge) => {
    const color = edge.flagging ? RISK_COLOR : SILVER;
    const dim = activeHandle !== null && edge.handleKey !== activeHandle;
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceSide,
      targetHandle: edge.targetSide,
      type: "straight",
      selectable: false,
      focusable: false,
      deletable: false,
      interactionWidth: 0,
      style: {
        stroke: color,
        strokeWidth: edge.width,
        opacity: dim ? 0.28 : 1,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: dim ? (edge.flagging ? "#E4C4C1" : "#D5D7DA") : color,
        width: 16,
        height: 16,
      },
    };
  });
}

const FIT_PADDING = { top: "8%", right: "10%", bottom: "18%", left: "8%" } as const;

function MapTools() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  return (
    <div className="soc-zoom" role="group" aria-label="Map zoom">
      <button type="button" aria-label="Zoom out" onClick={() => void zoomOut({ duration: 0 })}>
        −
      </button>
      <button type="button" aria-label="Zoom in" onClick={() => void zoomIn({ duration: 0 })}>
        +
      </button>
      <button type="button" onClick={() => void fitView({ duration: 0, padding: FIT_PADDING })}>
        Fit
      </button>
    </div>
  );
}

function Flow({ nodes, edges }: { nodes: Node[]; edges: Edge[] }) {
  const { fitView } = useReactFlow();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = 0;
    const observer = new ResizeObserver(() => {
      const next = el.clientWidth;
      if (next < 8 || Math.abs(next - width) < 4) return;
      width = next;
      void fitView({ duration: 0, padding: FIT_PADDING });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fitView]);

  return (
    <div ref={ref} className="soc-flow">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ duration: 0, padding: FIT_PADDING }}
        minZoom={0.12}
        maxZoom={1.5}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        edgesReconnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elevateNodesOnSelect={false}
        zoomOnScroll={false}
        zoomOnPinch
        zoomOnDoubleClick={false}
        panOnScroll={false}
        preventScrolling={false}
        selectionOnDrag={false}
        deleteKeyCode={null}
      />
    </div>
  );
}

export function MentionMap({
  inv,
  activeHandle,
  selectedWalletId,
  onToggleHandle,
  onSelectWallet,
}: {
  inv: Investigation;
  activeHandle: string | null;
  selectedWalletId: string | null;
  onToggleHandle: (handleKey: string) => void;
  onSelectWallet: (walletId: string) => void;
}): JSX.Element {
  const layout = useMemo(() => layoutMentionMap(inv), [inv]);
  const nodes = useMemo(() => flowNodes(layout), [layout]);
  const edges = useMemo(() => flowEdges(layout, activeHandle), [layout, activeHandle]);
  const linked = useMemo(() => {
    const ids = new Set<string>();
    if (!activeHandle) return ids;
    for (const edge of layout.edges) {
      if (edge.handleKey === activeHandle) ids.add(edge.walletId);
    }
    return ids;
  }, [activeHandle, layout.edges]);
  const graph = useMemo<GraphContextValue>(
    () => ({ activeHandle, selectedWalletId, linked, onToggleHandle, onSelectWallet }),
    [activeHandle, selectedWalletId, linked, onToggleHandle, onSelectWallet],
  );

  if (layout.wallets.length === 0 && layout.accounts.length === 0) {
    return (
      <div className="soc-empty">
        <EmptyState text="No public mentions found." />
      </div>
    );
  }

  return (
    <GraphContext.Provider value={graph}>
      <div className="soc-map-canvas">
        <p className="sr-only">
          Accounts sit on the outer ring and point to the wallets they mention. Thicker lines mean higher reach.
          Flagging posts use a red line.
        </p>
        <ReactFlowProvider>
          <Flow nodes={nodes} edges={edges} />
          <MapTools />
        </ReactFlowProvider>
        <ul className="soc-legend" aria-label="Line legend">
          <li>
            <span className="soc-swatch" aria-hidden="true" />
            Mention
          </li>
          <li>
            <span className="soc-swatch is-flag" aria-hidden="true" />
            Flagging
          </li>
          <li>
            <span className="soc-swatch is-thick" aria-hidden="true" />
            Higher reach
          </li>
        </ul>
      </div>
    </GraphContext.Provider>
  );
}
