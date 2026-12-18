"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  Background,
  Controls,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  ViewportPortal,
  useReactFlow,
  useViewport,
  type NodeChangeset,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { SSE_EVENTS } from "@/contracts/events";
import type { CaseEdge, CaseNode, Chain, EdgeKind, Evidence } from "@/contracts/types";
import { CardNode, type CardFlowNode } from "./CardNode";
import { LANES, placeNodes } from "./layout";
import { EXPORT_FOOTER } from "./markdown";
import { AquilaMark } from "./Mark";
import { CHAIN_LABEL, edgeCaption, httpsUrl, nodeEvidence, visibleEdges, visibleNodes } from "./present";
import { emptyBoard, reduceBoard, type BoardState } from "./state";
import { StringEdge, type StringFlowEdge } from "./StringEdge";

const nodeTypes = { card: CardNode };
const edgeTypes = { string: StringEdge };

type Selection = { target: "node"; id: string } | { target: "edge"; id: string } | { target: "notes" };

function streamTarget(): { id: string; url: string } {
  const requested = new URLSearchParams(window.location.search).get("case") || "mock";
  const url = requested === "mock" ? "/api/cases/mock/events" : `/api/cases/${encodeURIComponent(requested)}/events`;
  return { id: requested, url };
}

function useCaseStream(run: number) {
  const [state, dispatch] = useReducer(reduceBoard, "mock", emptyBoard);

  useEffect(() => {
    const { url } = streamTarget();
    const source = new EventSource(url);
    let finished = false;
    const stops = SSE_EVENTS.map((name) => {
      const onEvent = (event: Event) => {
        const message = event as MessageEvent<string>;
        let data: unknown = {};
        try {
          data = JSON.parse(message.data);
        } catch {
          data = {};
        }
        dispatch({ type: "sse", name, data });
        if (name === "case.done" || name === "case.error") {
          finished = true;
          source.close();
        }
      };
      source.addEventListener(name, onEvent);
      return () => source.removeEventListener(name, onEvent);
    });
    source.onerror = () => {
      if (finished) return;
      finished = true;
      dispatch({ type: "sse", name: "case.error", data: { message: "The case stream stopped." } });
      source.close();
    };
    return () => {
      finished = true;
      stops.forEach((stop) => stop());
      source.close();
    };
  }, [run]);

  return { state, dispatch };
}

