"use client";

import { useCallback, useMemo, useState, useEffect } from "react";
import { Controls, ReactFlow, type EdgeMouseHandler, useReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Investigation } from "@/investigate/types";
import { MonoAddr, RiskTag, SourceLink } from "@/investigate/ui";
import { useSelection, type Sel } from "@/investigate/selection";
import { buildMap, describeFocus, type MindEdge } from "./layout";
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
    const hit = inv.network.find((item) => item.id === sel.id);
    return hit ? `cluster:${hit.group}` : null;
  }
  if (sel.kind === "flow") return `flow:${sel.id}`;
  return null;
}

function DetailCard({
  detail,
  onClose,
}: {
  detail: NonNullable<ReturnType<typeof describeFocus>>;
  onClose: () => void;
}) {
  return (
    <aside className="aqm-detail nopan nowheel" aria-label="Selected on the map" aria-live="polite">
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
function Refit({ count }: { count: number }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fitView({ padding: { top: 28, right: 28, bottom: 56, left: 28 }, duration: 200 });
    }, 50);
    return () => window.clearTimeout(timer);
  }, [count, fitView]);
  return null;
}

export default function MindMap({ inv }: { inv: Investigation }) {
  const { sel, setSel } = useSelection();
  const [pin, setPin] = useState<{ id: string; invId: string } | null>(null);
  const [closed, setClosed] = useState<{ invId: string; key: string } | null>(null);
  const selKey = sel ? `${sel.kind}:${sel.id}` : "";
  const pinnedId = pin && pin.invId === inv.id ? pin.id : null;
  const closedKey = closed && closed.invId === inv.id ? closed.key : "";
  const followed = !pinnedId && sel && closedKey !== selKey ? focusFromSel(inv, sel) : null;
  const focusId = pinnedId ?? followed;

  const graph = useMemo(() => buildMap(inv), [inv]);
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
      setPin({ id, invId: inv.id });
      setClosed(null);
      setSel(toSel(selKind, selId));
    },
    [inv.id, setSel],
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
      <div className="aqm-canvas">
        <MindContext.Provider value={api}>
          <ReactFlow
            key={inv.id}
            nodes={graph.nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: { top: 28, right: 28, bottom: 56, left: 28 }, duration: 0 }}
            minZoom={0.35}
            maxZoom={1.6}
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
          >
            <Refit count={graph.nodes.length} />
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
      {detail ? <DetailCard detail={detail} onClose={dismiss} /> : null}
    </section>
  );
}
