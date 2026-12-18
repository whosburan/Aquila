"use client";

import { useEffect, useMemo, useState, type JSX } from "react";
import {
  Background,
  BackgroundVariant,
  MarkerType,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  ViewportPortal,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Chain, Flow, Investigation, Wallet } from "@/investigate/types";
import { useSelection } from "@/investigate/selection";
import { fixedCard } from "@/investigate/stable";
import { EmptyState } from "@/investigate/ui";
import { FlowEdge, describeFlow, type FlowEdgeData } from "./FlowEdge";
import { WalletNode, type WalletNodeData } from "./WalletNode";
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  flowStrokeWidth,
  layoutMoney,
  traceBackToSubject,
  type MoneyLayout,
} from "./moneyLayout";

const nodeTypes = { wallet: WalletNode, spacer: SpacerNode };
const edgeTypes = { flow: FlowEdge };

type ChainFilter = "all" | Chain;

const CHAINS: Array<{ id: ChainFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "ethereum", label: "ETH" },
  { id: "arbitrum", label: "ARB" },
  { id: "bitcoin", label: "BTC" },
];

const MIN_AMOUNTS = [
  { value: 0, label: "Any amount" },
  { value: 1000, label: "≥ $1,000" },
  { value: 10000, label: "≥ $10,000" },
  { value: 100000, label: "≥ $100,000" },
];

const chip =
  "inline-flex h-8 items-center rounded-[6px] border px-2.5 text-[13px] font-medium transition-[color,background-color,border-color] duration-150 ease-[ease] motion-reduce:transition-none";
const chipOn = "border-[color:var(--ink)] bg-[var(--ink)] text-white";
const chipOff =
  "border-[color:var(--line-strong)] bg-white text-[var(--text-2)] hover:border-[color:var(--accent)]";

function SpacerNode(): JSX.Element {
  return <div aria-hidden="true" className="pointer-events-none h-px w-px opacity-0" />;
}

function markerColor(flow: Flow, selected: boolean): string {
  if (flow.suspicious) return "#B3261E";
  if (selected) return "#5B6068";
  return "#8A8F96";
}

/** Lines shown before "Show all": enough to read the case, few enough to read the cards. */
const TOP_FLOWS = 9;

function visibleGraph(
  inv: Investigation,
  chain: ChainFilter,
  onlySuspicious: boolean,
  minUsd: number,
  everything: boolean,
): { wallets: Wallet[]; flows: Flow[] } {
  const allWallets = inv.wallets ?? [];
  const chainWallets = chain === "all" ? allWallets : allWallets.filter((wallet) => wallet.chain === chain);
  const ids = new Set(chainWallets.map((wallet) => wallet.id));
  let flows = (inv.flows ?? []).filter(
    (flow) => ids.has(flow.from) && ids.has(flow.to) && (Number.isFinite(flow.usd) ? flow.usd : 0) >= minUsd,
  );
  if (onlySuspicious) flows = flows.filter((flow) => flow.suspicious);
  else if (!everything && flows.length > TOP_FLOWS + 3) {
    const largest = new Set([...flows].sort((a, b) => b.usd - a.usd).slice(0, TOP_FLOWS).map((flow) => flow.id));
    // Keep the way from the traced wallet to each large flow, so nothing floats on its own.
    const parents = new Set(flows.filter((flow) => largest.has(flow.id)).map((flow) => flow.from));
    flows = flows.filter(
      (flow) => flow.suspicious || largest.has(flow.id) || (flow.from === inv.subjectWalletId && parents.has(flow.to)),
    );
  } else if (minUsd <= 0) return { wallets: chainWallets, flows };

  const touched = new Set<string>();
  for (const flow of flows) {
    touched.add(flow.from);
    touched.add(flow.to);
  }
  return { wallets: chainWallets.filter((wallet) => touched.has(wallet.id)), flows };
}

function linkHandles(
  from: { x: number; y: number },
  to: { x: number; y: number },
): { sourceHandle: string; targetHandle: string } {
  const dx = to.x - from.x;
  if (Math.abs(dx) < 8) {
    if (from.y <= to.y) return { sourceHandle: "out-bottom", targetHandle: "in-top" };
    return { sourceHandle: "out-top", targetHandle: "in-bottom" };
  }
  if (dx > 0) return { sourceHandle: "out-right", targetHandle: "in-left" };
  return { sourceHandle: "out-left", targetHandle: "in-right" };
}

