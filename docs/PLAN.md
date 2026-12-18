# Aquila — build plan

Hackathon clock: Fri 18 Dec 2026, plan locked ~13:25. Code freeze **16:00**. Demo video **16:30**. Submit **17:30** (hard stop 18:00).

Functional spec: [DESIGN.md](DESIGN.md). This file overrides it where they disagree. The override that matters for the look and the name is the brand section below.

Four people, four git worktrees, one Next.js app. Step 0 lands the contracts. After that, stay inside the ownership map in [AGENTS.md](../AGENTS.md).

## Brand

The product name is **Aquila**. DESIGN.md's working title "Redstring" is retired. Do not use it in the UI, README, or submission form.

The mark is a line eagle, wings up, head to the right, tail to the left, talons under the beak. Source file: [docs/brand/aquila-mark.svg](brand/aquila-mark.svg). Stroke uses `currentColor`. Do not redraw a different bird, and do not add a fill, a gradient mesh, or a cartoon eye.

CI is clean and gray / metallic.

- Background `#f2f3f5`. Cards `#fbfbfc`. Ink `#1a1d21`. Secondary ink `#5c6570`.
- Hairline `#d8dbe1`. Metal `#8e97a3`.
- Fact string (`transfer`): solid `#2f343b`, 2px.
- Claim string (`claim`): dashed `#6d7580`.
- Guess string (`inference`): dotted `#a0a7b1`, label is the confidence percent.
- Chain lanes are horizontal bands separated by a `#e4e6ea` rule and a small text label (`ETH`, `ARB`, `BASE`). No chain-brand colors in the chrome.
- Header: the eagle at 28px in `#5c6570`, then the word **Aquila** in a neutral grotesk, weight 500, slight tracking, color `#1a1d21`.
- No cork, pushpins, paper grain, red yarn, or drop shadows heavier than `0 1px 2px rgba(26,29,33,0.06)`.

Step 0 copies the mark to `public/aquila-mark.svg`.

## Decisions

One line each. Change the line, then tell the others. Do not "improve" a default in a side branch.

- Name is Aquila. The eagle mark and the gray metallic CI above are mandatory for anything on screen.
- Chains are Ethereum (1), Arbitrum (42161), and Base (8453). If the free Blockscout key rejects Base, drop Base and ship Ethereum + Arbitrum. Do not add a replacement chain today.
- Depth default is 2. Keep the top 8 counterparties per node after the dust filter.
- Dust: drop a counterparty when estimated USD is under $50. If USD is missing, drop it when it is under 0.1% of that node's summed transferred value. Then keep the top 8.
- Time window: fetch at most 3 pages (50 items) per endpoint per address, find the largest transfer, keep flows within ±30 days of it.
- Terminal labels (do not expand): `exchange`, `bridge`, `mixer`, `defi`, `sanctioned`. Do expand `exploiter`, `other`, and unlabeled wallets.
- Tracer, bridge hunter, and labeler are deterministic TypeScript. No LLM on those paths.
- Models: OSINT, Analyst, and Fact-checker use `grok-4.7` via `@ai-sdk/xai` (`xai.responses`, `xai.tools.webSearch()`, `xai.tools.xSearch()`). Reasoning low for OSINT and Fact-checker, medium for Analyst. If the reasoning parameter errors, omit it. Fallback model `grok-4-1-fast-non-reasoning` if 4.7 is too slow for a demo run. Never send `searchParameters` (HTTP 410).
- OSINT starts on the seed address in parallel with the tracer. One follow-up query runs after labels exist, then the analyst. Cap 8 findings, at most 4 from X.
- Domain policy: do not set `allowedDomains` (max 5). Drop non-https URLs and the blocklist `t.me`, `bit.ly`, `tinyurl.com`, `linktr.ee`. Prefer official and news hosts by sorting, not by a hard allowlist.
- Transfer facts are edges with a tx hash. The `tx` node kind stays in the type and is unused.
- Layout is `@dagrejs/dagre` for x, then y is forced into chain lanes. Do not add `elkjs` unless the lanes are unreadable at 15:00.
- Export is a Markdown download plus the same report on a print-ready page (`window.print`). No PDF library.
- Removing an edge sets `status: "rejected"` and emits `edge.updated`. The board does not draw rejected edges. Downgraded edges stay, with a small "downgraded" label.
- Wallets and contracts must have an address and at least one edge. `article`, `post`, and `note` nodes carry `meta.evidence` with at least one https URL. Entity nodes carry `label.source` as an https URL.
- Demo case is one address from the public FBI/IC3 Bybit (Feb 2025) attribution, written to `data/demo/seed.json` only after that primary source is open. The committed mock case is fictional and is not that incident. If the primary source is unreachable by 13:50, switch to a smaller public post-mortem and say so in the video.
- Avalanche notary (DESIGN.md §16) starts only after M3 and after the video is recorded.
- The app runs locally with `npm run dev`. Required env: `XAI_API_KEY`, `BLOCKSCOUT_API_KEY`, `ETHERSCAN_API_KEY`. Leave `NOTARY_PRIVATE_KEY` unset until the stretch.
- Orchestrator order: tracer + labeler, OSINT in parallel on the seed, bridge hunter only when a bridge label appears, one OSINT follow-up, analyst, fact-checker.
- `dig` and `POST /api/cases/:id/ask` are not in the freeze.

