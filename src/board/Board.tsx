"use client";

import { useEffect, useMemo, useReducer, useState } from "react";
import { useSearchParams } from "next/navigation";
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
import { NODE_HEIGHT, NODE_WIDTH, placeNodes, type Lane } from "./layout";
import { EXPORT_FOOTER } from "./markdown";
import { Hero } from "./Hero";
import { AquilaMark } from "./Mark";
import { CHAIN_LABEL, edgeCaption, httpsUrl, nodeEvidence, visibleEdges, visibleNodes } from "./present";
import { emptyBoard, reduceBoard, type BoardState } from "./state";
import { StringEdge, type StringFlowEdge } from "./StringEdge";

const nodeTypes = { card: CardNode };
const edgeTypes = { string: StringEdge };

type Selection = { target: "node"; id: string } | { target: "edge"; id: string } | { target: "notes" };

interface StreamTarget {
  id: string;
  url: string;
}

function targetFor(id: string): StreamTarget {
  if (id === "mock") return { id, url: "/api/cases/mock/events" };
  if (id === "demo") return { id, url: "/api/cases/demo/events" };
  return { id, url: `/api/cases/${encodeURIComponent(id)}/events` };
}

function unavailableMessage(id: string, status: number): string {
  if (id === "demo") return "Demo replay is not available yet.";
  if (id === "mock") return "Mock replay is not available.";
  return `This case stream is not available (${status}).`;
}

function useCaseStream(target: StreamTarget | null) {
  const [state, dispatch] = useReducer(reduceBoard, "mock", emptyBoard);

  useEffect(() => {
    if (!target) return;
    const active = target;
    let source: EventSource | null = null;
    let finished = false;
    let stops: Array<() => void> = [];
    const controller = new AbortController();
    dispatch({ type: "reset", caseId: active.id });

    const fail = (message: string) => {
      if (finished) return;
      finished = true;
      dispatch({ type: "sse", name: "case.error", data: { message } });
    };

    void (async () => {
      try {
        const probe = await fetch(active.url, {
          signal: controller.signal,
          headers: { Accept: "text/event-stream" },
        });
        if (!probe.ok) {
          fail(unavailableMessage(active.id, probe.status));
          return;
        }
        await probe.body?.cancel();
      } catch (error) {
        if (controller.signal.aborted) return;
        fail(error instanceof Error ? error.message : "The case stream stopped.");
        return;
      }
      if (controller.signal.aborted) return;
      source = new EventSource(active.url);
      stops = SSE_EVENTS.map((name) => {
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
            source?.close();
          }
        };
        source?.addEventListener(name, onEvent);
        return () => source?.removeEventListener(name, onEvent);
      });
      source.onerror = () => {
        if (finished) return;
        fail(active.id === "demo" ? "Demo replay is not available yet." : "The case stream stopped.");
        source?.close();
      };
    })();

    return () => {
      finished = true;
      controller.abort();
      stops.forEach((stop) => stop());
      source?.close();
    };
  }, [target]);

  return { state, dispatch };
}

type BasicAuth = { user: string; password: string };

function authorizationHeader(auth: BasicAuth | null): string | undefined {
  if (!auth?.user) return undefined;
  return `Basic ${btoa(`${auth.user}:${auth.password}`)}`;
}