async function postAction(caseId: string, body: { type: string; target: "node" | "edge"; id: string }) {
  try {
    await fetch(`/api/cases/${encodeURIComponent(caseId)}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    // The board keeps the local status when the actions route is down.
  }
}

function EvidenceList({ evidence }: { evidence: Evidence[] }) {
  if (evidence.length === 0) return <p className="aquila-muted">No receipt on this card.</p>;
  return (
    <ul className="aquila-evidence">
      {evidence.map((item, index) => {
        const href = item.type === "url" ? httpsUrl(item.ref) : null;
        return (
          <li key={`${item.type}-${item.ref}-${index}`}>
            <span>{item.type === "tx" ? "Transaction" : "Source"}</span>
            {href ? (
              <a href={href} target="_blank" rel="noreferrer">
                {item.ref}
              </a>
            ) : (
              <code>{item.ref}</code>
            )}
            {item.quote ? <q>{item.quote}</q> : null}
            {item.date ? <time dateTime={item.date}>{item.date}</time> : null}
          </li>
        );
      })}
    </ul>
  );
}

function Inspector({
  state,
  selection,
  onSelect,
  onEdgeStatus,
  onNodeFlag,
}: {
  state: BoardState;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
  onEdgeStatus: (id: string, status: "confirmed" | "rejected") => void;
  onNodeFlag: (id: string, flag: "hidden" | "pinned", value: boolean) => void;
}) {
  const node = selection?.target === "node" ? state.nodes.find((item) => item.id === selection.id) : undefined;
  const edge = selection?.target === "edge" ? state.edges.find((item) => item.id === selection.id) : undefined;
  const showNotes = selection?.target === "notes" || (!selection && state.notes);

  return (
    <aside className="aquila-panel">
      <div className="aquila-panel-bar">
        <button type="button" aria-pressed={selection?.target === "notes"} onClick={() => onSelect(state.notes ? { target: "notes" } : null)}>
          Case notes
        </button>
      </div>
      {node ? <NodeDetail node={node} edges={state.edges} onNodeFlag={onNodeFlag} /> : null}
      {edge ? <EdgeDetail edge={edge} nodes={state.nodes} onEdgeStatus={onEdgeStatus} /> : null}
      {showNotes && state.notes ? (
        <div className="aquila-notes">
          <h2>Case notes</h2>
          <p>{state.notes.summary}</p>
          {state.notes.timeline.length ? (
            <>
              <h3>Timeline</h3>
              <ul>
                {state.notes.timeline.map((entry) => (
                  <li key={`${entry.time}-${entry.event}`}>
                    <time dateTime={entry.time}>{entry.time}</time>
                    {entry.event}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {state.notes.openQuestions.length ? (
            <>
              <h3>Open questions</h3>
              <ul>
                {state.notes.openQuestions.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
      {!node && !edge && !showNotes ? <p className="aquila-muted">Select a card or a string to read its receipt.</p> : null}
    </aside>
  );
}

function receiptsFor(node: CaseNode, edges: CaseEdge[]): Evidence[] {
  const seen = new Set<string>();
  const items = [
    ...nodeEvidence(node),
    ...(node.label ? [{ type: "url" as const, ref: node.label.source }] : []),
    ...edges.filter((edge) => edge.status !== "rejected" && (edge.from === node.id || edge.to === node.id)).flatMap((edge) => edge.evidence),
  ];
  return items.filter((item) => {
    const key = `${item.type}:${item.ref}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function NodeDetail({
  node,
  edges,
  onNodeFlag,
}: {
  node: CaseNode;
  edges: CaseEdge[];
  onNodeFlag: (id: string, flag: "hidden" | "pinned", value: boolean) => void;
}) {
  const evidence = receiptsFor(node, edges);
  return (
    <div className="aquila-detail">
      <p className="aquila-kicker">{node.kind}{node.chain ? ` · ${CHAIN_LABEL[node.chain]}` : ""}</p>
      <h2>{node.title}</h2>
      {node.address ? <code>{node.address}</code> : null}
      {node.label ? <p className="aquila-badge">{node.label.name} · {node.label.category}</p> : null}
      <dl>
        <div>
          <dt>Added by</dt>
          <dd>{node.addedBy}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{node.pinned ? "pinned" : "visible"}</dd>
        </div>
      </dl>
      <h3>Evidence</h3>
      <EvidenceList evidence={evidence} />
      <div className="aquila-actions">
        <button type="button" onClick={() => onNodeFlag(node.id, "pinned", !node.pinned)}>
          {node.pinned ? "Unpin" : "Pin"}
        </button>
        <button type="button" onClick={() => onNodeFlag(node.id, "hidden", true)}>
          Hide
        </button>
      </div>
    </div>
  );
}

function EdgeDetail({
  edge,
  nodes,
  onEdgeStatus,
}: {
  edge: CaseEdge;
  nodes: CaseNode[];
  onEdgeStatus: (id: string, status: "confirmed" | "rejected") => void;
}) {
  const from = nodes.find((node) => node.id === edge.from)?.title ?? edge.from;
  const to = nodes.find((node) => node.id === edge.to)?.title ?? edge.to;
  return (
    <div className="aquila-detail">
      <p className="aquila-kicker">{edge.kind}</p>
      <h2>
        {from} → {to}
      </h2>
      <p>{edgeCaption(edge)}</p>
      <dl>
        <div>
          <dt>Added by</dt>
          <dd>{edge.addedBy}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{edge.status}</dd>
        </div>
      </dl>
      <h3>Evidence</h3>
      <EvidenceList evidence={edge.evidence} />
      <div className="aquila-actions">
        <button type="button" onClick={() => onEdgeStatus(edge.id, "confirmed")}>
          Confirm
        </button>
        <button type="button" onClick={() => onEdgeStatus(edge.id, "rejected")}>
          Reject
        </button>
      </div>
    </div>
  );
}

function ChainLanes() {
  const { y, zoom } = useViewport();
  return (
    <>
      <ViewportPortal>
        <div className="aquila-lane-layer">
          {LANES.map((lane) => (
            <div key={lane.id} className="aquila-lane" style={{ top: lane.top, height: lane.height }} />
          ))}
        </div>
      </ViewportPortal>
      <div className="aquila-lane-tags">
        {LANES.filter((lane) => lane.label).map((lane) => (
          <span key={lane.id} style={{ transform: `translateY(${y + (lane.top + 18) * zoom}px)` }}>
            {lane.label}
          </span>
        ))}
      </div>
    </>
  );
}

function FitBoard({ done, count }: { done: boolean; count: number }) {
  const { fitView } = useReactFlow();
  const sawNode = useRef(false);
  const sawDone = useRef(false);
  useEffect(() => {
    if (count > 0 && !sawNode.current) {
      sawNode.current = true;
      void fitView({ padding: "12%", duration: 250 });
    }
    if (!done || sawDone.current) return;
    sawDone.current = true;
    const timer = window.setTimeout(() => {
      void fitView({ padding: "12%", duration: 500 });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [count, done, fitView]);
  return null;
}

function Flow({
  state,
  chain,
  kind,
  selection,
  onSelect,
}: {
  state: BoardState;
  chain: Chain | "all";
  kind: EdgeKind | "all";
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
}) {
  const [drag, setDrag] = useState<Record<string, { x: number; y: number }>>({});

  const placed = useMemo(() => {
    const nodes = state.nodes.filter((node) => !node.hidden);
    const edges = state.edges.filter((edge) => edge.status !== "rejected" && edge.evidence.length > 0);
    return placeNodes(nodes, edges);
  }, [state.nodes, state.edges]);

  const shownNodes = useMemo(() => visibleNodes(state.nodes, chain), [state.nodes, chain]);
  const shownEdges = useMemo(() => visibleEdges(state.edges, shownNodes, kind), [state.edges, shownNodes, kind]);

  const nodes: CardFlowNode[] = shownNodes.map((node) => ({
    id: node.id,
    type: "card",
    position: drag[node.id] ?? placed.get(node.id) ?? { x: 0, y: 0 },
    data: { node },
    selected: selection?.target === "node" && selection.id === node.id,
    draggable: true,
  }));

  const edges: StringFlowEdge[] = shownEdges.map((edge) => ({
    id: edge.id,
    source: edge.from,
    target: edge.to,
    type: "string",
    interactionWidth: 18,
    selected: selection?.target === "edge" && selection.id === edge.id,
    data: {
      kind: edge.kind,
      status: edge.status,
      caption: edgeCaption(edge),
      downgraded: edge.status === "downgraded",
    },
  }));

  const onNodesChange = (changes: NodeChangeset<CardFlowNode>) => {
    setDrag((current) => {
      let next = current;
      for (const change of changes) {
        if (change.type !== "position" || !change.position) continue;
        if (!next[change.id] || next[change.id]?.x !== change.position.x || next[change.id]?.y !== change.position.y) {
          if (next === current) next = { ...current };
          next[change.id] = change.position;
        }
      }
      return next;
    });
  };

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodeClick={(_, node) => onSelect({ target: "node", id: node.id })}
      onEdgeClick={(_, edge) => onSelect({ target: "edge", id: edge.id })}
      onPaneClick={() => onSelect(null)}
      fitView
      fitViewOptions={{ padding: "12%" }}
      minZoom={0.12}
      maxZoom={1.6}
      nodesConnectable={false}
      deleteKeyCode={null}
    >
      <FitBoard done={state.done} count={shownNodes.length} />
      <ChainLanes />
      <Background color="#d8dbe1" gap={28} size={1} />
      <Controls showInteractive={false} />
      <Panel position="bottom-left">
        <div className="aquila-legend" aria-label="String legend">
          <span><i className="swatch fact" /> Fact</span>
          <span><i className="swatch claim" /> Claim</span>
          <span><i className="swatch guess" /> Guess</span>
        </div>
      </Panel>
    </ReactFlow>
  );
}

export function Board() {
  const [run, setRun] = useState(0);
  const [chain, setChain] = useState<Chain | "all">("all");
  const [kind, setKind] = useState<EdgeKind | "all">("all");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [printText, setPrintText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const { state, dispatch } = useCaseStream(run);

  function replay() {
    setSelection(null);
    setNotice(null);
    dispatch({ type: "reset", caseId: streamTarget().id });
    setRun((value) => value + 1);
  }

  async function download() {
    setNotice(null);
    const response = await fetch(`/api/cases/${encodeURIComponent(state.caseId)}/export?format=md`);
    if (!response.ok) {
      setNotice("Export is not available for this case yet.");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `aquila-${state.caseId}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function printReport() {
    setNotice(null);
    const response = await fetch(`/api/cases/${encodeURIComponent(state.caseId)}/export?format=md`);
    const text = response.ok ? await response.text() : EXPORT_FOOTER;
    if (!response.ok) setNotice("Export is not available for this case yet.");
    setPrintText(text);
    window.setTimeout(() => window.print(), 40);
  }

  function onEdgeStatus(id: string, status: "confirmed" | "rejected") {
    dispatch({ type: "edge-status", id, status });
    if (status === "rejected") setSelection(null);
    void postAction(state.caseId, { type: status === "confirmed" ? "confirm" : "reject", target: "edge", id });
  }

  function onNodeFlag(id: string, flag: "hidden" | "pinned", value: boolean) {
    dispatch({ type: "node-flag", id, flag, value });
    if (flag === "hidden") setSelection(null);
    if (flag === "hidden" && value) void postAction(state.caseId, { type: "hide", target: "node", id });
    if (flag === "pinned" && value) void postAction(state.caseId, { type: "pin", target: "node", id });
  }

  const latest = state.log.at(-1);
  const ticker = state.error && !state.done
    ? state.error
    : latest
      ? `${latest.agent} · ${latest.action}${latest.detail ? ` · ${latest.detail}` : ""}`
      : "Waiting for the case stream";
  const counts = state.done
    ? `${state.stats?.nodes ?? state.nodes.length} cards · ${state.stats?.edges ?? state.edges.length} strings`
    : "Building";

  return (
    <div className="aquila-app">
      <header className="aquila-header">
        <div className="aquila-brand">
          <AquilaMark />
          <h1>Aquila</h1>
        </div>
        <p className="aquila-case">{state.caseId}</p>
        <div className="aquila-header-actions">
          <button type="button" onClick={replay}>Replay</button>
          <button type="button" onClick={() => void download()}>Export</button>
          <button type="button" onClick={() => void printReport()}>Print</button>
        </div>
      </header>
      <div className="aquila-filters">
        <div role="group" aria-label="Chain">
          {(["all", "ethereum", "arbitrum", "base"] as const).map((value) => (
            <button key={value} type="button" className="aquila-chip" aria-pressed={chain === value} onClick={() => setChain(value)}>
              {value === "all" ? "All chains" : CHAIN_LABEL[value]}
            </button>
          ))}
        </div>
        <div role="group" aria-label="String kind">
          {(["all", "transfer", "claim", "inference"] as const).map((value) => (
            <button key={value} type="button" className="aquila-chip" aria-pressed={kind === value} onClick={() => setKind(value)}>
              {value === "all" ? "All strings" : value === "transfer" ? "Fact" : value === "claim" ? "Claim" : "Guess"}
            </button>
          ))}
        </div>
        {notice ? <p className="aquila-notice">{notice}</p> : null}
      </div>
      <div className="aquila-stage">
        <div className="aquila-flow">
          <ReactFlowProvider>
            <Flow key={run} state={state} chain={chain} kind={kind} selection={selection} onSelect={setSelection} />
          </ReactFlowProvider>
        </div>
        <Inspector
          state={state}
          selection={selection}
          onSelect={setSelection}
          onEdgeStatus={onEdgeStatus}
          onNodeFlag={onNodeFlag}
        />
      </div>
      <footer className="aquila-ticker">
        <p aria-live="polite">{ticker}</p>
        <p>{counts}</p>
      </footer>
      <p className="aquila-disclaimer">{EXPORT_FOOTER}</p>
      <pre className="aquila-print">{printText}</pre>
    </div>
  );
}