## Repo layout

```
src/contracts/            frozen after Step 0
src/app/page.tsx          A
src/app/layout.tsx        A
src/app/globals.css       A
src/app/api/cases/        C  except export
src/app/api/cases/[id]/export/route.ts   A
src/board/                A
src/adapters/             B
src/tracer/               B
src/db/index.ts           frozen after Step 0
src/db/cache.ts           B
src/db/cases.ts           C
src/db/labels.ts          D
src/agents/               C
src/labels/lookup.ts      D
scripts/import-labels.ts  D
scripts/prefetch-demo.ts  D
scripts/check-demo.ts     D
data/labels/              D
data/demo/                D  committed public data only
public/aquila-mark.svg    copy of docs/brand/aquila-mark.svg
docs/DESIGN.md            frozen
docs/PLAN.md              this file
docs/BUILD_LOG.md         D
docs/VIDEO.md             D
docs/brand/aquila-mark.svg  frozen mark
.env.example              Step 0
```

`package.json` and `next.config.ts` change only in Step 0. `next.config.ts` must set `serverExternalPackages: ["better-sqlite3"]`.

SQLite runtime file `data/redstring.db` is gitignored (keep the filename; do not bikeshed it). `data/demo/case.json` and `data/demo/events.jsonl` are committed.

## Contracts

Step 0 writes these to `src/contracts/types.ts`, `events.ts`, `tools.ts`, and `schemas.ts`. Zod schemas mirror the types. LLM output is parsed with zod and nothing else.

```ts
export type Chain = "ethereum" | "arbitrum" | "base";
export type AgentName =
  | "orchestrator" | "tracer" | "bridge-hunter" | "labeler"
  | "osint" | "analyst" | "fact-checker";
export type NodeKind = "wallet" | "contract" | "entity" | "tx" | "article" | "post" | "note";
export type LabelCategory =
  | "exchange" | "bridge" | "mixer" | "defi" | "sanctioned" | "exploiter" | "other";
export type EdgeKind = "transfer" | "claim" | "inference";
export type EdgeStatus = "proposed" | "confirmed" | "rejected" | "downgraded";

export interface Evidence {
  type: "tx" | "url";
  ref: string;            // 0x tx hash, or https URL
  quote?: string;         // ≤ 25 words
  date?: string;          // YYYY-MM-DD
  sourceType?: "news" | "official" | "researcher" | "forum" | "other";
}

export interface CaseNode {
  id: string;
  kind: NodeKind;
  chain?: Chain;
  address?: string;
  title: string;
  label?: { name: string; category: LabelCategory; source: string };
  meta?: Record<string, unknown>;
  addedBy: AgentName;
  createdAt: string;
  pinned?: boolean;
  hidden?: boolean;
}

export interface CaseEdge {
  id: string;
  from: string;
  to: string;
  kind: EdgeKind;
  amount?: { value: string; token: string; usd?: number };
  time?: string;
  evidence: Evidence[];   // length ≥ 1
  confidence?: number;    // inference only, 0–1
  status: EdgeStatus;
  addedBy: AgentName;
}

export interface CaseNotes {
  summary: string;
  timeline: { time: string; event: string; evidence: Evidence[] }[];
  patterns: { name: string; nodes: string[]; evidence: Evidence[] }[];
  openQuestions: string[];
}

export interface AgentEvent {
  at: string;
  agent: AgentName;
  action: string;
  detail?: string;
}

export interface Case {
  id: string;
  seed: { address: string; chains: Chain[]; depth: number };
  nodes: CaseNode[];
  edges: CaseEdge[];
  notes?: CaseNotes;
  log: AgentEvent[];
  fingerprint?: string;
  apiCalls?: number;
}
```

### SSE

`GET /api/cases/:id/events` returns `Content-Type: text/event-stream`. Each event is one JSON object in `data:`.

- `node.added` `{ node: CaseNode }`
- `edge.added` `{ edge: CaseEdge }`
- `edge.updated` `{ edge: CaseEdge }`
- `notes.ready` `{ notes: CaseNotes }`
- `agent.event` `{ event: AgentEvent }`
- `case.done` `{ caseId: string; stats: { nodes: number; edges: number; apiCalls: number } }`
- `case.error` `{ message: string }`

`id=mock` replays the mock case on a short timer and calls no external API. `id=demo` replays `data/demo/events.jsonl` the same way, after D has prefetched it.

### HTTP

