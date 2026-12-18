"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Controls, getViewportForBounds, ReactFlow, type EdgeMouseHandler, useReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Investigation } from "@/investigate/types";
import { MonoAddr, RiskTag, SourceLink } from "@/investigate/ui";
import { useSelection, type Sel } from "@/investigate/selection";
import { useStable } from "@/investigate/stable";
import { buildMap, describeFocus, NODE_SIZE, type MindEdge, type MindNode } from "./layout";
import { MindContext, nodeTypes } from "./nodes";
import "./mindmap.css";

const LEGEND = [
  { label: "Main trail", color: "#B3261E", dash: undefined, cap: "butt" as const },
  { label: "Transfer", color: "#8A8F96", dash: undefined, cap: "butt" as const },
  { label: "Post on X", color: "#8A8F96", dash: "0.1 3.2", cap: "round" as const },
  { label: "Web source", color: "#8A8F96", dash: "6 3", cap: "butt" as const },
];

function toSel(kind: string, id: string): Sel {
  if (!id) return null;
  if (
    kind === "wallet" ||
    kind === "flow" ||
    kind === "post" ||
    kind === "hit" ||
    kind === "subject"
  ) {
    return { kind, id };
  }
  return null;
}

function openSection(hash: "money" | "social" | "network") {
  window.location.hash = hash;
}

function focusFromSel(inv: Investigation, sel: NonNullable<Sel>): string | null {
  if (sel.kind === "subject") return "subject";
  if (sel.kind === "wallet") {
    return sel.id === inv.subjectWalletId ? "subject" : `wallet:${sel.id}`;
  }
  if (sel.kind === "post") return `post:${sel.id}`;
  if (sel.kind === "hit") {
    return `hit:${sel.id}`;
  }
  if (sel.kind === "flow") return `flow:${sel.id}`;
  return null;
}

/** Wallets are on the right and sources on the left, so details open across from the card that was clicked. */
function besideFocus(id: string | null): "left" | "right" {
  return id && /^(wallet:|flow:|branch:money)/.test(id) ? "left" : "right";
}

