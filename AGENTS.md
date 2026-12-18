# AGENTS.md

Rules for every person and every agent working in this repo.

The product is **Aquila**. [docs/DESIGN.md](docs/DESIGN.md) is the functional spec. [docs/PLAN.md](docs/PLAN.md) wins when they disagree, including the name, the eagle mark, and the gray metallic CI.

## Stack

Next.js App Router, TypeScript, Tailwind, `@xyflow/react`, `@dagrejs/dagre`, `better-sqlite3`, `zod`, `ai`, `@ai-sdk/xai`.

EVM reads only: Ethereum, Arbitrum, Base. No mainnet transactions, no wallet keys, no funds moved.

OSINT, Analyst, and Fact-checker call `grok-4.7` through `xai.responses` with `xai.tools.webSearch()` and `xai.tools.xSearch()`. Tracer, bridge hunter, and labeler are plain TypeScript.

## Commands

```bash
npm run dev          # local app
npm run build
npm run lint
npm test             # every src/**/*.test.ts
npx tsx src/tracer/cli.ts <address> <chain>
npm run labels:import
npm run demo:prefetch
npm run demo:check
```

Required environment, in `.env` only:

```
XAI_API_KEY=
BLOCKSCOUT_API_KEY=
ETHERSCAN_API_KEY=
```

`npm run dev` must work with those three. Do not add a required service, a second process, or a hosted database.

Before every push, run:

```bash
grok -p "Review the uncommitted diff for bugs and leaked keys" --output-format plain
npm test
```

## Brand

- Mark: [docs/brand/aquila-mark.svg](docs/brand/aquila-mark.svg), also served as `/aquila-mark.svg`. Line eagle, `currentColor`, no fill. Do not replace it with another icon.
- UI: background `#f2f3f5`, cards `#fbfbfc`, ink `#1a1d21`, secondary `#5c6570`, hairline `#d8dbe1`, metal `#8e97a3`.
- Strings: solid `#2f343b` transfer, dashed `#6d7580` claim, dotted `#a0a7b1` inference.
- Chain lanes are labeled `ETH`, `ARB`, `BASE` on gray rules. No cork, red yarn, pushpins, or chain-brand colors.
- Header is the eagle plus the word Aquila.

## Layout

```
src/contracts/     frozen after Step 0 (types, zod, SSE names, mock case)
src/db/index.ts    frozen after Step 0
src/app/page.tsx layout.tsx globals.css   A
src/board/         A
src/app/api/cases/[id]/export/   A
src/adapters/      B
src/tracer/        B
src/db/cache.ts    B
src/agents/        C
src/db/cases.ts    C
src/app/api/cases/ C, except the export route
src/db/labels.ts   D
src/labels/        D
scripts/           D
data/              D
README.md docs/BUILD_LOG.md docs/VIDEO.md   D
docs/brand/        frozen mark
```

`package.json` and `next.config.ts` stay as Step 0 left them. `next.config.ts` keeps `serverExternalPackages: ["better-sqlite3"]`.

Edit your own files. Ask before touching someone else's. Do not reformat a file you do not own.

## Evidence

No finding without a receipt.

- An edge requires `evidence` of length at least 1. `transfer` evidence is a tx hash. `claim` evidence is an https URL. `inference` evidence is a tx hash or a URL, plus `confidence` from 0 to 1.
- `article`, `post`, and `note` nodes require `meta.evidence` with at least one https URL.
- An entity's `label.source` is an https URL.
- A wallet or contract needs an address and at least one edge. No tx hash, no transfer edge.
- Edge kind is exactly `transfer`, `claim`, or `inference`. The board draws those as solid, dashed, and dotted.
- The fact-checker drops or rejects anything that fails this. Rejection is `status: "rejected"` on `edge.updated`. The board does not draw rejected edges.
- Do not invent a tx hash, a URL, a quote, or a label.

## Privacy

Entities only: exchanges, protocols, bridges, mixers, sanctioned entities, publicly reported actors.

Do not collect or store a home address, family detail, phone number, employer, or any other private fact about a person.

If a source names a private individual, the card title is `named in source` and the link is the source. Do not copy the name into the case, the log, or the export.

The export footer is: `Investigative aid, not legal evidence. Verify every source before publishing or acting.`

## Caps

Per case, stop at the first limit hit:

- 60 nodes
- 150 edges
- 200 external API calls
- about 90 seconds

OSINT: at most 8 findings, at most 4 of them from X.

## Secrets

This repo is public.

- Secrets live in `.env` only. `.env` is gitignored.
- Never commit a key, a token, a SQLite cache, or `data/*.db`.
- `data/demo/case.json` and `data/demo/events.jsonl` may be committed. They are public chain data and public URLs.
- If a key shows up in a diff, stop and remove it before the commit.

## Model output

Parse every LLM response with the zod schema in `src/contracts/schemas.ts`. On failure, retry once with a shorter "JSON only" prompt. If it still fails, drop that output and log `agent.event`. Do not stitch a partial object by hand.

Do not send deprecated `searchParameters`.

## Git

Do not commit or push unless the user asks.

Step 0 was the one requested scaffold commit. Later commits wait for an explicit ask. Do not force-push. Do not skip hooks. Do not update git config.