- `POST /api/cases` `{ address, chains, depth }` → `{ caseId }` and starts the orchestrator.
- `GET /api/cases/:id` → `Case`.
- `GET /api/cases/:id/events` → SSE. Replay the stored log, then live events.
- `POST /api/cases/:id/actions` `{ type: "confirm" | "reject" | "hide" | "pin", target: "node" | "edge", id: string }`.
- `GET /api/cases/:id/export?format=md` → `text/markdown`.

### Tools

The orchestrator calls these. The model does not.

```ts
getTransactions(i: { chain: Chain; address: string; limit?: number }): Promise<NormalizedTx[]>
getTokenTransfers(i: { chain: Chain; address: string; limit?: number }): Promise<NormalizedTransfer[]>
getInternalTxs(i: { chain: Chain; address: string; limit?: number }): Promise<NormalizedTx[]>
lookupLabel(i: { chain: Chain; address: string }): Promise<
  { name: string; category: LabelCategory; source: string } | null
>
getContractSource(i: { chain: Chain; address: string }): Promise<{ verified: boolean; name?: string }>
```

`NormalizedTx` and `NormalizedTransfer` are B's types in `src/adapters/types.ts`. Minimum fields: `hash`, `from`, `to`, `time`, `chain`, `value`, `token`, `usd?`.

OSINT and the fact-checker use xAI server tools `web_search` and `x_search`. Our code parses the model's JSON:

```ts
{ about: string; claim: string; url: string; quote: string; date: string | null;
  sourceType: "news" | "official" | "researcher" | "forum" | "other" }

{ id: string; verdict: "keep" | "downgrade" | "remove"; reason: string }
```

Analyst JSON is `CaseNotes`. No URL → drop the finding. Quote over 25 words → truncate. A named private individual → title `named in source`, do not copy the name.

### Mock case

`src/contracts/mock-case.json`. Fictional. Fifteen nodes, transfer + claim + inference. Every edge has evidence. One claim is already `downgraded`. `notes` is filled so the sticky note renders before the analyst exists. The Step 0 test loads this file and checks those invariants.