function DetailCard({
  detail,
  side,
  onClose,
}: {
  detail: NonNullable<ReturnType<typeof describeFocus>>;
  side: "left" | "right";
  onClose: () => void;
}) {
  return (
    <aside className="aqm-detail nopan nowheel" data-side={side} aria-label="Selected on the map" aria-live="polite">
      <div className="aqm-detail-top">
        <p className="aqm-kicker">{detail.eyebrow}</p>
        <button type="button" className="aqm-close" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="aqm-detail-title">
        {detail.risk ? <RiskTag risk={detail.risk} /> : null}
        {detail.title ? (
          detail.titleMono ? (
            <p className="aqm-amount">{detail.title}</p>
          ) : (
            <p className="aqm-heading">{detail.title}</p>
          )
        ) : null}
      </div>
      {detail.address ? (
        <div className="aqm-detail-addr">
          <MonoAddr address={detail.address} />
        </div>
      ) : null}
      {detail.facts.length > 0 ? (
        <dl className="aqm-dl">
          {detail.facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.address ? <MonoAddr address={fact.value} /> : fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {detail.note ? <p className="aqm-note">{detail.note}</p> : null}
      {detail.sources.length > 0 ? (
        <ul className="aqm-sources">
          {detail.sources.map((source) => (
            <li key={`${source.kind}:${source.url}:${source.label}`}>
              <SourceLink source={source} />
            </li>
          ))}
        </ul>
      ) : null}
      <button type="button" className="aqm-action" onClick={() => openSection(detail.hash)}>
        {detail.action}
      </button>
    </aside>
  );
}

function Legend() {
  return (
    <ul className="aqm-legend" aria-label="Map legend">
      {LEGEND.map((item) => (
        <li key={item.label}>
          <svg width="18" height="8" viewBox="0 0 18 8" aria-hidden="true">
            <line
              x1="1"
              y1="4"
              x2="17"
              y2="4"
              stroke={item.color}
              strokeWidth="2"
              strokeDasharray={item.dash}
              strokeLinecap={item.cap}
            />
          </svg>
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** Cards arrive one by one while a case builds. Keep all of them in view. */
const ZOOM = { min: 0.25, max: 1.2 };
const PADDING = { top: "20px", right: "20px", bottom: "64px", left: "20px" } as const;

/**
 * Keeps the whole map in view as cards arrive and the window changes size. React Flow's own fitView
 * waits for the next change to the cards, which after the last one never comes.
 */
function Refit({ nodes, canvas }: { nodes: MindNode[]; canvas: RefObject<HTMLDivElement | null> }) {
  const { setViewport } = useReactFlow();
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const box = entry.contentRect;
      setSize({ width: Math.round(box.width), height: Math.round(box.height) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [canvas]);
  const latest = useRef(nodes);
  useEffect(() => {
    latest.current = nodes;
  }, [nodes]);
  const count = nodes.length;
  useEffect(() => {
    if (!width || !height || count === 0) return;
    // A card's position is its center.
    const boxes = latest.current.map((node) => {
      const size = NODE_SIZE[node.data.kind];
      return { x: node.position.x - size.width / 2, y: node.position.y - size.height / 2, ...size };
    });
    const x = Math.min(...boxes.map((box) => box.x));
    const y = Math.min(...boxes.map((box) => box.y));
    const bounds = {
      x,
      y,
      width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
      height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
    };
    void setViewport(getViewportForBounds(bounds, width, height, ZOOM.min, ZOOM.max, PADDING), { duration: 200 });
  }, [count, width, height, setViewport]);
  return null;
}

export default function MindMap({ inv }: { inv: Investigation }) {
  const { sel, setSel } = useSelection();
  const canvas = useRef<HTMLDivElement>(null);
  const [pin, setPin] = useState<{ id: string; invId: string } | null>(null);
  const [closed, setClosed] = useState<{ invId: string; key: string } | null>(null);
  const selKey = sel ? `${sel.kind}:${sel.id}` : "";
  const pinnedId = pin && pin.invId === inv.id ? pin.id : null;
  const closedKey = closed && closed.invId === inv.id ? closed.key : "";
  const followed = !pinnedId && sel && closedKey !== selKey ? focusFromSel(inv, sel) : null;
  const focusId = pinnedId ?? followed;

  const graph = useStable(useMemo(() => buildMap(inv), [inv]));
  const detail = useMemo(() => describeFocus(inv, focusId), [inv, focusId]);

  const edges = useMemo(() => {
    return graph.edges.map((edge) => {
      const flowId = edge.data?.flowId;
      const active = Boolean(flowId) && focusId === `flow:${flowId}`;
      if (!active) return edge;
      return {
        ...edge,
        style: { ...edge.style, strokeWidth: 2.25 },
      };
    });
  }, [graph.edges, focusId]);

  const pick = useCallback(
    (id: string, selKind: string, selId: string) => {
      // A second click on the open card closes it.
      if (focusId === id) {
        setPin(null);
        setClosed({ invId: inv.id, key: `${selKind}:${selId}` });
        return;
      }
      setPin({ id, invId: inv.id });
      setClosed(null);
      setSel(toSel(selKind, selId));
    },
    [inv.id, setSel, focusId],
  );

  const api = useMemo(() => ({ focusId, pick }), [focusId, pick]);

  const onEdgeClick = useCallback<EdgeMouseHandler<MindEdge>>(
    (event, edge) => {
      event.stopPropagation();
      const flowId = edge.data?.flowId;
      if (!flowId) return;
      setPin({ id: `flow:${flowId}`, invId: inv.id });
      setClosed(null);
      setSel({ kind: "flow", id: flowId });
    },
    [inv.id, setSel],
  );

  const dismiss = useCallback(() => {
    setPin(null);
    setClosed(selKey ? { invId: inv.id, key: selKey } : null);
  }, [inv.id, selKey]);

  return (
    <section className="aqm" aria-label="Investigation map">
      <div className="aqm-canvas" ref={canvas}>
        <MindContext.Provider value={api}>
          <ReactFlow
            key={inv.id}
            nodes={graph.nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            minZoom={0.25}
            maxZoom={1.2}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            elementsSelectable={false}
            edgesFocusable={false}
            edgesReconnectable={false}
            panOnDrag
            zoomOnScroll={false}
            zoomOnDoubleClick={false}
            selectionOnDrag={false}
            deleteKeyCode={null}
            proOptions={{ hideAttribution: true }}
            onEdgeClick={onEdgeClick}
            onNodeClick={() => undefined}
            onPaneClick={dismiss}
          >
            <Refit nodes={graph.nodes} canvas={canvas} />
            <Controls
              showInteractive={false}
              position="top-right"
              aria-label="Map zoom"
              fitViewOptions={{ padding: 0.15, duration: 0 }}
            />
          </ReactFlow>
        </MindContext.Provider>
      </div>
      <Legend />
      {detail ? <DetailCard detail={detail} side={besideFocus(focusId)} onClose={dismiss} /> : null}
    </section>
  );
}
