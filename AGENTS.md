# AGENTS.md

Aquila is an investigation board. You paste a wallet address. A team of agents traces funds on Ethereum, Arbitrum, and Base, labels known entities, searches the public web and X, and pins every finding to a board. Every card and every string has a receipt: a transaction hash or an https URL. Each string is a `transfer` (onchain fact), a `claim` (a public source said it), or an `inference` (a guess with a confidence).

This file is the ruleset for humans and for Grok Build agents in this repo. The functional spec is [docs/DESIGN.md](docs/DESIGN.md). The build plan is [docs/PLAN.md](docs/PLAN.md). If they disagree, `docs/PLAN.md` wins, then this file.

## Planned in plan mode

Kickoff used **Grok Build plan mode**, before any application code.

Plan mode read `docs/DESIGN.md`, closed the open questions, and wrote [docs/PLAN.md](docs/PLAN.md). That plan is the source of truth for:

- the product name Aquila, the eagle mark, and the gray metallic interface
- chains, depth, dust, and the top-8 flow cap
- the TypeScript types, SSE event names, tool signatures, and the fictional 15-node mock case
- Step 0, milestones through the 16:00 freeze, the cut list, and the cached demo

Do not reopen that architecture in a side chat. Change a decision by editing the one line in `docs/PLAN.md`, then tell the other agents. Implement what the plan already decided.

## Stack

One Next.js app. App Router, TypeScript, Tailwind. No separate backend process.

| Piece | Library |
|---|---|
| Board | `@xyflow/react`, `@dagrejs/dagre` for x, then chain lanes for y |
| API and store | Next.js route handlers, SSE, `better-sqlite3` |
| Agent output | `zod` |
| Models | `ai` and `@ai-sdk/xai` |

EVM reads only. No mainnet transactions, no user wallet keys, no funds moved.

`grok-4.7` via `xai.responses` is for OSINT, the Analyst, and the Fact-checker, using `xai.tools.webSearch()` and `xai.tools.xSearch()`. The tracer, the bridge hunter, and the labeler are deterministic TypeScript. Never send deprecated `searchParameters`.

`next.config.ts` must keep `serverExternalPackages: ["better-sqlite3"]`.

## Commands

```bash
npm run dev
npm run build
npm run lint
npm test
npx tsx src/tracer/cli.ts <address> <chain>
npm run labels:import
npm run demo:prefetch
npm run demo:check
```

The app must run with `npm run dev` and these three variables in `.env`:

```
XAI_API_KEY=
BLOCKSCOUT_API_KEY=
ETHERSCAN_API_KEY=
```

Do not add a required daemon, a second port, or a hosted database.

Before every push:

```bash
grok -p "Review the uncommitted diff for bugs and leaked keys" --output-format plain
npm test
```

## Brand

The name on screen is **Aquila**. Do not put the old working title "Redstring" in the UI, the README, or the submission form.

- Mark: [docs/brand/aquila-mark.svg](docs/brand/aquila-mark.svg), copied to `public/aquila-mark.svg`. Line eagle, `currentColor`, no fill. Do not draw a different bird.
- Background `#f2f3f5`, cards `#fbfbfc`, ink `#1a1d21`, secondary `#5c6570`, hairline `#d8dbe1`, metal `#8e97a3`.
- Strings: solid `#2f343b` for `transfer`, dashed `#6d7580` for `claim`, dotted `#a0a7b1` for `inference`.
- Lanes are labeled `ETH`, `ARB`, and `BASE` on gray rules. No cork, red yarn, pushpins, or chain-brand colors.
- Header: the eagle, then the word Aquila.

## Parallel subagents

Frontend and backend are different directory trees. They meet only at `src/contracts/`, which Step 0 freezes. Two agents can run at the same time, in two git worktrees, without editing the same files.

Create the worktrees from `main` after Step 0 is pushed:

```bash
git worktree add ../aquila-frontend -b frontend
git worktree add ../aquila-backend -b backend
```

Run one subagent in each worktree. Do not open a second agent in a worktree that already has one. Do not let either agent edit `package.json`, `next.config.ts`, `src/contracts/**`, `src/db/index.ts`, `docs/PLAN.md`, `docs/DESIGN.md`, or `docs/brand/**`.

### Frontend agent

Worktree: `../aquila-frontend`. Scope: the board a person sees.

Owns:

- `src/app/page.tsx`
- `src/app/layout.tsx`
- `src/app/globals.css`
- `src/board/**`

Does:

