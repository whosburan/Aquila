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

One agent per worktree. Edit only that lane's files. After Step 0, these are frozen: `src/contracts/**`, `src/db/index.ts`, `package.json`, `next.config.ts`. Ask before changing them.

| Lane | Who | Branch | Owns |
|---|---|---|---|
| Board | Grok | `board` | `src/app/page.tsx`, `layout.tsx`, `globals.css`, `src/board/**`, `src/app/api/cases/[id]/export/**` |
| Tracer | Grok | `tracer` | `src/adapters/**`, `src/tracer/**`, `src/db/cache.ts` |
| Agents | Grok | `agents` | `src/agents/**`, `src/db/cases.ts`, `src/app/api/cases/**` except export |
| Labels and demo | Claude Code | `labels-demo`, worktree `../aquila-labels` | `src/labels/**`, `src/db/labels.ts`, `scripts/**`, `data/**`, `README.md`, `docs/BUILD_LOG.md`, `docs/VIDEO.md` |

Do not touch `../aquila-labels` or any file in that lane.

Worktrees for the Grok lanes are created from `main` after Step 0. Each has its own `npm install` and its own `.env`. Commit on the lane branch. Do not merge or push to `main` unless the user asks.

Shared calls, do not rename them:

- `lookupLabel({ chain, address })` in `src/labels/lookup.ts` is synchronous and returns `{ name, category, source }` or `null`. `null` is normal.
- `runCase(seed, caseId)` resolves when the case has finished, or throws.
- `src/db/cases.ts` exports `createCase(seed)`, `getCase(id)`, and `listEvents(caseId): SsePayload[]` in emit order.
- `data/demo/events.jsonl` is one `SsePayload` per line: `{"event":"node.added","data":{"node":{...}}}`. `GET /api/cases/demo/events` replays it with short delays and no network. `GET /api/cases/demo` returns `data/demo/case.json`.
- Every Blockscout and Etherscan response goes through `src/db/cache.ts`. A second run of the same URLs makes no new calls.

Tracing three chains at depth 2 can need about 243 calls, and the cap is 200. Expand the largest flows first, share the budget across chains, and stop at any `LIMITS` cap.

The eagle SVG uses `currentColor`. An `<img>` renders it black. Inline it, or use a CSS mask, so the mark is `#5c6570`.

Frozen contracts in `src/contracts/`: `Case`, `CaseNode`, `CaseEdge`, `Evidence`, `CaseNotes`, `AgentEvent`, SSE names, tool signatures, zod schemas, and `mock-case.json`.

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

A follow-up instruction starts another round on the same case, with a fresh 200 calls, about 80 seconds, and at most 4 more findings. The 60 nodes and 150 edges count for the whole case. A round never reports a finding without a receipt.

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

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
