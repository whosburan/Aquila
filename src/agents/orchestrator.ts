import { groundNotes, parseNotes } from "@/agents/analyst";
import { applyVerdict, nodePublishable, parseVerdicts, reviewEdge, weakEdges } from "@/agents/fact-checker";
import { labelNodes } from "@/agents/labeler";
import { AGENT_SYSTEM, askModel, hasModelKey } from "@/agents/model";
import { findingNode, osintIds, parseFindings, prepareFinding, selectFindings, type PreparedFinding } from "@/agents/osint";
import { checkSource, type SourceCheck } from "@/agents/sources";
import { hasPrivateMarker, isTxHash, isXUrl, redactPrivate, shortAddress, truncateWords } from "@/agents/text";
import { caseEdgeSchema, caseNodeSchema } from "@/contracts/schemas";
import type { AgentEvent, AgentName, CaseEdge, CaseNode, CaseSeed, Chain } from "@/contracts/types";
import { LIMITS } from "@/contracts/types";
import {
  appendEvent,
  getCase,
  listEvents,
  markDone,
  markError,
  replaceEdge,
  saveEdge,
  saveNode,
  setApiCalls,
  setNotes,
} from "@/db/cases";
import { trace as defaultTrace, type TraceResult } from "@/tracer/trace";

type TraceFn = (input: { address: string; chains: Chain[]; depth: number }) => Promise<TraceResult>;

let traceImpl: TraceFn = defaultTrace;
const inflight = new Map<string, Promise<void>>();

export function _setTraceForTests(fn: TraceFn | null): void {
  traceImpl = fn ?? defaultTrace;
}

export function runCase(seed: CaseSeed, caseId: string): Promise<void> {
  const existing = inflight.get(caseId);
  if (existing) return existing;
  const promise = runCaseOnce(seed, caseId).finally(() => {
    inflight.delete(caseId);
  });
  inflight.set(caseId, promise);
  return promise;
}