```json
{
  "id": "mock",
  "seed": {
    "address": "0x1111111111111111111111111111111111111111",
    "chains": ["ethereum", "arbitrum", "base"],
    "depth": 2
  },
  "apiCalls": 0,
  "nodes": [
    {
      "id": "n-seed",
      "kind": "wallet",
      "chain": "ethereum",
      "address": "0x1111111111111111111111111111111111111111",
      "title": "Seed wallet",
      "meta": { "txCount": 4 },
      "addedBy": "tracer",
      "createdAt": "2024-06-12T15:00:00.000Z"
    },
    {
      "id": "n-hop",
      "kind": "wallet",
      "chain": "ethereum",
      "address": "0x2222222222222222222222222222222222222222",
      "title": "Hop 1",
      "meta": { "txCount": 3 },
      "addedBy": "tracer",
      "createdAt": "2024-06-12T15:00:01.000Z"
    },
    {
      "id": "n-split",
      "kind": "wallet",
      "chain": "ethereum",
      "address": "0x3333333333333333333333333333333333333333",
      "title": "Hop 2",
      "meta": { "txCount": 2 },
      "addedBy": "tracer",
      "createdAt": "2024-06-12T15:00:02.000Z"
    },
    {
      "id": "n-router",
      "kind": "contract",
      "chain": "ethereum",
      "address": "0x4444444444444444444444444444444444444444",
      "title": "Unverified contract",
      "meta": { "verified": false },
      "addedBy": "labeler",
      "createdAt": "2024-06-12T15:00:03.000Z"
    },
    {
      "id": "n-deposit",
      "kind": "wallet",
      "chain": "ethereum",
      "address": "0x5555555555555555555555555555555555555555",
      "title": "Example Exchange deposit",
      "label": {
        "name": "Example Exchange",
        "category": "exchange",
        "source": "https://example.com/labels/example-exchange"
      },
      "addedBy": "labeler",
      "createdAt": "2024-06-12T15:00:04.000Z"
    },
    {
      "id": "n-exchange",
      "kind": "entity",
      "title": "Example Exchange",
      "label": {
        "name": "Example Exchange",
        "category": "exchange",
        "source": "https://example.com/labels/example-exchange"
      },
      "addedBy": "labeler",
      "createdAt": "2024-06-12T15:00:05.000Z"
    },
    {
      "id": "n-bridge",
      "kind": "contract",
      "chain": "ethereum",
      "address": "0x6666666666666666666666666666666666666666",
      "title": "Example Bridge",
      "label": {
        "name": "Example Bridge",
        "category": "bridge",
        "source": "https://example.com/labels/example-bridge"
      },
      "meta": { "verified": true },
      "addedBy": "labeler",
      "createdAt": "2024-06-12T15:00:06.000Z"
    },
    {
      "id": "n-arb",
      "kind": "wallet",
      "chain": "arbitrum",
      "address": "0x7777777777777777777777777777777777777777",
      "title": "Bridge destination",
      "meta": { "txCount": 1 },
      "addedBy": "bridge-hunter",
      "createdAt": "2024-06-12T15:00:07.000Z"
    },
    {
      "id": "n-base",
      "kind": "wallet",
      "chain": "base",
      "address": "0x8888888888888888888888888888888888888888",
      "title": "Base hop",
      "meta": { "txCount": 1 },
      "addedBy": "bridge-hunter",
      "createdAt": "2024-06-12T15:00:08.000Z"
    },
    {
      "id": "n-fresh",
      "kind": "wallet",
      "chain": "ethereum",
      "address": "0x9999999999999999999999999999999999999999",
      "title": "Fresh wallet",
      "meta": { "txCount": 2 },
      "addedBy": "tracer",
      "createdAt": "2024-06-12T15:00:09.000Z"
    },
    {
      "id": "n-mixer",
      "kind": "entity",
      "chain": "ethereum",
      "address": "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "title": "Example Mixer",
      "label": {
        "name": "Example Mixer",
        "category": "mixer",
        "source": "https://example.com/labels/example-mixer"
      },
      "addedBy": "labeler",
      "createdAt": "2024-06-12T15:00:10.000Z"
    },
    {
      "id": "n-fbi",
      "kind": "article",
      "title": "Official statement on the seed address",
      "meta": {
        "outlet": "Example Authority",
        "evidence": [
          {
            "type": "url",
            "ref": "https://example.com/official/mock-statement",
            "quote": "The statement lists the seed address among published addresses.",
            "date": "2024-06-01",
            "sourceType": "official"
          }
        ]
      },
      "addedBy": "osint",
      "createdAt": "2024-06-12T15:00:11.000Z"
    },
    {
      "id": "n-news",
      "kind": "article",
      "title": "News write-up of the mock incident",
      "meta": {
        "outlet": "Example News",
        "evidence": [
          {
            "type": "url",
            "ref": "https://example.com/news/mock-incident",
            "quote": "Funds moved from the seed through a fresh hop the same day.",
            "date": "2024-06-02",
            "sourceType": "news"
          }
        ]
      },
      "addedBy": "osint",
      "createdAt": "2024-06-12T15:00:12.000Z"
    },
    {
      "id": "n-post",
      "kind": "post",
      "title": "named in source",
      "meta": {
        "handle": "example_researcher",
        "evidence": [
          {
            "type": "url",
            "ref": "https://example.com/x/mock-thread",
            "quote": "A thread links the seed to the hop and names a private individual.",
            "date": "2024-06-03",
            "sourceType": "forum"
          }
        ]
      },
      "addedBy": "osint",
      "createdAt": "2024-06-12T15:00:13.000Z"
    },
    {
      "id": "n-notes",
      "kind": "note",
      "title": "Case notes",
      "pinned": true,
      "meta": {
        "evidence": [
          {
            "type": "url",
            "ref": "https://example.com/official/mock-statement",
            "quote": "Official statement lists the seed address.",
            "date": "2024-06-01",
            "sourceType": "official"
          }
        ]
      },
      "addedBy": "analyst",
      "createdAt": "2024-06-12T15:00:14.000Z"
    }
  ],
  "edges": [
    {
      "id": "e-seed-hop",
      "from": "n-seed",
      "to": "n-hop",
      "kind": "transfer",
      "amount": { "value": "120000", "token": "USDT", "usd": 120000 },
      "time": "2024-06-12T12:00:00.000Z",
      "evidence": [{ "type": "tx", "ref": "0xa1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1", "date": "2024-06-12" }],
      "status": "proposed",
      "addedBy": "tracer"
    },
    {
      "id": "e-hop-deposit",
      "from": "n-hop",
      "to": "n-deposit",
      "kind": "transfer",
      "amount": { "value": "80000", "token": "USDT", "usd": 80000 },
      "time": "2024-06-12T12:20:00.000Z",
      "evidence": [{ "type": "tx", "ref": "0xb2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2", "date": "2024-06-12" }],
      "status": "proposed",
      "addedBy": "tracer"
    },
    {
      "id": "e-hop-bridge",
      "from": "n-hop",
      "to": "n-bridge",
      "kind": "transfer",
      "amount": { "value": "30000", "token": "USDT", "usd": 30000 },
      "time": "2024-06-12T12:40:00.000Z",
      "evidence": [{ "type": "tx", "ref": "0xc3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3", "date": "2024-06-12" }],
      "status": "proposed",
      "addedBy": "tracer"
    },
    {
      "id": "e-bridge-arb",
      "from": "n-bridge",
      "to": "n-arb",
      "kind": "inference",
      "amount": { "value": "29400", "token": "USDT", "usd": 29400 },
      "time": "2024-06-12T12:55:00.000Z",
      "evidence": [{ "type": "tx", "ref": "0xd4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4", "quote": "Incoming amount is within 2 percent inside 60 minutes.", "date": "2024-06-12" }],
      "confidence": 0.82,
      "status": "proposed",
      "addedBy": "bridge-hunter"
    },
    {
      "id": "e-hop-split",
      "from": "n-hop",
      "to": "n-split",
      "kind": "transfer",
      "amount": { "value": "10000", "token": "USDT", "usd": 10000 },
      "time": "2024-06-12T13:00:00.000Z",
      "evidence": [{ "type": "tx", "ref": "0xe5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5", "date": "2024-06-12" }],
      "status": "proposed",
      "addedBy": "tracer"
    },
    {
      "id": "e-split-fresh",
      "from": "n-split",
      "to": "n-fresh",
      "kind": "transfer",
      "amount": { "value": "9500", "token": "USDT", "usd": 9500 },
      "time": "2024-06-12T13:10:00.000Z",
      "evidence": [{ "type": "tx", "ref": "0xf6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6f6", "date": "2024-06-12" }],
      "status": "proposed",
      "addedBy": "tracer"
    },
    {
      "id": "e-fresh-base",
      "from": "n-fresh",
      "to": "n-base",
      "kind": "inference",
      "amount": { "value": "9000", "token": "USDC", "usd": 9000 },
      "time": "2024-06-12T14:10:00.000Z",
      "evidence": [{ "type": "tx", "ref": "0xa7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7", "quote": "Amount is close but the delay is outside the usual window.", "date": "2024-06-12" }],
      "confidence": 0.44,
      "status": "proposed",
      "addedBy": "bridge-hunter"
    },
    {
      "id": "e-seed-router",
      "from": "n-seed",
      "to": "n-router",
      "kind": "transfer",
      "amount": { "value": "5.2", "token": "ETH", "usd": 18000 },
      "time": "2024-06-12T11:40:00.000Z",
      "evidence": [{ "type": "tx", "ref": "0xb8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8b8", "date": "2024-06-12" }],
      "status": "proposed",
      "addedBy": "tracer"
    },
    {
      "id": "e-router-split",
      "from": "n-router",
      "to": "n-split",
      "kind": "transfer",
      "amount": { "value": "5.0", "token": "ETH", "usd": 17300 },
      "time": "2024-06-12T11:48:00.000Z",
      "evidence": [{ "type": "tx", "ref": "0xc9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9c9", "date": "2024-06-12" }],
      "status": "proposed",
      "addedBy": "tracer"
    },
    {
      "id": "e-fresh-mixer",
      "from": "n-fresh",
      "to": "n-mixer",
      "kind": "transfer",
      "amount": { "value": "4000", "token": "USDT", "usd": 4000 },
      "time": "2024-06-12T13:30:00.000Z",
      "evidence": [{ "type": "tx", "ref": "0xd0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0", "date": "2024-06-12" }],
      "status": "proposed",
      "addedBy": "tracer"
    },
    {
      "id": "e-fbi-seed",
      "from": "n-fbi",
      "to": "n-seed",
      "kind": "claim",
      "evidence": [{
        "type": "url",
        "ref": "https://example.com/official/mock-statement",
        "quote": "The statement lists the seed address among published addresses.",
        "date": "2024-06-01",
        "sourceType": "official"
      }],
      "status": "proposed",
      "addedBy": "osint"
    },
    {
      "id": "e-news-hop",
      "from": "n-news",
      "to": "n-hop",
      "kind": "claim",
      "evidence": [{
        "type": "url",
        "ref": "https://example.com/news/mock-incident",
        "quote": "Funds moved from the seed through a fresh hop the same day.",
        "date": "2024-06-02",
        "sourceType": "news"
      }],
      "status": "proposed",
      "addedBy": "osint"
    },
    {
      "id": "e-post-seed",
      "from": "n-post",
      "to": "n-seed",
      "kind": "claim",
      "evidence": [{
        "type": "url",
        "ref": "https://example.com/x/mock-thread",
        "quote": "A thread links the seed to the hop and names a private individual.",
        "date": "2024-06-03",
        "sourceType": "forum"
      }],
      "status": "downgraded",
      "addedBy": "fact-checker"
    },
    {
      "id": "e-label-deposit",
      "from": "n-exchange",
      "to": "n-deposit",
      "kind": "claim",
      "evidence": [{
        "type": "url",
        "ref": "https://example.com/labels/example-exchange",
        "quote": "Public label list marks this address as an exchange deposit.",
        "date": "2024-01-15",
        "sourceType": "other"
      }],
      "status": "proposed",
      "addedBy": "labeler"
    }
  ],
  "notes": {
    "summary": "Mock case. About 120,000 USDT left the seed for Hop 1, then split toward an exchange deposit, a bridge, and a fresh wallet. The bridge hop onto Arbitrum is a guess at 82 percent. A second hop onto Base is a weaker guess. An official page and a news page name the seed. A forum post was downgraded. The trail stops at the exchange, the mixer, and the two destination wallets.",
    "timeline": [
      {
        "time": "2024-06-01",
        "event": "An official statement publishes the seed address.",
        "evidence": [{ "type": "url", "ref": "https://example.com/official/mock-statement", "date": "2024-06-01", "sourceType": "official" }]
      },
      {
        "time": "2024-06-12T12:00:00.000Z",
        "event": "120,000 USDT moves from the seed to Hop 1.",
        "evidence": [{ "type": "tx", "ref": "0xa1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1", "date": "2024-06-12" }]
      },
      {
        "time": "2024-06-12T12:20:00.000Z",
        "event": "80,000 USDT reaches the Example Exchange deposit address.",
        "evidence": [{ "type": "tx", "ref": "0xb2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2", "date": "2024-06-12" }]
      },
      {
        "time": "2024-06-12T12:55:00.000Z",
        "event": "A likely bridge arrival on Arbitrum. Guess, 82 percent.",
        "evidence": [{ "type": "tx", "ref": "0xd4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4", "date": "2024-06-12" }]
      }
    ],
    "patterns": [
      {
        "name": "Split after the first hop",
        "nodes": ["n-hop", "n-deposit", "n-bridge", "n-split"],
        "evidence": [{ "type": "tx", "ref": "0xb2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2", "date": "2024-06-12" }]
      },
      {
        "name": "Possible bridge to Arbitrum",
        "nodes": ["n-bridge", "n-arb"],
        "evidence": [{ "type": "tx", "ref": "0xd4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4", "date": "2024-06-12" }]
      }
    ],
    "openQuestions": [
      "Is the Arbitrum wallet the same holder, or only a similar amount?",
      "Did the exchange deposit get credited to an account we cannot see?",
      "The Base hop is weak. Is there a better match inside the hour?"
    ]
  },
  "log": [
    { "at": "2024-06-12T15:00:00.000Z", "agent": "tracer", "action": "trace.start", "detail": "Ethereum, depth 2" },
    { "at": "2024-06-12T15:00:04.000Z", "agent": "labeler", "action": "label", "detail": "Example Exchange on the deposit address" },
    { "at": "2024-06-12T15:00:07.000Z", "agent": "bridge-hunter", "action": "guess", "detail": "Arbitrum arrival, confidence 0.82" },
    { "at": "2024-06-12T15:00:11.000Z", "agent": "osint", "action": "finding", "detail": "3 sources, 1 will be downgraded" },
    { "at": "2024-06-12T15:00:14.000Z", "agent": "analyst", "action": "notes.ready", "detail": "Mock summary" },
    { "at": "2024-06-12T15:00:15.000Z", "agent": "fact-checker", "action": "downgrade", "detail": "e-post-seed is an anonymous thread" }
  ]
}
```

