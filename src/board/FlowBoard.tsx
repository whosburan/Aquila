"use client";

import { useEffect, useMemo, type CSSProperties } from "react";
import {
  Controls,
  Position,
  ReactFlow,
  ReactFlowProvider,
  ViewportPortal,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { CaseEdge, CaseNode } from "@/contracts/types";
import { isHighRisk, isSuspicious, shortAddr, type CaseView, type Selection } from "@/board/caseState";
import StringEdge, { type StringEdgeData } from "./edges/StringEdge";
import { LANE_LABEL_WIDTH, SOURCE_WIDTH, WALLET_WIDTH, isSourceKind, layoutBoard } from "./layout";
import Legend from "./Legend";
import LaneLabel, { type LaneNodeData } from "./nodes/LaneLabel";
import SourceNode, { type SourceNodeData } from "./nodes/SourceNode";
import WalletNode, { type WalletNodeData } from "./nodes/WalletNode";

const nodeTypes = {
  wallet: WalletNode,
  source: SourceNode,
  lane: LaneLabel,
};

const edgeTypes = {
  string: StringEdge,
};

const boardStyle: CSSProperties = {
  position: "relative",
  width: "100%",
  height: 480,
  boxSizing: "border-box",
  backgroundColor: "var(--surface)",
  backgroundImage: "var(--board-grid, radial-gradient(var(--dot) 1px, transparent 1px))",
  backgroundSize: "var(--board-grid-size, 20px 20px)",
  border: "1px solid var(--line)",
  borderRadius: 12,
  overflow: "hidden",
};

type WalletNodeType = Node<WalletNodeData & Record<string, unknown>, "wallet">;
type SourceNodeType = Node<SourceNodeData & Record<string, unknown>, "source">;
type LaneNodeType = Node<LaneNodeData & Record<string, unknown>, "lane">;
type BoardNode = WalletNodeType | SourceNodeType | LaneNodeType;
type BoardEdge = Edge<StringEdgeData & Record<string, unknown>, "string">;

function isLaneId(id: string): boolean {
  return id.startsWith("aq-lane-");
}

function sameAddress(address: string | undefined, seed: string | undefined): boolean {
  if (!address || !seed) return false;
  return address.toLowerCase() === seed.toLowerCase();
}

function walletEyebrow(node: CaseNode, seed: boolean, risk: boolean): string {
  if (risk) return `${(node.label?.category ?? "risk").toUpperCase()} · HIGH RISK`;
  if (seed) return "SUBJECT";
  return (node.label?.name || node.kind).toUpperCase();
}

function sourceEyebrow(node: CaseNode, seed: boolean, risk: boolean): string {
  if (risk) return `${(node.label?.category ?? "risk").toUpperCase()} · HIGH RISK`;
  if (seed) return "SUBJECT";
  return node.kind.toUpperCase();
}

function walletMeta(node: CaseNode, risk: boolean): string {
  const parts: string[] = [];
  if (node.label?.category && !risk) parts.push(node.label.category);
  if (node.kind === "contract" && node.meta?.verified === false) parts.push("unverified");
  return parts.join(" · ");
}

function amountText(edge: CaseEdge): string | null {
  if (edge.kind !== "transfer" || !edge.amount) return null;
  return `${edge.amount.value} ${edge.amount.token}`;
}

function edgeAria(edge: CaseEdge, suspicious: boolean): string {
  if (suspicious) return "Suspicious transfer";
  if (edge.kind === "claim") return edge.status === "downgraded" ? "Downgraded claim" : "Claim";
  if (edge.kind === "inference") {
    const pct = typeof edge.confidence === "number" ? ` ${Math.round(edge.confidence * 100)} percent` : "";
    return `Guess${pct}`;
  }
  return "Transfer";
}

function Canvas({
  data,
  selection,
  onSelect,
}: {
  data: CaseView;
  selection: Selection;
  onSelect: (selection: Selection) => void;
}) {
  const { fitView } = useReactFlow();
  const seed = data.seed?.address;

  const model = useMemo(() => {
    const nodes = (data.nodes ?? []).filter((node) => !node.hidden);
    const ids = new Set(nodes.map((node) => node.id));
    const edges = (data.edges ?? []).filter(
      (edge) => edge.status !== "rejected" && ids.has(edge.from) && ids.has(edge.to),
    );
    return { nodes, edges, layout: layoutBoard(nodes, edges) };
  }, [data.nodes, data.edges]);

  const layoutKey = model.layout.nodes.map((node) => `${node.id}:${node.x}:${node.y}`).join("|");

  const flowNodes = useMemo(() => {
    const placed = new Map(model.layout.nodes.map((node) => [node.id, node]));
    const cards: BoardNode[] = [];

    for (const node of model.nodes) {
      const at = placed.get(node.id);
      if (!at) continue;
      const risk = isHighRisk(node);
      const seedNode = sameAddress(node.address, seed);
      const selected = selection?.kind === "node" && selection.id === node.id;
      if (isSourceKind(node.kind)) {
        const source: SourceNodeType = {
          id: node.id,
          type: "source",
          position: { x: at.x, y: at.y },
          data: {
            eyebrow: sourceEyebrow(node, seedNode, risk),
            title: node.title,
            risk,
            seed: seedNode,
          },
          selected,
          draggable: false,
          connectable: false,
          deletable: false,
          zIndex: selected ? 6 : 3,
          initialWidth: SOURCE_WIDTH,
          initialHeight: 72,
          sourcePosition: Position.Right,
          targetPosition: Position.Left,
          ariaLabel: `${sourceEyebrow(node, seedNode, risk)} ${node.title}`,
        };
        cards.push(source);
      } else {
        const wallet: WalletNodeType = {
          id: node.id,
          type: "wallet",
          position: { x: at.x, y: at.y },
          data: {
            eyebrow: walletEyebrow(node, seedNode, risk),
            addressLine: node.address ? shortAddr(node.address) : node.title,
            fullAddress: node.address ?? "",
            meta: walletMeta(node, risk),
            risk,
            seed: seedNode,
          },
          selected,
          draggable: false,
          connectable: false,
          deletable: false,
          zIndex: selected ? 6 : 3,
          initialWidth: WALLET_WIDTH,
          initialHeight: 78,
          sourcePosition: Position.Right,
          targetPosition: Position.Left,
          ariaLabel: `${walletEyebrow(node, seedNode, risk)} ${node.address ? shortAddr(node.address) : node.title}`,
        };
        cards.push(wallet);
      }
    }

    const lanes: LaneNodeType[] = model.layout.lanes.map((lane) => ({
      id: `aq-lane-${lane.id}`,
      type: "lane",
      position: { x: 0, y: lane.y },
      data: { label: lane.id },
      draggable: false,
      selectable: false,
      connectable: false,
      deletable: false,
      zIndex: 4,
      initialWidth: LANE_LABEL_WIDTH,
      initialHeight: 16,
      style: { pointerEvents: "none", width: LANE_LABEL_WIDTH },
    }));

    return [...cards, ...lanes];
  }, [model, seed, selection]);

  const flowEdges = useMemo<BoardEdge[]>(() => {
    return model.edges.map((edge) => {
      const suspicious = isSuspicious(edge, model.nodes);
      const data: StringEdgeData & Record<string, unknown> = {
        kind: edge.kind,
        suspicious,
        downgraded: edge.status === "downgraded",
        confidence: typeof edge.confidence === "number" ? edge.confidence : null,
        amount: amountText(edge),
      };
      return {
        id: edge.id,
        type: "string",
        source: edge.from,
        target: edge.to,
        data,
        selected: selection?.kind === "edge" && selection.id === edge.id,
        zIndex: 1,
        deletable: false,
        reconnectable: false,
        ariaLabel: edgeAria(edge, suspicious),
      };
    });
  }, [model, selection]);

  useEffect(() => {
    if (!layoutKey) return;
    const frame = requestAnimationFrame(() => {
      void fitView({ padding: 0.18, duration: 0, maxZoom: 1.15 });
    });
    return () => cancelAnimationFrame(frame);
  }, [layoutKey, fitView]);

  return (
    <div style={{ width: "100%", height: "100%" }}>
      <ReactFlow<BoardNode, BoardEdge>
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodeClick={(_event, node) => {
          if (isLaneId(node.id)) return;
          onSelect({ kind: "node", id: node.id });
        }}
        onEdgeClick={(_event, edge) => onSelect({ kind: "edge", id: edge.id })}
        onPaneClick={() => onSelect(null)}
        fitView
        fitViewOptions={{ padding: 0.18, duration: 0, maxZoom: 1.15 }}
        minZoom={0.2}
        maxZoom={1.75}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesReconnectable={false}
        elementsSelectable
        selectionOnDrag={false}
        panOnDrag
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
        multiSelectionKeyCode={null}
        elevateEdgesOnSelect={false}
        zIndexMode="manual"
        proOptions={{ hideAttribution: true }}
        aria-label="Money flow"
      >
        <ViewportPortal>
          {model.layout.lanes.map((lane) => (
            <div
              key={lane.id}
              style={{
                position: "absolute",
                left: 0,
                top: lane.ruleY,
                width: lane.ruleWidth,
                height: 1,
                background: "var(--line)",
                pointerEvents: "none",
              }}
            />
          ))}
        </ViewportPortal>
        <Controls
          showZoom
          showFitView={false}
          showInteractive={false}
          position="top-right"
          orientation="vertical"
          aria-label="Zoom"
          className="aq-flow-zoom"
        />
      </ReactFlow>
    </div>
  );
}

export default function FlowBoard({
  data,
  selection,
  onSelect,
}: {
  data: CaseView;
  selection: Selection;
  onSelect: (selection: Selection) => void;
}) {
  const empty = (data.nodes ?? []).every((node) => node.hidden);

  return (
    <section className="aq-board" aria-label="Money flow map" style={boardStyle}>
      <style>{BOARD_CSS}</style>
      <ReactFlowProvider>
        <Canvas data={data} selection={selection} onSelect={onSelect} />
      </ReactFlowProvider>
      {empty ? <p className="aq-board-empty">No nodes yet.</p> : null}
      <Legend />
    </section>
  );
}

const BOARD_CSS = `
.aq-board {
  color-scheme: light;
}
.aq-board .react-flow {
  background: transparent;
  color-scheme: light;
}
.aq-board .react-flow__attribution {
  display: none;
}
.aq-board .react-flow__node {
  padding: 0;
  border: none;
  background: transparent;
  border-radius: 0;
  box-shadow: none;
  font-size: inherit;
}
.aq-board .react-flow__handle {
  width: 6px;
  height: 6px;
  background: transparent;
  border: none;
  opacity: 0;
  pointer-events: none;
}
.aq-board .react-flow__viewport-portal {
  z-index: 0;
  pointer-events: none;
}
.aq-board .react-flow__edge-interaction {
  cursor: pointer;
}
.aq-board .aq-flow-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.aq-board .aq-flow-zoom {
  margin: 12px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--r-control, 6px);
  box-shadow: var(--shadow);
}
.aq-board .aq-flow-zoom .react-flow__controls-button {
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-bottom: 1px solid var(--line);
  background: #fff;
  color: var(--ink);
}
.aq-board .aq-flow-zoom .react-flow__controls-button:last-child {
  border-bottom: none;
}
.aq-board .aq-flow-zoom .react-flow__controls-button:hover {
  background: var(--surface);
}
.aq-board .aq-flow-zoom .react-flow__controls-button svg {
  fill: currentColor;
}
.aq-board-empty {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: grid;
  place-items: center;
  margin: 0;
  color: var(--muted);
  font-family: var(--font-geist-sans), system-ui, sans-serif;
  font-size: 13px;
  pointer-events: none;
}
@keyframes aq-flow-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
.aq-flow-card {
  animation: aq-flow-in 200ms ease;
}
@media (prefers-reduced-motion: reduce) {
  .aq-flow-card {
    animation: none;
  }
}
@media (max-width: 899px) {
  .aq-board {
    min-width: 820px;
  }
}
`;