async function runCaseOnce(seed: CaseSeed, caseId: string): Promise<void> {
  if (!getCase(caseId)) throw new Error(`Case ${caseId} was not created`);
  const prior = listEvents(caseId);
  if (prior.some((payload) => payload.event === "case.done" || payload.event === "case.error")) return;

  const deadline = Date.now() + LIMITS.maxMs;
  let apiCalls = 0;
  let stopReason: string | null = null;
  let nodes: CaseNode[] = [];
  const edges: CaseEdge[] = [];
  const seenUrls = new Set<string>();
  let xUsed = 0;

  const log = (agent: AgentName, action: string, detail?: string) => {
    const event: AgentEvent = {
      at: new Date().toISOString(),
      agent,
      action,
      ...(detail ? { detail } : {}),
    };
    appendEvent(caseId, { event: "agent.event", data: { event } });
  };

  const stop = (reason: string) => {
    if (stopReason) return;
    stopReason = reason;
    log("orchestrator", "stop", reason);
  };
  const outOfTime = () => Date.now() >= deadline;
  const overApi = () => apiCalls >= LIMITS.maxApiCalls;

  try {
    const chains = seed.chains.filter(
      (chain): chain is Chain => chain === "ethereum" || chain === "arbitrum" || chain === "base",
    );
    const depth = seed.depth === 1 ? 1 : Math.min(seed.depth, LIMITS.depth);
    log("orchestrator", "start", `${seed.address} depth ${depth}`);
    if (chains.length === 0) {
      log("orchestrator", "error", "no supported chain");
      setApiCalls(caseId, apiCalls);
      markDone(caseId);
      return;
    }

    const searchOsint = async (targets: string[]): Promise<PreparedFinding[]> => {
      if (!hasModelKey() || stopReason || targets.length === 0 || seenUrls.size >= LIMITS.osintFindings) return [];
      if (outOfTime()) {
        stop("time cap");
        return [];
      }
      if (overApi()) {
        stop("api cap");
        return [];
      }
      const asked = await askModel({
        system: AGENT_SYSTEM,
        reasoning: "low",
        tools: true,
        prompt: osintPrompt(targets, seenUrls),
        parse: parseFindings,
      });
      apiCalls += asked.calls;
      setApiCalls(caseId, apiCalls);
      if (asked.value === null) {
        log("osint", "drop", "model output failed validation");
        return [];
      }
      const prepared = asked.value
        .map((finding) => prepareFinding(finding))
        .filter((finding): finding is PreparedFinding => finding !== null);
      const selected = selectFindings(prepared, seenUrls, xUsed);
      if (selected.length === 0) log("osint", "empty", "no sourced findings");
      else log("osint", "findings", `${selected.length} sourced`);
      return selected;
    };

    const acceptFindings = async (findings: PreparedFinding[]) => {
      for (const finding of findings) {
        const saved = await materializeFinding(finding);
        if (saved) {
          seenUrls.add(saved.url);
          if (saved.kind === "post") xUsed += 1;
        }
      }
    };

    const screenFinding = async (finding: PreparedFinding): Promise<SourceCheck> => {
      if (outOfTime() || overApi()) return { status: "downgrade" };
      const screened = await checkSource(finding.url, finding.quote);
      apiCalls += 1;
      setApiCalls(caseId, apiCalls);
      return screened;
    };

    const materializeFinding = async (finding: PreparedFinding): Promise<PreparedFinding | null> => {
      const screened = await screenFinding(finding);
      if (screened.status === "drop") {
        log("osint", "drop", `${finding.url}: ${screened.reason}`);
        return null;
      }
      if (screened.status === "ok") {
        const ids = osintIds(screened.url);
        finding = {
          ...finding,
          url: screened.url,
          nodeId: ids.nodeId,
          edgeId: ids.edgeId,
          kind: isXUrl(screened.url) ? "post" : "article",
          ...(screened.sourceType ? { sourceType: screened.sourceType } : {}),
          ...(screened.date ? { date: screened.date } : {}),
        };
      }
      if (nodes.some((node) => node.id === finding.nodeId) || edges.some((edge) => edge.id === finding.edgeId)) {
        return null;
      }
      let about = resolveAbout(finding.about);
      const createdAt = new Date().toISOString();
      let createdSeed = false;
      if (!about) {
        if (nodes.length + 2 > LIMITS.maxNodes) {
          stop("node cap");
          return null;
        }
        about = {
          id: "n-seed",
          kind: "wallet",
          chain: chains[0],
          address: seed.address.toLowerCase(),
          title: shortAddress(seed.address),
          addedBy: "orchestrator",
          createdAt,
        };
        nodes.push(about);
        createdSeed = true;
      } else if (nodes.length + 1 > LIMITS.maxNodes) {
        stop("node cap");
        return null;
      }
      if (edges.length + 1 > LIMITS.maxEdges) {
        if (createdSeed) nodes.pop();
        stop("edge cap");
        return null;
      }
      const node = findingNode(finding, createdAt);
      const edge: CaseEdge = {
        id: finding.edgeId,
        from: about.id,
        to: node.id,
        kind: "claim",
        evidence: [
          {
            type: "url",
            ref: finding.url,
            ...(finding.quote ? { quote: finding.quote } : {}),
            ...(finding.date ? { date: finding.date } : {}),
            sourceType: finding.sourceType,
          },
        ],
        status: screened.status === "downgrade" ? "downgraded" : "proposed",
        addedBy: "osint",
      };
      if (!caseNodeSchema.safeParse(node).success || !caseEdgeSchema.safeParse(edge).success) {
        if (createdSeed) nodes.pop();
        log("osint", "drop", finding.url);
        return null;
      }
      nodes.push(node);
      edges.push(edge);
      if (screened.status === "downgrade") log("fact-checker", "downgrade", `${edge.id} source unchecked`);
      return finding;
    };

    const resolveAbout = (about: string): CaseNode | undefined => {
      const needle = about.trim().toLowerCase();
      return nodes.find(
        (node) =>
          node.id === about ||
          node.address?.toLowerCase() === needle ||
          node.title.toLowerCase() === needle ||
          node.label?.name.toLowerCase() === needle,
      );
    };

    if (!hasModelKey()) log("osint", "skip", "XAI_API_KEY is unset");
    const tracePromise = (async (): Promise<TraceResult> => {
      try {
        return await traceImpl({ address: seed.address.toLowerCase(), chains, depth });
      } catch (error) {
        const message = error instanceof Error ? error.message : "trace failed";
        log("tracer", "error", message);
        return { nodes: [], edges: [], apiCalls: 0, warnings: [] };
      }
    })();
    const earlyPromise = hasModelKey() ? searchOsint([seed.address]) : Promise.resolve([]);
    const [traced, earlyFindings] = await Promise.all([tracePromise, earlyPromise]);
    apiCalls += Number.isFinite(traced.apiCalls) ? traced.apiCalls : 0;
    setApiCalls(caseId, apiCalls);
    for (const warning of traced.warnings ?? []) log("tracer", "error", warning);
    log(
      "tracer",
      "trace",
      `${traced.nodes?.length ?? 0} nodes, ${traced.edges?.length ?? 0} edges, ${traced.apiCalls ?? 0} calls`,
    );
    if (apiCalls >= LIMITS.maxApiCalls) stop("api cap");

    takeTrace(traced, nodes, edges, log, stop);
    const budget = { apiCalls };
    const labeled = await labelNodes(nodes, budget);
    apiCalls = budget.apiCalls;
    nodes = labeled.nodes;
    setApiCalls(caseId, apiCalls);
    if (nodes.some((node) => node.address && node.chain)) {
      if (labeled.labeled.length === 0) log("labeler", "label", "no labels matched");
      else for (const name of labeled.labeled) log("labeler", "label", name);
    }
    if (overApi()) stop("api cap");

    await acceptFindings(earlyFindings);
    const bridges = nodes.filter((node) => node.label?.category === "bridge");
    if (bridges.length > 0) {
      const inferences = edges.filter((edge) => edge.kind === "inference").length;
      log(
        "bridge-hunter",
        inferences > 0 ? "keep" : "skip",
        inferences > 0
          ? `Kept ${inferences} inference edges from the tracer`
          : `Bridge label on ${bridges.map((node) => node.title).join(", ")}. Destination search belongs to trace().`,
      );
    }

    if (hasModelKey() && !stopReason && seenUrls.size < LIMITS.osintFindings) {
      const names = [...new Set(nodes.flatMap((node) => (node.label?.name ? [node.label.name] : [])))].slice(0, 8);
      const hashes: string[] = [];
      for (const edge of edges) {
        if (edge.kind !== "transfer") continue;
        for (const item of edge.evidence) {
          if (item.type === "tx" && isTxHash(item.ref) && !hashes.includes(item.ref)) hashes.push(item.ref);
        }
      }
      if (names.length > 0 || hashes.length > 0) {
        const targets = [...new Set([seed.address, ...names, ...hashes.slice(0, 3)])];
        await acceptFindings(await searchOsint(targets));
      }
    }

    const reviews = edges.map((edge) => {
      if (!caseEdgeSchema.safeParse(edge).success) {
        return { before: edge, after: { ...edge, status: "rejected" as const }, reason: "no evidence", kept: false };
      }
      const reviewed = reviewEdge(edge);
      return { before: edge, after: reviewed.edge, reason: reviewed.reason, kept: true };
    });
    const reviewedEdges = reviews.filter((review) => review.kept).map((review) => review.after);
    const published = prune(nodes, reviewedEdges);
    const keptIds = new Set(published.edges.map((edge) => edge.id));
    for (const review of reviews) review.kept = review.kept && keptIds.has(review.after.id);

    for (const node of published.nodes) saveNode(caseId, node);
    for (const review of reviews) {
      if (!review.kept) continue;
      if (review.before.status === review.after.status) saveEdge(caseId, review.after);
      else saveEdge(caseId, { ...review.after, status: review.before.status });
    }

    if (!hasModelKey()) log("analyst", "skip", "XAI_API_KEY is unset");
    else if (published.nodes.length === 0) log("analyst", "skip", "nothing on the board");
    else if (outOfTime()) stop("time cap");
    else if (overApi()) stop("api cap");
    else {
      const asked = await askModel({
        system: AGENT_SYSTEM,
        reasoning: "medium",
        tools: true,
        prompt: analystPrompt(published.nodes, published.edges),
        parse: parseNotes,
      });
      apiCalls += asked.calls;
      setApiCalls(caseId, apiCalls);
      if (asked.value === null) log("analyst", "drop", "model output failed validation");
      else {
        const notes = groundNotes(
          asked.value,
          published.nodes,
          published.edges.filter((edge) => edge.status !== "rejected"),
        );
        if (!notes) log("analyst", "drop", "notes cited evidence that is not on the board");
        else {
          setNotes(caseId, notes);
          log("analyst", "notes", "case notes ready");
        }
      }
    }

    let removed = 0;
    let downgraded = 0;
    for (const review of reviews) {
      if (!review.reason || review.before.status === review.after.status) {
        if (!review.kept && review.reason) {
          removed += 1;
          log("fact-checker", "remove", `${review.before.id}: ${review.reason}`);
        }
        continue;
      }
      if (!review.kept) {
        removed += 1;
        log("fact-checker", "remove", `${review.before.id}: ${review.reason}`);
        continue;
      }
      replaceEdge(caseId, review.after);
      if (review.after.status === "rejected") {
        removed += 1;
        log("fact-checker", "remove", `${review.after.id}: ${review.reason}`);
      } else {
        downgraded += 1;
        log("fact-checker", "downgrade", `${review.after.id}: ${review.reason}`);
      }
    }
    const kept = published.edges.filter((edge) => edge.status !== "rejected" && edge.status !== "downgraded").length;
    log("fact-checker", "verdict", `${removed} removed, ${downgraded} downgraded, ${kept} kept`);

    if (!hasModelKey()) log("fact-checker", "skip", "XAI_API_KEY is unset");
    else if (outOfTime()) stop("time cap");
    else if (overApi()) stop("api cap");
    else {
      const weak = weakEdges(published.edges);
      if (weak.length === 0) log("fact-checker", "skip", "no weak claim to re-check");
      else {
        const asked = await askModel({
          system: AGENT_SYSTEM,
          reasoning: "low",
          tools: true,
          prompt: factPrompt(weak),
          parse: parseVerdicts,
        });
        apiCalls += asked.calls;
        setApiCalls(caseId, apiCalls);
        if (asked.value === null) log("fact-checker", "drop", "model output failed validation");
        else {
          const weakIds = new Set(weak.map((edge) => edge.id));
          for (const verdict of asked.value) {
            if (!weakIds.has(verdict.id)) continue;
            const current = published.edges.find((edge) => edge.id === verdict.id);
            if (!current) continue;
            const next = applyVerdict(current, verdict.verdict);
            const reason = safeReason(verdict.reason);
            if (next.status === current.status) {
              log("fact-checker", "keep", `${current.id}: ${reason}`);
              continue;
            }
            replaceEdge(caseId, next);
            current.status = next.status;
            log("fact-checker", next.status === "rejected" ? "remove" : "downgrade", `${current.id}: ${reason}`);
          }
        }
      }
    }

    setApiCalls(caseId, apiCalls);
    markDone(caseId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "case failed";
    try {
      log("orchestrator", "error", message);
    } catch {
      // The case row may already be unusable.
    }
    const events = listEvents(caseId);
    if (!events.some((payload) => payload.event === "case.done" || payload.event === "case.error")) {
      markError(caseId, message);
    }
    throw error;
  }
}

function takeTrace(
  traced: TraceResult,
  nodes: CaseNode[],
  edges: CaseEdge[],
  log: (agent: AgentName, action: string, detail?: string) => void,
  stop: (reason: string) => void,
) {
  for (const node of traced.nodes ?? []) {
    if (nodes.length >= LIMITS.maxNodes) {
      stop("node cap");
      break;
    }
    if (!caseNodeSchema.safeParse(node).success || nodes.some((item) => item.id === node.id)) {
      if (!caseNodeSchema.safeParse(node).success) log("tracer", "drop", `node ${node.id || "unknown"} failed validation`);
      continue;
    }
    nodes.push(node);
  }
  for (const edge of traced.edges ?? []) {
    if (edges.length >= LIMITS.maxEdges) {
      stop("edge cap");
      break;
    }
    if (!caseEdgeSchema.safeParse(edge).success) {
      log("fact-checker", "remove", `${edge.id || "unknown"}: no evidence`);
      continue;
    }
    if (edges.some((item) => item.id === edge.id)) continue;
    edges.push(edge);
  }
}

function prune(nodes: CaseNode[], edges: CaseEdge[]): { nodes: CaseNode[]; edges: CaseEdge[] } {
  let currentNodes = nodes;
  let currentEdges = edges;
  for (let pass = 0; pass < 6; pass += 1) {
    const published = currentNodes.filter(
      (node) => caseNodeSchema.safeParse(node).success && nodePublishable(node, currentEdges),
    );
    const ids = new Set(published.map((node) => node.id));
    const linked = currentEdges.filter(
      (edge) => ids.has(edge.from) && ids.has(edge.to) && caseEdgeSchema.safeParse(edge).success,
    );
    if (published.length === currentNodes.length && linked.length === currentEdges.length) {
      return { nodes: published, edges: linked };
    }
    currentNodes = published;
    currentEdges = linked;
  }
  return { nodes: currentNodes, edges: currentEdges };
}

function osintPrompt(targets: string[], seen: Set<string>): string {
  const prior = [...seen];
  return `Find public reporting about these addresses and entities:
${targets.join("\n")}

Use web_search and x_search. Return a JSON array only. Each object:
{ "about": "<node id, address, or entity name>", "claim": "<one sentence>", "url": "<https source>", "quote": "<25 words or fewer copied from the source>", "date": "<YYYY-MM-DD or null>", "sourceType": "news" | "official" | "researcher" | "forum" | "other" }

Skip anything without an https URL. At most ${LIMITS.osintFindings} findings, and at most ${LIMITS.osintFromX} from X. Prefer official statements, news, and known researchers.
If a source names a private individual, set claim to "named in source" and do not include the person's name, home, phone, or employer.
${prior.length > 0 ? `Do not repeat these URLs:\n${prior.join("\n")}` : ""}`;
}

function analystPrompt(nodes: CaseNode[], edges: CaseEdge[]): string {
  const graph = {
    nodes: nodes.map((node) => ({
      id: node.id,
      kind: node.kind,
      chain: node.chain,
      address: node.address,
      title: node.title,
      label: node.label,
      meta: node.meta,
    })),
    edges: edges
      .filter((edge) => edge.status !== "rejected")
      .map((edge) => ({
        id: edge.id,
        from: edge.from,
        to: edge.to,
        kind: edge.kind,
        status: edge.status,
        confidence: edge.confidence,
        evidence: edge.evidence,
        amount: edge.amount,
        time: edge.time,
      })),
  };
  return `Write case notes as JSON from this graph only:
{ "summary": "120 words or fewer", "timeline": [{"time":"","event":"","evidence":[{"type":"tx"|"url","ref":""}]}], "patterns": [{"name":"","nodes":[""],"evidence":[{"type":"tx"|"url","ref":""}]}], "openQuestions": [""] }

Use only evidence refs already present in the graph. Do not invent a tx hash, URL, quote, or label. Timeline has at most 8 entries. Say where the trail ends or is uncertain.
Graph:
${JSON.stringify(graph)}`;
}

function factPrompt(edges: CaseEdge[]): string {
  const brief = edges.map((edge) => ({
    id: edge.id,
    kind: edge.kind,
    status: edge.status,
    confidence: edge.confidence,
    evidence: edge.evidence,
  }));
  return `For each claim or inference, decide if its URL or tx hash supports it. Return a JSON array of verdict objects:
[{ "id": "<edge id>", "verdict": "keep" | "downgrade" | "remove", "reason": "<short>" }]

Downgrade claims supported only by anonymous posts. Remove anything without evidence. Do not invent a source.
Edges:
${JSON.stringify(brief)}`;
}

function safeReason(reason: string): string {
  if (hasPrivateMarker(reason)) return "named in source";
  return truncateWords(redactPrivate(reason), 40);
}