async function postAction(
  caseId: string,
  body: { type: string; target: "node" | "edge"; id: string },
  auth: BasicAuth | null,
) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const authorization = authorizationHeader(auth);
  if (authorization) headers.Authorization = authorization;
  return fetch(`/api/cases/${encodeURIComponent(caseId)}/actions`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function explorerTx(ref: string, chain?: Chain): string {
  if (chain === "arbitrum") return `https://arbiscan.io/tx/${ref}`;
  if (chain === "base") return `https://basescan.org/tx/${ref}`;
  return `https://etherscan.io/tx/${ref}`;
}

function EvidenceList({ evidence, chain }: { evidence: Evidence[]; chain?: Chain }) {
  if (evidence.length === 0) return <p className="aquila-muted">No receipt on this card.</p>;
  return (
    <ul className="aquila-evidence">
      {evidence.map((item, index) => {
        const href = item.type === "url" ? httpsUrl(item.ref) : explorerTx(item.ref, chain);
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
      <EvidenceList evidence={evidence} chain={node.chain} />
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
  const fromNode = nodes.find((node) => node.id === edge.from);
  const toNode = nodes.find((node) => node.id === edge.to);
  const from = fromNode?.title ?? edge.from;
  const to = toNode?.title ?? edge.to;
  const chain = fromNode?.chain ?? toNode?.chain;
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
      <EvidenceList evidence={edge.evidence} chain={chain} />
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

function ChainLanes({ lanes }: { lanes: Lane[] }) {
  const { y, zoom } = useViewport();
  return (
    <>
      <ViewportPortal>
        <div className="aquila-lane-layer">
          {lanes.map((lane) => (
            <div key={lane.id} className="aquila-lane" style={{ top: lane.top, height: lane.height }} />
          ))}
        </div>
      </ViewportPortal>
      <div className="aquila-lane-tags">
        {lanes.filter((lane) => lane.label).map((lane) => (
          <span key={lane.id} style={{ transform: `translateY(${y + (lane.top + 18) * zoom}px)` }}>
            {lane.label}
          </span>
        ))}
      </div>
    </>
  );
}

function FitBoard({ count }: { count: number }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (count === 0) return;
    const timer = window.setTimeout(() => {
      void fitView({ padding: 0.12, duration: 200, minZoom: 0.9, maxZoom: 1 });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [count, fitView]);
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
    position: drag[node.id] ?? placed.positions.get(node.id) ?? { x: 0, y: 0 },
    data: { node },
    width: NODE_WIDTH,
    height: NODE_HEIGHT,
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
      fitViewOptions={{ padding: 0.12, minZoom: 0.9, maxZoom: 1 }}
      minZoom={0.15}
      maxZoom={1.6}
      nodesConnectable={false}
      deleteKeyCode={null}
    >
      <FitBoard count={shownNodes.length} />
      <ChainLanes lanes={placed.lanes} />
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
  const params = useSearchParams();
  const requested = params.get("case") ?? "mock";
  const queryTarget = useMemo(() => targetFor(requested), [requested]);
  const [override, setOverride] = useState<StreamTarget | null>(null);
  const target = override ?? queryTarget;
  const [chain, setChain] = useState<Chain | "all">("all");
  const [kind, setKind] = useState<EdgeKind | "all">("all");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [printText, setPrintText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [depth, setDepth] = useState<1 | 2>(2);
  const [requestChains, setRequestChains] = useState<Chain[]>(["ethereum", "arbitrum", "base"]);
  const [streamKey, setStreamKey] = useState(0);
  const [auth, setAuth] = useState<BasicAuth | null>(null);
  const [loginUser, setLoginUser] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const { state, dispatch } = useCaseStream(target);

  function play(id: "mock" | "demo") {
    setSelection(null);
    setNotice(null);
    setStreamKey((value) => value + 1);
    setOverride(targetFor(id));
  }

  async function download() {
    setNotice(null);
    const response = await fetch(`/api/cases/${encodeURIComponent(caseId)}/export?format=md`);
    if (!response.ok) {
      setNotice("Export is not available for this case yet.");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `aquila-${caseId}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function printReport() {
    setNotice(null);
    const response = await fetch(`/api/cases/${encodeURIComponent(caseId)}/export?format=md`);
    const text = response.ok ? await response.text() : EXPORT_FOOTER;
    if (!response.ok) setNotice("Export is not available for this case yet.");
    setPrintText(text);
    window.setTimeout(() => window.print(), 40);
  }

  async function investigate(nextAuth?: BasicAuth) {
    setNotice(null);
    if (!/^0x[a-fA-F0-9]{40}$/.test(address.trim())) {
      setNotice("Enter a 0x wallet address.");
      return;
    }
    if (requestChains.length === 0) {
      setNotice("Pick at least one chain.");
      return;
    }
    const creds = nextAuth ?? auth;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const authorization = authorizationHeader(creds);
    if (authorization) headers.Authorization = authorization;
    let response: Response;
    try {
      response = await fetch("/api/cases", {
        method: "POST",
        headers,
        body: JSON.stringify({ address: address.trim(), chains: requestChains, depth }),
      });
    } catch {
      setNotice("Live cases are not available yet.");
      return;
    }
    if (response.status === 401) {
      setNeedsSignIn(true);
      setNotice("The case was refused. Sign in, then investigate again.");
      return;
    }
    setNeedsSignIn(false);
    if (!response.ok) {
      let message = "The case was not started.";
      try {
        const errorBody = (await response.json()) as { error?: string };
        if (errorBody.error) message = errorBody.error;
      } catch {
        message = "The case was not started.";
      }
      setNotice(message);
      return;
    }
    const body = (await response.json()) as { caseId?: string; id?: string };
    const id = body.caseId ?? body.id;
    if (!id) {
      setNotice("The case route did not return an id.");
      return;
    }
    setSelection(null);
    setStreamKey((value) => value + 1);
    setOverride(targetFor(id));
  }

  async function onEdgeStatus(id: string, status: "confirmed" | "rejected") {
    const verb = status === "confirmed" ? "confirm" : "reject";
    let response: Response;
    try {
      response = await postAction(caseId, { type: verb, target: "edge", id }, auth);
    } catch {
      setNotice(`Could not ${verb} this string.`);
      return;
    }
    if (!response.ok) {
      setNotice(`Could not ${verb} this string (${response.status}).`);
      return;
    }
    dispatch({ type: "edge-status", id, status });
    if (status === "rejected") setSelection(null);
  }

  async function onNodeFlag(id: string, flag: "hidden" | "pinned", value: boolean) {
    const type = flag === "hidden" ? "hide" : "pin";
    if ((flag === "hidden" && value) || (flag === "pinned" && value)) {
      let response: Response;
      try {
        response = await postAction(caseId, { type, target: "node", id }, auth);
      } catch {
        setNotice(`Could not ${type} this card.`);
        return;
      }
      if (!response.ok) {
        setNotice(`Could not ${type} this card (${response.status}).`);
        return;
      }
    }
    dispatch({ type: "node-flag", id, flag, value });
    if (flag === "hidden") setSelection(null);
  }

  const caseId = target?.id ?? state.caseId;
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
      <Hero />
      <header className="aquila-header">
        <div className="aquila-brand">
          <AquilaMark />
          <p className="aquila-word">Aquila</p>
        </div>
        <form
          className="aquila-start"
          onSubmit={(event) => {
            event.preventDefault();
            void investigate();
          }}
        >
          <label>
            <span className="sr-only">Wallet address</span>
            <input
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="0x wallet"
              spellCheck={false}
            />
          </label>
          {(["ethereum", "arbitrum", "base"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className="aquila-chip"
              aria-pressed={requestChains.includes(value)}
              onClick={() =>
                setRequestChains((current) =>
                  current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
                )
              }
            >
              {CHAIN_LABEL[value]}
            </button>
          ))}
          <label>
            <span className="sr-only">Depth</span>
            <select value={depth} onChange={(event) => setDepth(event.target.value === "1" ? 1 : 2)}>
              <option value={1}>Depth 1</option>
              <option value={2}>Depth 2</option>
            </select>
          </label>
          <button type="submit">Investigate</button>
        </form>
        {needsSignIn ? (
          <form
            className="aquila-start"
            onSubmit={(event) => {
              event.preventDefault();
              const next = { user: loginUser.trim(), password: loginPassword };
              setAuth(next);
              void investigate(next);
            }}
          >
            <label>
              <span className="sr-only">User</span>
              <input
                value={loginUser}
                onChange={(event) => setLoginUser(event.target.value)}
                placeholder="User"
                autoComplete="username"
              />
            </label>
            <label>
              <span className="sr-only">Password</span>
              <input
                type="password"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                placeholder="Password"
                autoComplete="current-password"
              />
            </label>
            <button type="submit">Sign in</button>
          </form>
        ) : null}
        <p className="aquila-case">{caseId}</p>
        <div className="aquila-header-actions">
          <button type="button" onClick={() => play("mock")}>Play mock</button>
          <button type="button" onClick={() => play("demo")}>Play demo</button>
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
            <Flow key={streamKey} state={state} chain={chain} kind={kind} selection={selection} onSelect={setSelection} />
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