- Render the mock case, then the live case, in React Flow.
- Draw cards, the three string styles, chain lanes, the side panel, filter chips, and the legend.
- Subscribe to `GET /api/cases/:id/events` and apply `node.added`, `edge.added`, `edge.updated`, `notes.ready`, `agent.event`, `case.done`, `case.error`.
- Call `POST /api/cases`, `GET /api/cases/:id`, `POST /api/cases/:id/actions`, and `GET /api/cases/:id/export?format=md`.
- Keep the gray metallic CI and the eagle header.

Does not add routes under `src/app/api/`. If the export body needs a new field, ask for it in the `Case` type. Do not invent the field in the client.

Done when `/api/cases/mock/events` plays the mock on the board, a click shows a tx hash or a URL, and the export view downloads Markdown.

### Backend agent

Worktree: `../aquila-backend`. Scope: data, tracing, agents, and every API route.

Owns:

- `src/app/api/**` (including export)
- `src/adapters/**`
- `src/tracer/**`
- `src/agents/**`
- `src/db/cache.ts`, `src/db/cases.ts`, `src/db/labels.ts`
- `src/labels/**`
- `scripts/**`
- `data/**`

Does:

- Blockscout reads, Etherscan contract source, SQLite cache, tracing rules, bridge hunter.
- Orchestrator, labeler, OSINT, analyst, fact-checker, prompts, SSE.
- Label import and the demo prefetch that writes `data/demo/case.json` and `data/demo/events.jsonl`.
- `GET /api/cases/mock/events` replays the mock with no network. `GET /api/cases/demo/events` replays the prefetched file with no network.

Does not edit `src/board/**` or the page files. Shape responses to the types in `src/contracts/`. Do not add an SSE event name that is not in the plan.

Done when `POST /api/cases` streams a real trace, notes, a fact-checker verdict, and `case.done`, and a second run of the same case is served from cache.

### What both sides already share

Frozen in `src/contracts/` after Step 0:

- `Case`, `CaseNode`, `CaseEdge`, `Evidence`, `CaseNotes`, `AgentEvent`
- SSE names and JSON payloads
- tool signatures for `getTransactions`, `getTokenTransfers`, `getInternalTxs`, `lookupLabel`, `getContractSource`
- zod schemas
- `mock-case.json` (15 fictional nodes, all three edge kinds)

The frontend can finish against the mock SSE stream while the backend is still on the first live chain. Neither side blocks the other on an unplanned type change.

Humans on the team map onto the same trees. Board UI is the frontend worktree. Tracer, agents, labels, and the demo cache are the backend worktree. Docs for the submission (`README.md`, `docs/BUILD_LOG.md`, `docs/VIDEO.md`) stay on `main` unless a task names them.

## Evidence

No finding without a receipt.

- Every edge has `evidence` of length at least 1.
- `transfer` cites a tx hash. `claim` cites an https URL. `inference` cites a tx hash or a URL and sets `confidence` between 0 and 1.
- `article`, `post`, and `note` nodes carry `meta.evidence` with at least one https URL.
- An entity's `label.source` is an https URL.
- A wallet or contract has an address and at least one edge. No hash, no transfer edge.
- The fact-checker rejects anything that fails this. Rejection is `status: "rejected"` on `edge.updated`. The board does not draw rejected edges. Downgraded edges stay visible.
- Do not invent a tx hash, a URL, a quote, or a label.

## Privacy

Entities only: exchanges, protocols, bridges, mixers, sanctioned entities, and publicly reported actors.

Do not collect or store a home address, family detail, phone number, employer, or any other private fact about a person.

If a source names a private individual, the card title is `named in source` and the only identity in the case is the URL. Do not copy the person's name into a node, an edge, the log, or the export.

Export footer, exact line: `Investigative aid, not legal evidence. Verify every source before publishing or acting.`

## Caps

Stop the case at the first limit:

- 60 nodes
- 150 edges
- 200 external API calls
- about 90 seconds

OSINT stores at most 8 findings, at most 4 of them from X.

## Secrets

The repo is public.

- Keys live only in `.env`. `.env` is gitignored.
- Never commit a key, a token, or `data/*.db`.
- `data/demo/case.json` and `data/demo/events.jsonl` may be committed. They are public chain data and public URLs.
- If a diff contains a key, remove it before any commit.

## Model output

Parse every model response with zod in `src/contracts/schemas.ts`. On failure, retry once asking for JSON only. If it still fails, drop the output and append an `agent.event`. Do not hand-build a partial object.

## Git

Do not commit or push unless the user asks.

Do not force-push. Do not skip hooks. Do not change git config. A subagent in a worktree follows the same rule: leave the branch dirty until someone asks for a commit.