function parallelShifts(flows: Flow[], handles: Map<string, { sourceHandle: string }>): Map<string, number> {
  const groups = new Map<string, string[]>();
  for (const flow of flows) {
    const key = `${flow.from}>${flow.to}:${handles.get(flow.id)?.sourceHandle ?? ""}`;
    const list = groups.get(key);
    if (list) list.push(flow.id);
    else groups.set(key, [flow.id]);
  }
  const shifts = new Map<string, number>();
  for (const ids of groups.values()) {
    ids.forEach((id, index) => {
      shifts.set(id, (index - (ids.length - 1) / 2) * 12);
    });
  }
  return shifts;
}

function addressOf(wallets: Wallet[], id: string): string {
  return wallets.find((wallet) => wallet.id === id)?.address ?? id;
}

function isSubject(wallet: Wallet, inv: Investigation): boolean {
  if (wallet.id === inv.subjectWalletId) return true;
  return wallet.address.toLowerCase() === inv.subjectWalletId.trim().toLowerCase();
}

function BoardChrome({ layout }: { layout: MoneyLayout }): JSX.Element {
  return (
    <ViewportPortal>
      <svg
        className="pointer-events-none absolute overflow-visible"
        width={Math.max(layout.width, 1)}
        height={Math.max(layout.height, 1)}
        aria-hidden="true"
      >
        {layout.rules.map((y, index) => (
          <line key={`rule-${index}`} x1={0} y1={y} x2={layout.width} y2={y} stroke="#EAEAEA" strokeWidth={1} />
        ))}
      </svg>
      {layout.lanes.map((lane) => (
        <div
          key={lane.chain}
          className="pointer-events-none absolute"
          style={{ transform: `translate(14px, ${lane.top + lane.height / 2}px) translate(0, -50%)` }}
        >
          <span className="font-mono text-[11px] leading-none font-medium tracking-[0.06em] text-[var(--muted)] uppercase">
            {lane.label}
          </span>
        </div>
      ))}
      {layout.hops.map((hop) => (
        <div
          key={hop.hop}
          className="pointer-events-none absolute"
          style={{ transform: `translate(${hop.x + NODE_WIDTH / 2}px, 12px) translate(-50%, 0)` }}
        >
          <span className="font-mono text-[11px] leading-none tracking-[0.04em] text-[var(--muted)]">
            {hop.hop === 0 ? "Traced wallet" : hop.hop < 0 ? `${-hop.hop} before` : `${hop.hop} after`}
          </span>
        </div>
      ))}
    </ViewportPortal>
  );
}

function Swatch({ color, dash }: { color: string; dash?: string }): JSX.Element {
  return (
    <svg width="18" height="4" aria-hidden="true" className="shrink-0">
      <line
        x1="0"
        y1="2"
        x2="18"
        y2="2"
        stroke={color}
        strokeWidth="2"
        strokeDasharray={dash}
        strokeLinecap="round"
      />
    </svg>
  );
}

function Legend(): JSX.Element {
  return (
    <Panel position="bottom-left" className="!m-4">
      <div className="pointer-events-none flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[6px] border border-[color:var(--line)] bg-white px-2.5 py-1.5 text-[12px] leading-4 text-[var(--text-2)]">
      <span className="inline-flex items-center gap-1.5">
        <Swatch color="#B3261E" />
        Main trail
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Swatch color="#8A8F96" />
        Transfer
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Swatch color="#8A8F96" dash="1 3" />
        Cross-chain guess
      </span>
      </div>
    </Panel>
  );
}

function FitWatch({ token }: { token: string }): null {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void fitView({ padding: 0.05, duration: 0 });
    });
    return () => cancelAnimationFrame(frame);
  }, [token, fitView]);
  return null;
}