Count: 15 nodes, 14 edges. Edges: 8 `transfer`, 4 `claim` (one `downgraded`), 2 `inference`. The post card title is `named in source` so the privacy rule is visible in the mock.

## Step 0

One person. Stop at 20 minutes. The repo already has `README.md` and `docs/`, so scaffold beside it and copy.

```bash
npx create-next-app@latest /tmp/redstring-scaffold \
  --typescript --tailwind --eslint --app --src-dir \
  --import-alias "@/*" --use-npm --turbopack --yes
rsync -a --exclude .git --exclude README.md /tmp/redstring-scaffold/ .
npm install @xyflow/react @dagrejs/dagre better-sqlite3 zod ai @ai-sdk/xai
npm install -D @types/better-sqlite3 tsx
cp docs/brand/aquila-mark.svg public/aquila-mark.svg
```

Then add only this, and push:

- `next.config.ts`: `serverExternalPackages: ["better-sqlite3"]`.
- `.env.example` with `XAI_API_KEY`, `BLOCKSCOUT_API_KEY`, `ETHERSCAN_API_KEY` empty. `.gitignore` includes `.env` and `data/*.db`.
- `src/contracts/types.ts`, `events.ts`, `tools.ts`, `schemas.ts`, `mock-case.json` (the JSON above), `mock-case.test.ts`.
- The test asserts: 15 nodes, every edge has evidence, all three edge kinds exist, one `downgraded` claim, every `article` / `post` / `note` has `meta.evidence`, no node or edge count over the caps.
- `src/db/index.ts` opens `data/redstring.db`.
- Stubs with the tool signatures, throwing `not implemented` or returning null: `src/adapters/blockscout.ts`, `src/adapters/etherscan.ts`, `src/adapters/types.ts`, `src/tracer/trace.ts`, `src/labels/lookup.ts`, `src/agents/orchestrator.ts`.
- `src/board/Board.tsx` and `src/app/page.tsx` render the word Aquila, the eagle from `/aquila-mark.svg`, and the mock node titles on the gray background. No React Flow required in Step 0 if it slips the clock. SSE replay is required.
- `GET src/app/api/cases/mock/events/route.ts` replays the mock (node, edge, notes, log, `case.done`) about 300ms apart. C owns this file after the push.
- `package.json` scripts:

