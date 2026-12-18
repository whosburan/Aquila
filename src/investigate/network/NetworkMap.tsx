"use client";

import { useEffect, useMemo } from "react";
import {
  Background,
  BackgroundVariant,
  MarkerType,
  Panel as FlowPanel,
  ReactFlow,
  type Edge,
  type Node,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Investigation, NetworkHit, Wallet } from "@/investigate/types";
import { shortAddr } from "@/investigate/ui";
import {
  GROUP_LABEL,
  QUERY_KIND_LABEL,
  confidencePct,
  hostFromUrl,
  isNetGroup,
  redactPerson,
  type NetGroup,
} from "./groups";
import { layoutNetwork, type MapBox } from "./layout";
import { networkNodeTypes } from "./nodes";
import { entityHeading, findWallet, linkedWalletIds } from "./relate";

const FIT = { padding: 0.14, duration: 0, maxZoom: 1, minZoom: 0.4 } as const;

function keepPointer() {
  // React Flow ignores clicks unless a node is selectable, draggable, or has a click handler.
}

function port(dx: number, dy: number): "top" | "right" | "bottom" | "left" {
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "bottom" : "top";
}

function chipWidth(shown: string, high: boolean): number {
  const extra = high ? 40 : 0;
  return Math.min(176, Math.max(96, 20 + Math.ceil(shown.length * 7.2) + extra));
}

function entityName(inv: Investigation): string {
  return entityHeading(inv).title;
}

function MapTools({ signature }: { signature: string }) {
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void fitView(FIT);
    });
    return () => cancelAnimationFrame(frame);
  }, [signature, fitView]);

  return (
    <FlowPanel position="top-right">
      <div className="aq-zoom" role="group" aria-label="Map zoom">
        <button type="button" aria-label="Zoom in" onClick={() => void zoomIn({ duration: 0 })}>
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => void zoomOut({ duration: 0 })}>
          −
        </button>
        <button type="button" aria-label="Fit map" onClick={() => void fitView(FIT)}>
          Fit
        </button>
      </div>
    </FlowPanel>
  );
}

function toNode(
  box: MapBox,
  inv: Investigation,
  hits: Map<string, NetworkHit>,
  wallets: Wallet[],
): Node {
  const base = {
    id: box.id,
    type: box.kind,
    position: { x: box.x, y: box.y },
    width: box.w,
    height: box.h,
    initialWidth: box.w,
    initialHeight: box.h,
    origin: [0.5, 0.5] as [number, number],
    style: { width: box.w, height: box.h },
    draggable: false,
    selectable: false,
    connectable: false,
    focusable: false,
    deletable: false,
  };

  if (box.kind === "entity") {
    return {
      ...base,
      zIndex: 4,
      data: {
        name: entityName(inv),
        kind: QUERY_KIND_LABEL[inv.queryKind],
        subjectId: inv.subjectWalletId || inv.id,
      },
    };
  }

  if (box.kind === "hub" && box.group) {
    const count = hubCountNumber(box.group, hits);
    const noun = count === 1 ? "hit" : "hits";
    return {
      ...base,
      zIndex: 3,
      ariaRole: "group",
      ariaLabel: `${GROUP_LABEL[box.group]}, ${count} ${noun}`,
      data: {
        label: GROUP_LABEL[box.group],
        count,
      },
    };
  }

  if (box.kind === "hit" && box.hitId) {
    const hit = hits.get(box.hitId);
    const title = hit ? redactPerson(hit, hit.title) : "Hit";
    const host = hit ? hostFromUrl(hit.source.url) : "";
    return {
      ...base,
      zIndex: 2,
      data: {
        hitId: box.hitId,
        title,
        host,
        pct: hit ? confidencePct(hit.confidence) : 0,
        sanctions: hit?.group === "sanctions",
      },
    };
  }

  const walletId = box.walletId ?? "";
  const wallet = findWallet(wallets, walletId);
  const address = wallet?.address ?? walletId;
  const shown = shortAddr(address);
  return {
    ...base,
    zIndex: 2,
    data: {
      walletId,
      shown,
      high: wallet?.risk === "high",
    },
  };
}

function hubCountNumber(group: NetGroup, hits: Map<string, NetworkHit>): number {
  let count = 0;
  for (const hit of hits.values()) {
    if (hit.group === group) count += 1;
  }
  return count;
}

export default function NetworkMap({
  inv,
  hits,
  groups,
}: {
  inv: Investigation;
  hits: NetworkHit[];
  groups: NetGroup[];
}) {
  const model = useMemo(() => {
    const wallets = inv.wallets ?? [];
    const visible = hits.filter((hit) => isNetGroup(hit.group));
    const byId = new Map(visible.map((hit) => [hit.id, hit]));
    const placed = layoutNetwork({
      activeGroups: groups,
      hits: visible.map((hit) => ({
        id: hit.id,
        group: hit.group,
        confidence: hit.confidence,
        wallets: linkedWalletIds(wallets, hit.relatesTo),
      })),
      walletWidth: (id) => {
        const wallet = findWallet(wallets, id);
        const shown = shortAddr(wallet?.address ?? id);
        return chipWidth(shown, wallet?.risk === "high");
      },
    });
    const at = new Map(placed.nodes.map((node) => [node.id, node]));
    const nodes = placed.nodes.map((box) => toNode(box, inv, byId, wallets));
    const edges: Edge[] = placed.edges.flatMap((link) => {
      const source = at.get(link.source);
      const target = at.get(link.target);
      if (!source || !target) return [];
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      const edge: Edge = {
        id: link.id,
        source: link.source,
        target: link.target,
        sourceHandle: `${port(dx, dy)}-out`,
        targetHandle: `${port(-dx, -dy)}-in`,
        selectable: false,
        focusable: false,
        deletable: false,
        style: { stroke: "#8A8F96", strokeWidth: 1.5 },
      };
      if (link.arrow) {
        edge.markerEnd = { type: MarkerType.ArrowClosed, color: "#8A8F96", width: 16, height: 16 };
      }
      return [edge];
    });
    return {
      nodes,
      edges,
      signature: placed.nodes.map((node) => node.id).join("|"),
    };
  }, [inv, hits, groups]);

  return (
    <div className="aq-net-canvas">
      <ReactFlow
        nodes={model.nodes}
        edges={model.edges}
        onNodeClick={keepPointer}
        nodeTypes={networkNodeTypes}
        nodeOrigin={[0.5, 0.5]}
        className="light"
        fitView
        fitViewOptions={FIT}
        minZoom={0.35}
        maxZoom={1.4}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        elementsSelectable={false}
        edgesFocusable={false}
        zoomOnScroll={false}
        zoomOnDoubleClick={false}
        zoomOnPinch
        panOnScroll={false}
        selectionOnDrag={false}
        deleteKeyCode={null}
        multiSelectionKeyCode={null}
        proOptions={{ hideAttribution: false }}
        aria-label="Public network map"
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#E1E1E1" bgColor="#FAFAFA" />
        <MapTools signature={model.signature} />
        <FlowPanel position="bottom-left">
          <div className="aq-legend">
            <span className="aq-legend-item">
              <span className="aq-legend-line" aria-hidden="true" />
              Source link
            </span>
            <span className="aq-legend-item">
              <span className="aq-legend-swatch" aria-hidden="true" />
              Sanctions
            </span>
            <span>Drag to pan</span>
          </div>
        </FlowPanel>
      </ReactFlow>
    </div>
  );
}