function MoneyBoard({ inv }: { inv: Investigation }): JSX.Element {
  const { sel, setSel } = useSelection();
  const { fitView } = useReactFlow();
  const [chain, setChain] = useState<ChainFilter>("all");
  const [onlySuspicious, setOnlySuspicious] = useState(false);
  const [minUsd, setMinUsd] = useState(0);
  const [everything, setEverything] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);

  const filtered = useMemo(
    () => visibleGraph(inv, chain, onlySuspicious, minUsd, everything),
    [inv, chain, onlySuspicious, minUsd, everything],
  );
  const layout = useMemo(() => layoutMoney(filtered.wallets, filtered.flows), [filtered]);
  const highlight = useMemo(
    () => (hoverId ? traceBackToSubject(hoverId, filtered.flows, inv.subjectWalletId) : null),
    [hoverId, filtered.flows, inv.subjectWalletId],
  );

  const maxUsd = filtered.flows.reduce((max, flow) => Math.max(max, Number.isFinite(flow.usd) ? flow.usd : 0), 0);
  const selectedFlowId = sel?.kind === "flow" ? sel.id : null;

  const { nodes, edges } = useMemo(() => {
    const byId = new Map(filtered.wallets.map((wallet) => [wallet.id, wallet]));
    const points = new Map(layout.nodes.map((node) => [node.id, node]));
    const handles = new Map<string, { sourceHandle: string; targetHandle: string }>();
    for (const flow of filtered.flows) {
      const from = points.get(flow.from);
      const to = points.get(flow.to);
      if (!from || !to) continue;
      handles.set(flow.id, linkHandles(from, to));
    }
    const shifts = parallelShifts(filtered.flows, handles);

    const flowNodes: Node[] = layout.nodes.flatMap((placed) => {
      const wallet = byId.get(placed.id);
      if (!wallet) return [];
      const data: WalletNodeData = {
        wallet,
        subject: isSubject(wallet, inv),
        dimmed: highlight ? !highlight.nodeIds.has(wallet.id) : false,
      };
      const node: Node = {
        id: wallet.id,
        type: "wallet",
        position: { x: placed.x, y: placed.y },
        data,
        draggable: false,
        connectable: false,
        selectable: true,
        focusable: false,
        deletable: false,
        style: { width: NODE_WIDTH, height: NODE_HEIGHT },
        ...fixedCard(NODE_WIDTH, NODE_HEIGHT, [
          { id: (side) => `in-${side}`, type: "target" },
          { id: (side) => `out-${side}`, type: "source" },
        ]),
        ariaLabel: wallet.label.trim() || "Wallet",
      };
      return [node];
    });

    if (layout.width > 0 && layout.height > 0) {
      flowNodes.push(
        {
          id: "__bounds_start",
          type: "spacer",
          position: { x: 0, y: 0 },
          data: { spacer: true },
          draggable: false,
          selectable: false,
          focusable: false,
          connectable: false,
          style: { width: 1, height: 1, pointerEvents: "none", opacity: 0 },
          ...fixedCard(1, 1, []),
        },
        {
          id: "__bounds_end",
          type: "spacer",
          position: { x: Math.max(0, layout.width - 1), y: Math.max(0, layout.height - 1) },
          data: { spacer: true },
          draggable: false,
          selectable: false,
          focusable: false,
          connectable: false,
          style: { width: 1, height: 1, pointerEvents: "none", opacity: 0 },
          ...fixedCard(1, 1, []),
        },
      );
    }

    const flowEdges: Edge[] = [];
    for (const flow of filtered.flows) {
      if (!points.has(flow.from) || !points.has(flow.to)) continue;
      const selected = flow.id === selectedFlowId;
      const data: FlowEdgeData = {
        flow,
        dimmed: highlight ? !highlight.edgeIds.has(flow.id) : false,
        width: flowStrokeWidth(flow.usd, maxUsd),
        shift: shifts.get(flow.id) ?? 0,
        fromAddress: addressOf(filtered.wallets, flow.from),
        toAddress: addressOf(filtered.wallets, flow.to),
      };
      const onPath = highlight?.edgeIds.has(flow.id) ?? false;
      flowEdges.push({
        id: flow.id,
        type: "flow",
        source: flow.from,
        target: flow.to,
        sourceHandle: handles.get(flow.id)?.sourceHandle,
        targetHandle: handles.get(flow.id)?.targetHandle,
        data,
        selectable: true,
        deletable: false,
        focusable: true,
        reconnectable: false,
        interactionWidth: 24,
        zIndex: selected ? 4 : onPath ? 3 : flow.suspicious ? 2 : 1,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 14,
          height: 14,
          color: markerColor(flow, selected),
        },
        ariaLabel: describeFlow(data),
      });
    }

    return { nodes: flowNodes, edges: flowEdges };
  }, [filtered, layout, highlight, inv, maxUsd, selectedFlowId]);

  const fitToken = `${inv.id}|${chain}|${onlySuspicious}|${minUsd}|${everything}|${filtered.wallets.length}|${filtered.flows.length}`;
  const empty = filtered.wallets.length === 0;

  return (
    <section aria-label="Money flow map" className="aq-money">
      <style>{`
        .aq-money .react-flow__node {
          padding: 0;
          border: none;
          background: transparent;
          border-radius: 0;
          box-shadow: none;
        }
        .aq-money .react-flow__node.selected,
        .aq-money .react-flow__node:focus,
        .aq-money .react-flow__node:focus-visible {
          outline: none;
          box-shadow: none;
        }
        .aq-money .react-flow__attribution {
          margin: 8px;
          background: transparent;
        }
        .aq-money .react-flow__attribution a {
          color: #666666;
          font-family: var(--font-geist-mono), ui-monospace, monospace;
          font-size: 10px;
        }
        .aq-money .react-flow__handle {
          width: 6px;
          height: 6px;
          min-width: 0;
          min-height: 0;
          border: 0;
          background: transparent;
          opacity: 0;
          pointer-events: none;
        }
        .aq-money .aq-addr { pointer-events: none; }
        .aq-money .aq-addr button { pointer-events: auto; }
        .aq-money .react-flow__pane { cursor: grab; }
        .aq-money .react-flow__pane:active { cursor: grabbing; }
        @media (prefers-reduced-motion: reduce) {
          .aq-money, .aq-money * { transition: none !important; animation: none !important; }
        }
      `}</style>

      <div role="toolbar" aria-label="Flow filters" className="mb-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Chain" className="flex flex-wrap gap-1.5">
          {CHAINS.map((item) => {
            const active = chain === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setChain(item.id);
                  setHoverId(null);
                }}
                className={`${chip} ${active ? chipOn : chipOff}`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-pressed={onlySuspicious}
          onClick={() => {
            setOnlySuspicious((value) => !value);
            setHoverId(null);
          }}
          className={`${chip} ${onlySuspicious ? chipOn : chipOff}`}
        >
          Main trail only
        </button>
        {inv.flows.length > TOP_FLOWS + 3 ? (
          <button
            type="button"
            aria-pressed={everything}
            onClick={() => {
              setEverything((value) => !value);
              setOnlySuspicious(false);
              setHoverId(null);
            }}
            className={`${chip} ${everything ? chipOn : chipOff}`}
          >
            {everything ? "Showing all" : `Show all ${inv.wallets.length} addresses`}
          </button>
        ) : null}
        <label className="inline-flex items-center gap-2">
          <span className="sr-only">Minimum amount</span>
          <span aria-hidden="true" className="font-mono text-[11px] font-medium tracking-[0.06em] text-[var(--muted)] uppercase">
            Min.
          </span>
          <select
            value={minUsd}
            onChange={(event) => {
              setMinUsd(Number(event.target.value));
              setHoverId(null);
            }}
            className="h-8 rounded-[6px] border border-[color:var(--line-strong)] bg-white px-2 font-mono text-[13px] text-[var(--ink)]"
          >
            {MIN_AMOUNTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={empty}
          onClick={() => void fitView({ padding: 0.14, duration: 0 })}
          className={`${chip} ${chipOff} ml-auto disabled:cursor-not-allowed disabled:opacity-40`}
        >
          Fit
        </button>
      </div>

      {empty ? (
        <div
          className="flex h-[clamp(420px,58vh,620px)] items-center justify-center rounded-[12px] border border-[color:var(--line)] bg-[var(--surface)] px-6"
          style={{
            backgroundImage: "radial-gradient(#E1E1E1 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        >
          <EmptyState text="No flows match these filters." />
        </div>
      ) : (
        <div className="relative h-[clamp(420px,58vh,620px)] overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[var(--surface)]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            fitView
            fitViewOptions={{ padding: 0.05, duration: 0 }}
            minZoom={0.12}
            maxZoom={1.5}
            nodesDraggable={false}
            nodesConnectable={false}
            edgesReconnectable={false}
            elementsSelectable
            selectionOnDrag={false}
            panOnDrag
            zoomOnScroll={false}
            zoomOnDoubleClick={false}
            deleteKeyCode={null}
            multiSelectionKeyCode={null}
            proOptions={{ hideAttribution: false }}
            onNodeClick={(_event, node) => {
              if (node.type !== "wallet") return;
              setSel({ kind: "wallet", id: node.id });
            }}
            onEdgeClick={(_event, edge) => setSel({ kind: "flow", id: edge.id })}
            onEdgeMouseEnter={(_event, edge) => setHoverId(edge.id)}
            onEdgeMouseLeave={() => setHoverId(null)}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#E1E1E1" bgColor="#FAFAFA" />
            <BoardChrome layout={layout} />
            <Legend />
            <FitWatch token={fitToken} />
          </ReactFlow>
        </div>
      )}
    </section>
  );
}

export function MoneyTab({ inv }: { inv: Investigation }): JSX.Element {
  return (
    <ReactFlowProvider>
      <MoneyBoard inv={inv} />
    </ReactFlowProvider>
  );
}

export default MoneyTab;
