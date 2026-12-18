# Grok prompt: main investigation page (mock data, frontend only)

Split across 8 parallel Grok agents. Shared part first, then one task per agent.

```text
You are one of MANY Grok agents building the main investigation page of Aquila IN PARALLEL in this folder. Other agents are writing other files right now. Edit ONLY your files. Do NOT commit, push or change git state. No new npm packages (available: react 19, next 16 App Router, tailwind v4, @xyflow/react, @dagrejs/dagre). Frontend ONLY: no real APIs, no fetch, no blockchain calls. Everything runs on the static mock data in src/investigate/mockData.ts.

What Aquila is: a crypto investigation tool for investigators. You enter a wallet, a name or a company. The page shows (1) where the coins went, traced on-chain, as a mind-map with arrows, (2) public social media posts that mention the wallet or name, (3) public web/network hits about the name or company. Everything has a source link.

Read first: /Users/burhan/Private/Code/Aquila/docs/design/aquila-design-spec.md (visual source of truth: §2 do/don't, §3 tokens, §4 type, §6 components, §8 tool page, §9–§11). If a file matching /Users/burhan/Private/Code/Aquila/docs/design/inspo* or any image named *inspo* exists in this repo, open it and use it as visual inspiration for the mind-map feel; the spec's colors and rules still win.

Look: Vercel-like monochrome. White #FFFFFF, surface #FAFAFA, 1px lines #EAEAEA, ink #0A0A0A, text-2 #4D4D4D, muted #666666, deep-silver accent #5B6068, silver lines #8A8F96, red #B3261E ONLY for suspicious/high risk (bg #FCEEEC). Geist + Geist Mono (var(--font-geist-sans), var(--font-geist-mono)). Radius 6/8/12px, shadow at most 0 1px 2px rgba(0,0,0,.04). Board areas: #FAFAFA with dot grid radial-gradient(#E1E1E1 1px, transparent 1px) 20px. Addresses mono shortened 0x7a3f…f91c, amounts mono tabular-nums. NO gold, gradients, glow, blur, emoji, icon packs, purple/neon. Hover = color/border only, 150ms. Respect prefers-reduced-motion. Real <button>/<a>/<table>, aria labels, :focus-visible ring. All copy English. All data is visibly fictional demo data ("Demo data" pill). Privacy: a private person is never named; show "named in source" instead. Companies, exchanges, mixers and handles are fictional.

SHARED CONTRACT (exact; import even if the file is not written yet):
// src/investigate/types.ts (agent "inv-data")
export type Risk = "high" | "medium" | "low" | "subject" | "unknown";
export type Chain = "ethereum" | "arbitrum" | "base";
export interface Source { label: string; url: string; kind: "tx" | "news" | "registry" | "x" | "forum" | "github" | "domain" | "label-list"; date?: string }
export interface Wallet { id: string; address: string; chain: Chain; label: string; risk: Risk; balance: string; received: string; sent: string; hops: number; firstSeen: string; note: string; tags: string[]; sources: Source[] }
export interface Flow { id: string; from: string; to: string; amount: string; token: string; usd: number; time: string; hash: string; kind: "transfer" | "bridge" | "likely-same-owner"; suspicious: boolean; confidence?: number }
export interface Post { id: string; platform: "x" | "telegram" | "reddit" | "forum"; handle: string; date: string; text: string; url: string; mentions: string[]; stance: "flagging" | "promoting" | "neutral"; reach: number }
export interface NetworkHit { id: string; entity: string; entityKind: "company" | "person-named-in-source" | "domain" | "handle" | "wallet"; title: string; snippet: string; source: Source; relatesTo: string[]; confidence: number; group: "news" | "registry" | "code" | "domains" | "forums" | "sanctions" }
export interface Investigation { id: string; query: string; queryKind: "wallet" | "name" | "company"; subjectWalletId: string; subjectName: string; risk: Risk; summary: string; stats: { totalIn: string; totalOut: string; wallets: number; hops: number; posts: number; hits: number }; wallets: Wallet[]; flows: Flow[]; posts: Post[]; network: NetworkHit[] }
// src/investigate/mockData.ts: export const DEMO: Investigation; export function getInvestigation(query?: string): Investigation;
// src/investigate/ui.tsx (agent "inv-ui"): export function RiskTag({ risk }: { risk: Risk }); export function MonoAddr({ address, chars?: number }); export function SourceLink({ source }: { source: Source }); export function Panel({ title, count?, children, actions? }); export function EmptyState({ text }); export function shortAddr(a: string, chars = 4): string;
// src/investigate/selection.tsx (agent "inv-ui"): "use client"; export type Sel = { kind: "wallet" | "flow" | "post" | "hit" | "subject"; id: string } | null; export function SelectionProvider({ children }); export function useSelection(): { sel: Sel; setSel: (s: Sel) => void };
// Tab components (each default export, props { inv: Investigation }), all "use client":
//   src/investigate/overview/MindMap.tsx (agent "inv-mindmap")
//   src/investigate/money/MoneyTab.tsx (agent "inv-money")
//   src/investigate/money/WalletInspector.tsx + money/TxTimeline.tsx (agent "inv-money-side"): WalletInspector({ inv }), TxTimeline({ inv })
//   src/investigate/social/SocialTab.tsx (agent "inv-social")
//   src/investigate/network/NetworkTab.tsx (agent "inv-network")
// Page: src/app/app/investigate/page.tsx + src/investigate/InvestigatePage.tsx (agent "inv-page")

When done: `npx tsc --noEmit` and `npx eslint <your files>`; fix errors in YOUR files only (missing files from other agents are fine). Reply: files written, checks, what you skipped.

YOUR TASK:
```