```json
{
  "dev": "next dev",
  "build": "next build",
  "lint": "next lint",
  "test": "find src -name '*.test.ts' -print | xargs tsx --test",
  "trace:once": "tsx src/tracer/cli.ts",
  "labels:import": "tsx scripts/import-labels.ts",
  "demo:prefetch": "tsx scripts/prefetch-demo.ts",
  "demo:check": "tsx scripts/check-demo.ts"
}
```

`src/tracer/cli.ts`, `scripts/import-labels.ts`, `scripts/prefetch-demo.ts`, and `scripts/check-demo.ts` may be empty stubs that print `not implemented` and exit 0, except `demo:check`, which should already fail if `data/demo/case.json` is missing. D replaces them.

```bash
npm test && npm run lint
git add -A && git status
git commit -m "Scaffold Aquila contracts, mock case, and app shell."
git push -u origin HEAD
```

Confirm `.env` is untracked before the commit. If `better-sqlite3` fails to compile, fix the native build. Do not swap libraries.

Everyone else pulls `main` and uses their own worktree.

## Workstreams

Edit only your files. If you need a line in someone else's file, ask in chat.

### A · Board

Files: `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `src/board/**`, `src/app/api/cases/[id]/export/route.ts`.

1. Header with `/aquila-mark.svg` and the word Aquila. Apply the brand hexes. Render `mock-case.json` in React Flow: lanes, card kinds, solid / dashed / dotted strings.
2. Click a card or a string. Side panel shows evidence links, `addedBy`, and status. Confirm and reject call the actions API.
3. SSE client. Apply the seven events. Fade a card in on `node.added`. Point it at `/api/cases/mock/events` until C's orchestrator exists.
4. Filter chips for chain and edge kind. Legend always visible: solid fact, dashed claim, dotted guess.
5. Export: Markdown from the `Case` object, and a print route that uses the same type. Footer line: `Investigative aid, not legal evidence. Verify every source before publishing or acting.`

Depends only on `src/contracts`. Done when the mock replays over SSE on the gray board, all three string styles read clearly, a click shows a tx hash or a URL, and export downloads Markdown.

### B · Data + tracer

Files: `src/adapters/**`, `src/tracer/**`, `src/db/cache.ts`.

1. Run the Blockscout spike, then implement the three GETs. Bearer auth. Chain id in the path. Cache the response body in SQLite keyed by URL for the rest of the day.
2. `trace()` uses the decisions: both directions, dust, top 8, ±30 days, terminals, caps.
3. Emit `transfer` edges only when `hash` is present.
4. Etherscan `getsourcecode`, cached. On failure return `{ verified: false }`.
5. After M1, bridge hunter: a transfer into a `bridge` label, then a destination-chain search, ±2% and 60 minutes. Emit `inference` only, with confidence.

Depends on contracts and `src/db/index.ts`. Done when `npx tsx src/tracer/cli.ts <demo address> ethereum` prints a graph whose every edge has a tx hash, stays inside the caps, and a second run adds no uncached API calls.

### C · Agents

Files: `src/agents/**`, `src/db/cases.ts`, `src/app/api/cases/**` except the export route.

1. Run the Grok spike.
2. Case store: create, append node, edge, and event, tail for SSE.
3. Orchestrator in the decided order. Stop at 60 nodes, 150 edges, 200 API calls, or 90 seconds.
4. Labeler calls `lookupLabel`, then `getContractSource`. No model.
5. OSINT prompt from DESIGN.md §7.5. Zod-parse. Drop rows without a URL. Apply the privacy rule before insert.
6. Analyst runs once, from the graph only. Fact-checker: reject empty evidence locally; call `web_search` only to re-check a claim that has a URL and a weak `sourceType`. Verdicts emit `edge.updated`. `remove` becomes `rejected`.

Depends on contracts, B's `trace()`, and D's `lookupLabel`. A null label is fine until the import lands. Done when `POST /api/cases` on the demo seed streams nodes, at least one claim or a logged empty OSINT result, case notes, one fact-checker verdict, and `case.done`.

### D · Labels, demo, docs

Files: `src/db/labels.ts`, `src/labels/**`, `scripts/**`, `data/**`, `README.md`, `docs/BUILD_LOG.md`, `docs/VIDEO.md`, `.cursor/skills/run-demo-case/SKILL.md`.

1. Pick the demo address from the primary source by 13:50. Write `data/demo/seed.json` as `{ "address": "0x…", "chains": ["ethereum","arbitrum","base"], "depth": 2, "source": "<https url>" }`.
2. Import labels in this order: OFAC, Forta exploit tags (`exploiter`), eth-labels filtered to the three chains and our categories. Add `data/labels/manual.csv` for demo counterparties. `label.source` is always a URL.
3. After M1, `npm run demo:prefetch` runs the orchestrator once and writes `data/demo/case.json` and `data/demo/events.jsonl`. Play demo replays that file and does not touch the network.
4. README: how to run, the three env vars, the evidence rule, the caps, the Aquila name. `docs/VIDEO.md` follows DESIGN.md §14 with the name Aquila and the gray board. `docs/BUILD_LOG.md` uses the template below.
5. After the first cached run, add the skill `.cursor/skills/run-demo-case/SKILL.md`. It runs `npm run demo:check` and does not call paid APIs. The check fails if any edge lacks evidence, if any of the three kinds is missing, if notes are missing, or if a cap is exceeded.

Done when a fresh clone can `npm run dev`, play the demo case with Wi-Fi off, and `npm run demo:check` exits 0.

## Milestones

- **13:45 Step 0 pushed.** `npm run dev` compiles. `npm test` passes. The page shows the eagle and the name.
- **14:20 Skeleton.** Mock board is on screen in the gray CI. SSE replay moves cards in. OFAC import has run. Demoable: refresh, watch the mock build, click one string.
- **14:55 M1.** Demo address, Ethereum only, real transfers on the board via SSE. Demoable: one live trace, every string a real tx hash.
- **15:30 M2.** Ethereum plus whichever of Arbitrum and Base the spike cleared. Entity badges. At least one article or post with a dashed string, or a visible agent event that search found nothing. Demoable: labels and all three string styles.
- **16:00 M3 freeze.** Analyst note, one fact-checker downgrade or remove, Markdown export. No new features after this. Demoable end to end on the cached case.
- **16:30** record from the cache. **16:45** README, this plan, AGENTS.md, and BUILD_LOG pushed, with no secrets. **17:30** submit. Form name: Aquila.

## First-hour spikes

These do not block Step 0. Each one has a fallback. Write the result in `docs/BUILD_LOG.md` in one line.

- **Blockscout.** `GET https://api.blockscout.com/1/api/v2/addresses/<demo>/transactions`, `/token-transfers`, and `/internal-transactions` with `Authorization: Bearer $BLOCKSCOUT_API_KEY`. Repeat for `42161` and `8453`. Fallback: cache whatever returns 200, skip internal txs, drop a chain that is not 200. Docs have called Base paid-only; believe the key, not the blog.
- **Etherscan V2.** `GET https://api.etherscan.io/v2/api?chainid=1&module=contract&action=getsourcecode&address=<known verified contract>&apikey=$ETHERSCAN_API_KEY`. Success is a `ContractName` and source. Fallback: labels only, and every contract card says unverified. Do not use Etherscan for transfers.
- **Grok.** One `generateText` with `xai.responses("grok-4.7")`, tools `web_search` and `x_search`, asking for one public URL about the demo address. Success is a source URL. Fallback: `POST https://api.x.ai/v1/responses` with `tools: [{ "type": "web_search" }, { "type": "x_search" }]`. If that 404s, try `https://api.grok.com/v1/responses`. If X search fails, continue with web search only.

## Cut list

At **15:00**, drop in order: dig-deeper, follow-up chat, bridge hunter, internal transactions, pin/hide, Base if it is still flaky, the second OSINT pass, X search, fact-checker web re-fetch. Keep the local "no evidence → rejected" pass.

At **15:30**, drop in order: the live fact-checker model, Arbitrum if it is not already cached, the print view, filter chips, the right-click menu, forced lane y (use dagre's y). If the live orchestrator is not demoable, record from `data/demo/case.json` only. Minimum to record: the Aquila board, three string styles, sourced transfers, a notes card (hand-written JSON is allowed), Markdown export.

Do not cut the evidence rule, the privacy rule, or the gray CI to save time.

## Demo cache

`scripts/prefetch-demo.ts` reads `data/demo/seed.json`, runs the orchestrator once, and writes `data/demo/case.json` plus `data/demo/events.jsonl`. API bodies stay in the gitignored SQLite file. The Play demo control calls `GET /api/cases/demo/events`, which replays the jsonl and does not call Blockscout, Etherscan, or xAI. Record the video from Play demo. A live `POST /api/cases` is a second take, only after a recording exists.

## Stretch

After M3, and only if the video is already recorded: bridge-hunter polish (show the match window in the side panel), `POST /api/cases/:id/ask`, then the Avalanche Fuji notary in DESIGN.md §16. Skip all three otherwise.

## Grok Build

- After Step 0 is on `origin/main`, three worktrees: `board`, `tracer`, `agents`. One subagent in each, limited to that stream's files. D stays on `main` for labels, the prefetch, and the docs. Two agents do not share a worktree.
- Skill, after the first good cache: `.cursor/skills/run-demo-case/SKILL.md`. It runs `npm run demo:check` and quotes the first missing receipt. It does not start an investigation.
- Before every push: `grok -p "Review the uncommitted diff for bugs and leaked keys" --output-format plain`. Fix a leaked key before the commit. Do not push with a failing `npm test`.
- `docs/BUILD_LOG.md`: model per LLM agent and why; one moment Grok Build saved time; one moment it got in the way; share of code written by an agent, scored 1–5; actual milestone times against this plan; the three spike results.

## Submission lines

Use these on the form unless a later edit of this file replaces them.

- Name: Aquila
- One-liner: Paste a wallet. Agents trace the funds across chains and pin every finding, with its source, on a board.
- Judges' note, limits sentence: EVM only. Bridge links are guesses. Labels can be stale. No data about private individuals. Investigative aid, not legal evidence. The demo case is prefetched.
