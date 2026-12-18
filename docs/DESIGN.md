# Redstring — Design Doc

> **Paste any wallet. A team of AI agents investigates it across chains and builds a detective board where every string has a source.**

| | |
|---|---|
| **Status** | Draft for the build, Grok Build Hackathon Vienna, Fri 18 Dec 2026 |
| **Build window** | 12:00–18:00 · press Submit by **17:30** (deadline 18:00) |
| **Working title** | Redstring (rename at will) |
| **Track** | Business workflows (alternative: "Web3 & beyond") |
| **Prize targets** | Main prize · optional add-on for "Onchain agents" (see §16) |
| **Legend** | **[decide]** = decide at kickoff · **[verify]** = check before relying on it |

---

## 1. Summary

Redstring is an investigation workspace for crypto wallets. You paste an address. A small team of agents traces where the money came from and went to across several chains, labels known entities (exchanges, bridges, mixers, sanctioned addresses, known exploiters), searches the open web and X for public reporting about the address, and pins everything onto an interactive **detective board**: cards for wallets, contracts, entities, transactions, articles and posts, connected by red strings.

The board's core rule: **every card and every string has a receipt** — a transaction hash or a source link — and every link is marked as a **fact** (onchain), a **sourced claim** (someone public said it) or a **guess** (the agent inferred it, with a confidence level).

Output: a board you can explore, plus an exportable case report with all sources.

## 2. Problem and users

Following money onchain is public but slow and unreadable: raw hex, hundreds of transfers, several chains, bridges in between, and the context (who reported what, which entity is behind an address) is scattered across explorers, label lists, news and X threads.

The big players already sell AI agents for this (Chainalysis, TRM Labs, Elliptic, Crystal), but they are enterprise tools for agencies and large compliance teams: closed, expensive, and not built for showing their work to a reader.

**Users**
| User | Need |
|---|---|
| Investigative journalists | Understand a hack or scam fast, with sources they can cite |
| Compliance / finance checkers at small firms | First look at a counterparty wallet before a deal |
| Scam victims and small investigators | See where stolen funds went, with something to hand to police or an exchange |
| Researchers / exploit write-up authors | Reconstruct an incident for a post-mortem |

**Our angle vs. the incumbents:** open and affordable, board-first (visual, explainable), and evidence-first (sources and certainty on every link).

## 3. Goals and non-goals

**Must (MVP, by ~15:45)**
1. Input: address + chains + depth. Output: live-updating board.
2. Multi-chain tracing on 2–3 EVM chains, depth ≤ 2, top flows only.
3. Entity labels from prepared label sets.
4. OSINT: web + X search for the address and its entities, with source links.
5. Typed strings: fact / sourced claim / guess, with confidence.
6. Analyst summary on the board ("case notes").
7. Export: case report (Markdown/PDF) with every source.

**Should (if green by 16:00)**
8. Bridge hops: continue on the destination chain (always marked as a guess).
9. Follow-up questions in a side chat ("why is this wallet suspicious?").
10. Case fingerprint (hash) anchored onchain for tamper-evidence (§16).

**Won't (today)**
Bitcoin/UTXO clustering, Solana, mixer de-anonymisation, real-time monitoring, user accounts, mainnet transactions, any personal data about private individuals.

## 4. Principles

1. **Evidence first.** No card or string without a tx hash or a URL. The fact-checker removes or downgrades anything without one.
2. **Three kinds of truth, always visible.** Solid string = onchain fact. Dashed = sourced claim. Dotted = agent guess (with confidence %).
3. **Entities, not private people.** We show exchanges, protocols, bridges, sanctioned entities and publicly reported actors. We never collect home addresses, family, phone numbers or other private details. If a source names a private individual, the card shows "named in source" with the link, nothing more.
4. **Human in the loop.** The agent proposes, the investigator confirms. Export only after a human click.
5. **Reproducible.** Every agent step is logged (what it queried, what it got), so a case can be re-checked.
6. **Bounded.** Hard caps on hops, nodes, API calls and time, so a run finishes in ~60–90 s.

## 5. User flow

1. **Start a case:** paste address → pick chains (default: Ethereum, Arbitrum, Base) → depth (1–2) → "Investigate".
2. **Watch it build:** cards and strings appear live; a ticker shows which agent is doing what ("Tracer: 14 outgoing transfers on Arbitrum", "OSINT: 3 X posts mention this address").
3. **Inspect:** click a card → side panel with details, tx hashes, sources, which agent added it, confidence.
4. **Steer:** pin/hide cards, mark a guess as confirmed or rejected, "dig deeper here" on a node.
5. **Read the case notes:** the analyst's summary sticky note (who/what/where/when, open questions).
6. **Export:** case report with timeline, graph snapshot, all sources, and the uncertainty labels.