## inv-data

```text
Agent "inv-data". Files: src/investigate/types.ts (exactly the contract), src/investigate/mockData.ts.
Write one rich, coherent fictional demo case "Case 0142", query "0x7a3f…" (full 42-char fictional address 0x7a3f…f91c pattern, make up valid-looking hex), subjectName "named in source".
- 14–18 wallets on ethereum/arbitrum/base: subject, a mixer (high), two fresh wallets, an exchange deposit "Northgate Exchange" (fictional, low), a bridge "Arcline Bridge" (fictional), an OTC desk, a DeFi pool, a sanctioned-list address (high), linked wallet "likely same owner", peel-chain hops, a cash-out on Base. Each with balances in ETH/USDT strings, hops 0–4, notes of 1–2 sentences, tags, sources (tx hashes as https://etherscan.io/tx/0x…, label lists as https://example.com/…).
- 22–28 flows forming a readable tree with fan-out and fan-in, 8+ suspicious, 2 bridge flows across chains, 2 likely-same-owner with confidence, realistic times across 14–18 Dec 2026, 66-char fictional hashes.
- 10–14 posts (x mostly, some telegram/reddit) with fictional handles like @chainwatch_demo, mixing flagging/promoting/neutral, each mentioning wallet ids, url https://example.com/x/…, reach numbers.
- 14–18 network hits across all groups (news about a fictional company "Kestrel Ventures Ltd", registry entry, GitHub repo, domain WHOIS, forum thread, sanctions list), confidence 0.3–0.95, relatesTo wallet ids, urls on example.com. Persons only as entityKind "person-named-in-source" with entity "named in source".
- stats consistent with the data. getInvestigation(query) returns DEMO with query replaced (if given).
```

## inv-ui

```text
Agent "inv-ui". Files: src/investigate/ui.tsx, src/investigate/selection.tsx.
Implement the shared primitives from the contract exactly, per spec §6: RiskTag (High red/Medium silver/Low neutral/Subject ink border/Unknown dashed border; text "High risk", "Medium", "Low", "Subject", "Unknown"), MonoAddr (mono, title=full address, copy-to-clipboard button with sr-only label and "Copied" state), SourceLink (accent link, small mono kind badge before label, opens in new tab rel noopener), Panel (1px line, radius 8px, title row 15px/600 + mono count + optional actions, content), EmptyState (13px muted), shortAddr. SelectionProvider with React context. Also export `function Kbd({children})` and `function Stat({label, value})` (mono label 11px uppercase muted, mono value 20px). Pure presentational, no data imports except types.
```

## inv-page

```text
Agent "inv-page". Files: src/app/app/investigate/page.tsx, src/investigate/InvestigatePage.tsx, src/investigate/InvestigateShell.tsx.
- page.tsx (server): reads searchParams.q, metadata title "Aquila – Investigation", renders <InvestigatePage query={q} />.
- InvestigateShell: self-contained app shell per spec §8.1–8.2 (do NOT import src/board/AppShell; another agent owns that): 220px sidebar (Aquila wordmark text + small inline eagle-head SVG from spec §5 with currentColor, items Investigations active, Wallets, Mentions, Exports, Settings bottom), 52px top bar: breadcrumb "Investigations / Case 0142", a big search input (sr-only label "Search wallet, name or company", placeholder "Wallet, name or company", ⌘K kbd) that on submit navigates to /app/investigate?q=…, "Demo data" pill, primary button "Export case file" (no-op). Collapse rules §9.
- InvestigatePage ("use client"): getInvestigation(query); SelectionProvider; header: H1 "Case 0142 · " + MonoAddr subject, RiskTag, query-kind pill ("Wallet"/"Name"/"Company"), one-line summary; Stat row of 6 (Total in, Total out, Wallets, Hops, Posts, Web hits). Tabs (role tablist, keyboard arrows): "Overview" (MindMap), "Money flow" (MoneyTab with WalletInspector beside it and TxTimeline below), "Social" (SocialTab), "Network" (NetworkTab). Tab state in URL hash (#overview, #money, #social, #network). Layout gap 24px, padding 24px. Use next/dynamic with ssr:false for the tab components.
```

## inv-mindmap