## 6. Architecture

```mermaid
flowchart LR
    UI[Board UI<br/>Next.js + React Flow] -- start case / actions --> API[API + Orchestrator]
    API -- SSE events --> UI
    API --> TR[Tracer]
    API --> BH[Bridge hunter]
    API --> LB[Labeler]
    API --> OS[OSINT]
    API --> AN[Analyst]
    API --> FC[Fact-checker]
    TR --> BS[(Blockscout API<br/>multi-chain)]
    BH --> BS
    LB --> LBL[(Label DB<br/>SQLite)]
    LB --> ES[(Etherscan V2<br/>contract source/ABI)]
    OS --> GX[Grok API<br/>web_search + x_search]
    AN --> GX
    FC --> GX
    API --> DB[(Case store<br/>SQLite)]
    API -. optional .-> CH[Notary contract<br/>testnet]
```

- **One Next.js app** (UI + API routes) to keep deployment trivial.
- **Orchestrator** runs the agents with a shared case state, writes every change to the case store and streams it to the board via **Server-Sent Events**.
- **Data adapters** wrap external APIs with caching (SQLite) and rate limiting.
- **Agents** are Grok calls with tools (our own functions + xAI's built-in `web_search` / `x_search`).

## 7. Agents

The orchestrator runs them in phases; Tracer and OSINT run in parallel.

```
Phase 1  Tracer ─┬─ Labeler (labels every new node as it appears)
                 └─ Bridge hunter (when a bridge node appears)
Phase 2  OSINT (address + top entities + key tx hashes)
Phase 3  Analyst (case notes) → Fact-checker (downgrade/remove) → done
```

| Agent | Input | Tools | Output | Stops when |
|---|---|---|---|---|
| **Orchestrator** | Case request | All agents | Case state, events | All phases done or budget used |
| **Tracer** | Address, chains, depth | `getTransactions`, `getTokenTransfers`, `getInternalTxs` | Wallet/contract nodes, transfer edges (fact) | Depth reached, node cap, or terminal entity |
| **Bridge hunter** | Transfer into a known bridge | `getTransactions` on destination chain | Destination node + inferred edge (guess, confidence) | One match found or window exhausted |
| **Labeler** | Any new node | `lookupLabel`, `getContractSource` | Entity label, category, source | — |
| **OSINT** | Address, entity names, top tx hashes | `web_search`, `x_search` | Article/post cards, claim edges with URL | Query budget used |
| **Analyst** | Full board | — (reads state) | Case notes: summary, timeline, patterns, open questions | Once |
| **Fact-checker** | Every claim/guess | `web_search` (re-check), URL check | Keep / downgrade / remove + reason | All claims checked |

### 7.1 Tracing rules (Tracer)
- **Direction:** both in and out, depth ≤ 2 (default 2).
- **Top flows only:** per node keep the top **8** counterparties by value (native + stablecoins + top tokens), drop dust (< $50 equivalent or < 0.1% of the node's volume) **[decide thresholds]**.
- **Time window:** default ±30 days around the first large movement **[decide]**.
- **Terminal entities:** stop expanding at labelled exchanges, bridges, mixers, large DeFi protocols — show them as entity cards.
- **Caps:** max 60 nodes, 150 edges, 200 API calls per case.
- **Values:** show token amount + rough USD at transfer time if available, else token amount only.

### 7.2 Bridge hunting (guess, never fact)
- Trigger: transfer into a labelled bridge contract.
- Search the destination chain for an incoming transfer to the **same address** or a **fresh address** with amount ≈ sent − typical fee (±2 %) within 60 min.
- Edge type `inference`, confidence from match quality (same address + close amount = high).

### 7.3 OSINT queries
- The full address, the short form (`0x1234…abcd`), top 3 tx hashes, names of labelled entities in the case.
- `x_search` for threads by investigators; `web_search` for news and incident write-ups.
- Every result must produce `{claim, url, quote ≤ 25 words, date, about_node}`; no URL → dropped.
- Domain hints: prefer news outlets, official statements (exchanges, law enforcement), known security researchers; ignore spam/scam domains **[decide list]**.

### 7.4 Patterns the Analyst looks for
- Funds split into many small transfers ("peel chain"), fast hops through fresh wallets, swaps into stablecoins, mixer deposits, bridge hops, deposits to exchanges (possible cash-out point), timing relative to the incident.
- Output: short summary (≤ 120 words), timeline (≤ 8 entries), patterns with evidence links, **open questions**.

### 7.5 Prompt sketches

**Orchestrator / system rules (shared by all agents)**
```text
You are part of Redstring, a crypto investigation tool. Rules:
- Only state what you can back with a tx hash or a URL. Attach it.
- Mark every link as "fact" (onchain), "claim" (public source) or "inference" (your guess, with confidence 0–1).
- Entities only: exchanges, protocols, bridges, mixers, sanctioned or publicly reported actors.
  Never collect or output private personal details (home address, family, phone, employer of private persons).
- If a source names a private individual, record only "named in source" + URL.
- Be brief. Output only the JSON schema you are given.
```

**OSINT agent**
```text
Find public reporting about these addresses/entities: {targets}.
Use web_search and x_search. For each relevant finding return:
{ "about": "<node id>", "claim": "<one sentence>", "url": "<source>", "quote": "<≤25 words>",
  "date": "<YYYY-MM-DD or null>", "source_type": "news|official|researcher|forum|other" }
Skip anything without a URL. Max {n} findings. Prefer official statements, news and known researchers.
```

**Analyst**
```text
Read the case graph (nodes, edges, findings). Write case notes as JSON:
{ "summary": "≤120 words", "timeline": [{"time","event","evidence"}],
  "patterns": [{"name","nodes","evidence"}], "open_questions": ["..."] }
Use only evidence present in the graph. Say clearly where the trail ends or is uncertain.
```

**Fact-checker**
```text
For each claim/inference: is it supported by its URL or tx hash? Return
{ "id", "verdict": "keep|downgrade|remove", "reason": "<short>" }.
Downgrade claims supported only by anonymous posts. Remove anything without evidence.
```

## 8. Data model

```ts
type Chain = 'ethereum' | 'arbitrum' | 'base' | string // chain_id in data layer

type NodeKind = 'wallet' | 'contract' | 'entity' | 'tx' | 'article' | 'post' | 'note'
interface CaseNode {
  id: string; kind: NodeKind; chain?: Chain; address?: string
  title: string                 // "Bybit hot wallet", "0x47…9a2"
  label?: { name: string; category: 'exchange'|'bridge'|'mixer'|'defi'|'sanctioned'|'exploiter'|'other'; source: string }
  meta?: Record<string, unknown> // balances, first/last seen, tx count
  addedBy: AgentName; createdAt: string; pinned?: boolean; hidden?: boolean
}

type EdgeKind = 'transfer' | 'claim' | 'inference'
interface CaseEdge {
  id: string; from: string; to: string; kind: EdgeKind
  amount?: { value: string; token: string; usd?: number }
  time?: string
  evidence: Evidence[]          // ≥ 1, always
  confidence?: number           // inference only, 0–1
  status: 'proposed' | 'confirmed' | 'rejected' | 'downgraded'
  addedBy: AgentName
}

interface Evidence { type: 'tx' | 'url'; ref: string; quote?: string; date?: string; sourceType?: string }

interface CaseNotes { summary: string; timeline: {time: string; event: string; evidence: Evidence[]}[];
  patterns: {name: string; nodes: string[]; evidence: Evidence[]}[]; openQuestions: string[] }

interface AgentEvent { at: string; agent: AgentName; action: string; detail?: string } // the ticker + audit log

interface Case { id: string; seed: { address: string; chains: Chain[]; depth: number }
  nodes: CaseNode[]; edges: CaseEdge[]; notes?: CaseNotes; log: AgentEvent[]; fingerprint?: string }
```

Storage: SQLite (`cases`, `nodes`, `edges`, `evidence`, `events`, `api_cache`, `labels`).

## 9. Board spec

**Look:** corkboard background, cards as pinned paper notes, red strings. Chains as faint horizontal **lanes** with a chain colour stripe, so bridge jumps are visible.

| Card | Shows | Accent |
|---|---|---|
| Wallet | Short address, chain, tx count, first/last seen, label badge | Neutral |
| Contract | Name if verified, short address, "verified / unverified" | Neutral |
| Entity | Exchange / bridge / mixer / sanctioned / exploiter, logo-free text badge | Category colour |
| Transaction | Amount, token, time, hash | — |
| Article / Post | Title or first line, outlet / handle, date | Paper clipping |
| Sticky note | Analyst notes, timeline points, open questions | Yellow |

| String | Meaning |
|---|---|
| Solid red | Onchain transfer (fact) — label: amount + date |
| Dashed red | Sourced claim — label: source name |
| Dotted grey-red | Agent guess — label: confidence % |

**Interactions:** drag cards, zoom/pan, click → side panel (evidence list with links, added by, status buttons confirm/reject), right-click → "dig deeper", "hide", "pin". Filter chips: chains, string types, min value. Legend always visible.

**Live build:** new cards fade in and get a short "pin drop"; the ticker at the bottom shows agent events.

**Tech:** React Flow (`@xyflow/react`) for nodes/edges, ELK or dagre for initial layout (lanes = y-bands by chain, x = time/hops), Tailwind for styling.

## 10. Data sources and limits **[verify at start]**

| Source | Use | Free limits / notes |
|---|---|---|
| **Blockscout API** (`api.blockscout.com`) | Transactions, internal txs, token transfers on 100+ EVM chains, one key | Free key: 100K credits/day, 5 req/s; switch `chain_id`. Endpoints: `GET /{chain_id}/api/v2/addresses/{address}/transactions`, `/internal-transactions`, `/token-transfers` |
| **Etherscan API V2** (`api.etherscan.io/v2/api?chainid=…`) | Verified contract source + ABI (what can this contract do?) | Free: 3 calls/s, up to 100K/day, selected chains only; source/ABI endpoints free on all plans |
| **eth-labels** (github.com/dawsbot/eth-labels) | Exchange/protocol/etc. labels, many EVM chains | Open dataset; parts last updated 2024 — treat as hints |
| **Forta labelled datasets** (github.com/forta-network/labelled-datasets) | Addresses tagged exploit / heist / phish-hack | Open |
| **OFAC sanctioned addresses** (github.com/0xB10C/ofac-sanctioned-digital-currency-addresses) | Sanctions flag | Open, derived from OFAC SDN list |
| **Grok API tools** (`web_search`, `x_search`, Responses API) | OSINT, re-checks | Paid per use; Live Search on chat completions is deprecated — use the Responses API. X search has per-item pricing → cap calls |

**Label prep (Role D, first hour):** load the three label sets into SQLite (`address, chain, name, category, source`), add a handful of manual labels for the demo case from primary sources.

**Caching:** every API response cached by URL for the day; the demo case is pre-fetched so the live demo doesn't depend on Wi-Fi or rate limits.

## 11. API (internal)

| Method & path | Does |
|---|---|
| `POST /api/cases` `{address, chains, depth}` | Create case, start orchestrator, return `caseId` |
| `GET /api/cases/:id/events` | **SSE** stream: `node.added`, `edge.added`, `edge.updated`, `notes.ready`, `agent.event`, `case.done` |
| `GET /api/cases/:id` | Full case state |
| `POST /api/cases/:id/actions` | `confirm`, `reject`, `hide`, `pin`, `dig` on a node/edge |
| `POST /api/cases/:id/ask` | Follow-up question to the analyst (stretch) |
| `GET /api/cases/:id/export?format=md` | Case report |
| `POST /api/cases/:id/fingerprint` | Hash the case snapshot, anchor onchain (stretch) |

## 12. Tech stack (proposal) **[decide]**

- **App:** Next.js (App Router, TypeScript), Tailwind, `@xyflow/react`, ELK/dagre.
- **Backend:** Next.js route handlers, SSE, `better-sqlite3`, `zod` for all agent outputs.
- **AI:** xAI API via Vercel AI SDK (`@ai-sdk/xai`) or xAI SDK — Grok model with `web_search` + `x_search` tools; our own tools as functions. Model per agent **[decide]**: fast model for Tracer/Labeler glue, strongest model for Analyst + Fact-checker.
- **Chain (stretch):** `viem` + a 20-line notary contract.
- **Config (`.env`, never committed):** `XAI_API_KEY`, `BLOCKSCOUT_API_KEY`, `ETHERSCAN_API_KEY`, `NOTARY_PRIVATE_KEY` (testnet only).

## 13. Safety, privacy, ethics

- Entity-level attribution only; no doxxing; private individuals → "named in source" + link.
- Every claim sourced; uncertainty always visible; nothing presented as proof of guilt.
- No mainnet transactions, no wallet keys for users, no funds touched.
- Report footer: "Investigative aid, not legal evidence. Verify every source before publishing or acting."
- Data minimisation: we store public onchain data and public URLs only.
- **Demo:** use a publicly documented incident with publicly attributed addresses only.

## 14. Demo plan

**Case [decide]:** a well-documented public incident, e.g. a **slice of the 2025 Bybit hack** (publicly attributed by the FBI, which also published addresses) — take **one** published address, depth 2, 2–3 chains. **[verify addresses against the primary source]** Alternative: a smaller documented exploit with a public post-mortem.

**2-minute video**
| Time | Shows |
|---|---|
| 0:00–0:12 | Problem: "A hack happens. Journalists have hex and X threads. Where did the money go?" |
| 0:12–0:20 | Paste address, pick chains, Investigate |
| 0:20–1:15 | Board builds live: transfers fan out, exchange and bridge cards appear, a bridge jump to another chain (dotted), news/X cards pinned with dashed strings |
| 1:15–1:35 | Click a string → evidence panel (tx hash, source link, confidence). Fact-checker downgrade shown once |
| 1:35–1:50 | Case notes sticky + export report |
| 1:50–2:00 | "Every string has a receipt. Built with Grok + Grok Build." + limits line |

**Backup:** pre-cached run; video recorded by **16:30**. For a live final: run on the cached case, then one fresh address.

## 15. Team plan and timeline

| Role | Owns |
|---|---|
| **A · Board** | UI, React Flow, card/string styles, side panel, SSE client, export view |
| **B · Data + Tracer** | Blockscout/Etherscan adapters, cache, tracing rules, bridge hunter |
| **C · Agents** | Orchestrator, OSINT, Analyst, Fact-checker, prompts, zod schemas |
| **D · Labels + demo + submission** | Label DB, demo case prep, README, video, form texts, BUILD_LOG; (stretch) notary |

| By | Milestone | Done when |
|---|---|---|
| 13:20 | Kickoff | Chains, demo case, stack decided; `/plan` approved → `docs/PLAN.md` |
| 14:00 | Skeleton | App runs; board renders a **mock** case from JSON; SSE wired; labels loaded |
| 14:45 | M1 | Tracer builds the real graph for the demo address on 1 chain, live on the board |
| 15:30 | M2 | Multi-chain + labels + OSINT cards with sources; three string types visible |
| 16:00 | M3 · freeze | Analyst notes + Fact-checker + export work end to end |
| 16:30 | Video | 2-min video recorded (cached run) |
| 16:45 | Repo | README, AGENTS.md, PLAN.md, BUILD_LOG.md pushed; repo public; no keys |
| 17:00 | Form | Repo selected in the submission form, fields + AI questions answered |
| 17:30 | **Submitted** | Submit pressed (draft doesn't count) |

Stretch work (bridge hunter polish, follow-up chat, fingerprint) only after M3.

## 16. Optional add-on: "Onchain agents" prize (EUR 500)

Challenge text: agents that transact, coordinate and create value on Avalanche; working prototype on mainnet or testnet; also submit on the Team1 Ecosystem Hub (hub.team1.network).

Cheapest path (~45 min, only after M3):
1. **Notary contract on Avalanche Fuji** (chain 43113): `anchor(bytes32 caseHash, string uri)` emits `CaseAnchored`. The app hashes each exported case and anchors it → tamper-evident "this evidence existed at block X".
2. **Avalanche C-Chain (43114) as a traceable chain** — via Blockscout if supported, otherwise AvaCloud Data API **[verify]**.
3. **Team1 Hub submission:** stage "Testnet / beta", deployed address tagged "Fuji testnet", repo, demo link, video, "How it's made".

Honest note: the tool mostly reads; anchoring is a light "transact". Pitch it as chain of custody for investigators.

## 17. Grok Build plan (15 % of the score)

- `AGENTS.md` in repo root: stack, commands, folder layout, the rules from §4 and §13, "don't commit/push unless asked".
- **Plan mode** at kickoff → `docs/PLAN.md`.
- **Parallel subagents** in worktrees: board (A), data/tracer (B), agents (C).
- **Skill:** after the first good run, `/skillify` → `run-demo-case` (re-runs the cached demo and checks the board).
- **Headless** review before pushes: `grok -p "Review the uncommitted diff for bugs and leaked keys" --output-format plain`.
- `docs/BUILD_LOG.md`: models used per agent and why, one moment Grok Build saved us / got in the way, share of code written by an agent (1–5).

## 18. Submission texts (drafts)

**Name:** Redstring

**One-liner (≤ 140):**
> Paste a wallet: AI agents trace the money across chains and pin every finding, with its source, to a detective board.

**What does it do, and how does it work? (≤ 1,000)**
> Redstring helps journalists, compliance teams and scam victims follow crypto money. You paste an address; a team of Grok agents investigates it on its own. A Tracer follows transfers across Ethereum, Arbitrum and Base (two hops, largest flows, stopping at exchanges, bridges and mixers). A Labeler tags known entities and sanctioned addresses. An OSINT agent uses Grok's web and X search to find public reporting. An Analyst writes the case notes, and a Fact-checker downgrades anything without evidence.
>
> Everything lands live on an interactive detective board. Every card and string has a receipt (tx hash or URL) and shows whether it is an onchain fact, a sourced claim or the agent's guess with a confidence level. Cases export as a sourced report.
>
> Stack: Next.js, React Flow, SQLite, Blockscout and Etherscan APIs, open label sets, Grok API. Built with Grok Build.

**Notes for judges (≤ 1,000)**
> Real: live tracing via Blockscout, labels from open datasets, OSINT via Grok web/X search, board, export. Cached: the demo case is pre-fetched so the video doesn't depend on rate limits. Limits: EVM chains only today; bridge links are guesses and labelled as such; labels can be outdated; no data about private individuals by design. Investigative aid, not legal evidence.

## 19. Judging criteria mapping

| Criterion | Weight | How Redstring scores |
|---|---|---|
| Agent capability | 30 % | Six agents, autonomous multi-step investigation, own stopping rules, fact-checking its own output |
| Usefulness & impact | 25 % | Clear users (journalists, compliance, victims), hours → minutes, sourced output |
| Use of Grok Build | 15 % | §17 |
| Creativity | 15 % | Detective-board interface, fact/claim/guess strings, receipts on everything |
| Demo & pitch | 15 % | Board building live is the demo; honest limits in the video and notes |

## 20. Risks and mitigations

| Risk | Mitigation |
|---|---|
| API rate limits / outages | Cache everything; pre-fetch demo case; Blockscout primary, Etherscan for source only |
| Graph explodes (big hacks) | Caps (§7.1); start from one address, depth 2, top 8 flows |
| Poor label coverage | Prepared label DB + manual demo labels from primary sources |
| LLM invents claims | URL required; Fact-checker re-checks; zod-validated outputs |
| Bridge matching wrong | Always shown as a guess with confidence; never auto-confirmed |
| Privacy misuse | Entity-only rule, "named in source" only, no personal fields in the data model |
| X search costs | Cap queries per case; cache results |
| Live demo fails | Recorded video + cached case |
| Scope creep | Freeze at 16:00; stretch only after M3 |

## 21. Open questions **[decide at kickoff]**

1. Chains: Ethereum + Arbitrum + Base?
2. Demo case: Bybit slice or a smaller documented exploit?
3. Thresholds: dust filter, top-N, time window.
4. Model per agent and reasoning effort.
5. Do we do the Avalanche add-on (§16)?
6. Final name.

## 22. Sources

- Blockscout PRO API, free plan and endpoints: https://docs.blockscout.com/rate-limits · https://www.blog.blockscout.com/blockscout-pro-api-postman/ · https://docs.blockscout.com/best-practices
- Etherscan API pricing and free-tier coverage: https://etherscan.io/apis · https://docs.etherscan.io/changelog
- xAI tools (web_search, x_search, Responses API): https://docs.x.ai/developers/tools/overview · https://docs.x.ai/docs/tools/x-search
- Label sets: https://github.com/dawsbot/eth-labels · https://github.com/forta-network/labelled-datasets · https://github.com/0xB10C/ofac-sanctioned-digital-currency-addresses
- Incumbents' AI agents: https://www.theblock.co/post/395811/chainalysis-introduces-blockchain-intelligence-agents · https://www.trmlabs.com/resources/blog/trm-labs-launches-co-case-agent-an-ai-assistant-for-every-crypto-investigation
- Hackathon judging criteria and form: https://github.com/Julian-AT/cursor-hackathon (`src/lib/judging/criteria.ts`, `src/lib/submission/*`)
- Team1 Ecosystem Hub submission fields: https://github.com/avalancheteam1/ecosystem-hub (`src/lib/project-requirements.ts`)