```text
Agent "inv-mindmap". Files: src/investigate/overview/**.
MindMap.tsx: the hero of the page. A true mind-map with @xyflow/react: the subject card in the center; three big branches radiating out with curved arrows: "Money" (right: top wallets by usd, grouped, each a small card), "Social" (top-left: top posts as handle cards), "Network" (bottom-left: hits grouped by group as cluster nodes with counts). Compute a radial layout yourself (angles per branch, rings per depth; no dagre). Edges: smooth bezier with arrowheads (markerEnd), silver; suspicious money edges red; dashed for likely-same-owner; edge labels mono amounts on money edges. Branch root nodes are pill nodes with mono uppercase label + count. Clicking any node sets selection (useSelection) and shows a floating detail card (absolute, bottom-right inside the map) with RiskTag, MonoAddr or handle, note, sources (SourceLink). Buttons "Open in Money flow"/"Open in Social"/"Open in Network" set location.hash. Height 620px, fitView, zoom controls minimal, dot-grid background, legend bottom-left (Suspicious, Transfer, Same owner likely, Mention, Web hit). Gentle 200ms fade-in of nodes on mount, staggered by depth (reduced-motion: none).
```

## inv-money

```text
Agent "inv-money". Files: src/investigate/money/MoneyTab.tsx, src/investigate/money/moneyLayout.ts, src/investigate/money/WalletNode.tsx, src/investigate/money/FlowEdge.tsx.
The crypto trace as a left-to-right flow map: @xyflow/react + @dagrejs/dagre (rankdir LR), y grouped into chain lanes ETH / ARB / BASE (mono lane labels, 1px rules). Hop columns labeled "Hop 0 … Hop 4" at the top. WalletNode per spec §6 Wallet-Karte (subject ink border, high risk red border + "MIXER · HIGH RISK", fresh wallet tag, exchange "Cash-out" tag), shows label, MonoAddr, balance. FlowEdge: arrowheads, width scaled by usd (1–4px), silver normal, red suspicious, dashed likely-same-owner with confidence %, bridge edges dotted with a small "bridge" label crossing lanes, mono amount label "12.0 ETH". Hover an edge: highlight its path back to the subject (dim others to 25% opacity). Toolbar above the map: chain filter chips (All, ETH, ARB, BASE), "Only suspicious" toggle, min-amount select, "Fit" button. Clicking a node/edge sets selection. Height 560px. Export also `default` MoneyTab({ inv }).
```

## inv-money-side

```text
Agent "inv-money-side". Files: src/investigate/money/WalletInspector.tsx, src/investigate/money/TxTimeline.tsx, src/investigate/money/FlowsTable.tsx.
- WalletInspector({ inv }): 340px panel per spec §8.5 driven by useSelection: for a wallet: mono label, address 17px, label + RiskTag, dl (Received, Sent, Balance, Hops from subject, First seen, Chain), tags, note, sources list, "Open on block explorer" link; for a flow: from → to, amount, usd, time, hash link, kind, confidence; default (nothing selected): the subject wallet. aria-live polite.
- TxTimeline({ inv }): horizontal time axis 14–18 Dec 2026, each flow a dot (red if suspicious) on its chain row, sized by usd, tooltip on hover/focus (button), click selects the flow; brush-free, pure SVG + buttons. Height ~160px, Panel title "Timeline".
- FlowsTable({ inv }): Panel "Transactions" with a real <table>: Time, From, To, Amount (right, tabular-nums), Chain, Flag (RiskTag-like "Suspicious"/"Bridge"/"None"), Tx (short hash link). Sortable by time and amount (buttons in th). Row click selects the flow; selected row bg #F4F5F6.
```

## inv-social

```text
Agent "inv-social". Files: src/investigate/social/**.
SocialTab({ inv }): left 60%: a feed of post cards (1px line, radius 8px): platform mono badge (X / TELEGRAM / REDDIT / FORUM), handle, date, text with wallet addresses highlighted as MonoAddr chips (clicking selects that wallet), stance tag ("Flagging" red-outline only if the post flags laundering, "Promoting", "Neutral"), reach in mono, SourceLink "View post". Filters on top: platform chips, stance chips, search box (filters text). Right 40%: a mention mind-map (@xyflow/react, radial): the subject and mentioned wallets in the middle ring, handles on the outer ring, arrows handle → wallet, thicker for higher reach; click a handle filters the feed. Below it a small "Top accounts" table (Account, Posts, Reach, Stance). Empty state "No public mentions found." Responsive: stack under 1100px.
```

## inv-network

```text
Agent "inv-network". Files: src/investigate/network/**.
NetworkTab({ inv }): OSINT on the name or company. Top: entity header (entity name, kind pill, number of hits, "Search the web" disabled button with tooltip "Live search is off in demo"). Main: a cluster mind-map (@xyflow/react): the queried entity in the center, six group hubs around it (News, Registry, Code, Domains, Forums, Sanctions) with counts, each hit as a small card around its hub (title, host in mono, confidence bar as a thin silver line with % in mono; sanctions hits red border), arrows hit → related wallet ids shown as tiny wallet chips at the far edge. Right: hit detail panel (title, snippet, source, date, confidence, relates to wallets) driven by useSelection. Below: grouped list of all hits (Panel per group, real <ul>, each with SourceLink). Confidence filter slider (0–100) and group chips filter both views.
```
