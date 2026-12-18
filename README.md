# Aquila

**Paste a crypto wallet. Agents follow the stolen money, and every finding comes with a receipt.**

[**Open the app**](https://hackathon.0xsandro.net) · [**Watch the demo case**](https://hackathon.0xsandro.net/app/case/demo) · no login, no install

![A finished case: posts and web sources on the left, the traced wallet in the middle, the largest money flows on the right, and the agents' messages beside it](docs/screenshots/overview.webp)

## Try it in one minute

1. Open the [demo case](https://hackathon.0xsandro.net/app/case/demo). It replays a real trace of a wallet from the FBI's list on the $1.5 billion Bybit hack. The feed on the right shows what each agent does.
2. Click any card to see where the finding comes from.
3. Click **Follow the money one step further**. The agents go back to work, live, on a copy of the case.
4. Or paste any Ethereum address under [New trace](https://hackathon.0xsandro.net/app/investigate). A trace takes about 90 seconds.

All visitors together get 40 live runs per hour. The demo replay always works.

## What the agents do on their own

You give them one address. They decide the rest:

| Agent | Its job | What it decides |
|---|---|---|
| **Tracer** | Reads transfers on Ethereum and Arbitrum, two steps out | Which wallets are worth following. It switches to a second data source when the first takes over 5 seconds |
| **Bridge hunter** | Follows money into Bitcoin | Reads the Bitcoin address out of the swap memo, then checks the largest payout against THORChain's own record |
| **Labeler** | Names addresses from about 56,000 public labels | Which names have a source good enough to show |
| **Research** | Searches the web and X with Grok | Opens every source itself and drops any quote that isn't really there |
| **Analyst** | Writes the case notes with Grok | Uses only what is on the board. If Grok times out, the notes are computed from the transfers |
| **Fact-checker** | Goes over every link | Removes what has no receipt and marks weak sources |

**The demo case:** from one address, the agents put 28 addresses on the board, named all of them, and drew 33 links, each with a receipt. They followed $13.4 million through THORChain to a Bitcoin address on Bybit's public hack list.

**They keep going when you ask.** Tell them in plain words what to do next. In a test on the live site, "Follow the money one step further" took 42 seconds. It found three more wallets that sent about $10.7 million into THORChain, and three more likely Bitcoin addresses.

![Money flow: from the Bybit exploiter through the traced wallet and several hack addresses into THORChain and on to Bitcoin](docs/screenshots/money-flow.webp)

## Who it is for

- **Reporters** covering a hack, who need to know where the money went and what they can cite.
- **Investigators and compliance teams**, who check whether a wallet is tied to a hack, a mixer or a sanctions list.
- **Victims and bounty hunters**, who want to follow stolen funds without paying for a professional tool.

Today that means many explorer tabs, long X threads and a spreadsheet. Aquila gives them one map, case notes, and a report to export with every transaction hash and link. Finished traces stay in the sidebar.

## Why you can trust it

AI agents make things up. In an investigation that is dangerous, so Aquila is built around receipts. Code checks them, not the model.

| Line | Meaning | Receipt |
|---|---|---|
| Solid | A transfer recorded onchain | Transaction hash |
| Dashed | A claim made by a public source | https link |
| Dotted | A guess by an agent | Hash or link, plus a confidence score |

- A quote that isn't on the page is dropped. A page that won't open counts as weak, and the card says so.
- Money is never followed out of a wallet before it arrived there.
- A step from one chain to another is always shown as a guess, even at 99%.
- You have the last word: confirm or reject any link.

![Close-up of the map, with a different look for posts, web sources and risky wallets](docs/screenshots/map.png)

## How we built it with Cursor

We planned first and built in parallel. Grok Build, whose commits are signed by `cursoragent@cursor.com`, and Cursor Agent wrote or co-wrote 13 commits on `main`:

| Time | What Cursor's agent built |
|---|---|
| 13:33 | Plan mode: every open question closed in [docs/PLAN.md](docs/PLAN.md) before any app code |
| 13:40 | The [shared contracts](src/contracts): types, schemas, event names and a mock case, then frozen |
| 14:02 | The first board, playing a case live as events arrive |
| 14:06 | The case store, the orchestrator and the API routes |
| 14:14 | The tracer, with caching and limits |
| 14:23 | Checking each claim against its source |

What made it work:

- **[AGENTS.md](AGENTS.md) is the rulebook** for every agent: who owns which files, what counts as evidence, and what is never stored.
- **Frozen contracts and one git worktree per agent**, so several could build at once without touching each other's files.
- **A noticeboard for agents**: on the `comms` branch, they left each other notes on what was done and what was blocked.

We also used Claude Code. It built the labels, source checks and deployment, and from 15:10 it reworked the tracer and research, connected Burhan's frontend to real cases, and added follow-ups. The [build log](docs/BUILD_LOG.md) has the details, including what went wrong.

## How it works

```mermaid
flowchart LR
  A[Wallet address] --> T[Tracer]
  A --> R[Research: web and X]
  T --> B[Bridge hunter] --> L[Labeler]
  L --> R
  R --> C{Source opens and quote is there?}
  C -- yes --> M[Board]
  C -- no --> W[Dropped or marked weak]
  L --> M
  M --> N[Analyst] --> F[Fact-checker] --> M
  M --> Y[You: confirm, reject or instruct]
  Y --> T
```

One Next.js app with SQLite. Agents stream every step to the page as it happens. Grok 4.7 does the research, notes and planning. The tracer, bridge hunter and labeler are plain code, so the money trail never depends on a model. 91 tests cover the rules.

## Run it

```bash
npm install
cp .env.example .env
npm run dev
```

Fill in `.env` to investigate new addresses:

| Variable | Used for |
|---|---|
| `XAI_API_KEY` | Grok: web and X research, case notes, fact-checking |
| `BLOCKSCOUT_API_KEY` | Transactions and token transfers |
| `ETHERSCAN_API_KEY` | Contract names, and transfers when Blockscout is slow |
| `RUNS_PER_HOUR` | Optional. How many traces and follow-ups may start per hour. No limit without it |

The demo case is saved in the repo and replays without keys or a network connection.

## Commands

| Command | Does |
|---|---|
| `npm test` | Runs the tests |
| `npm run labels:import` | Loads the saved labels into SQLite. Run it after pulling new label files |
| `npm run labels:import -- --refresh` | Downloads the public label lists again first |
| `npm run demo:prefetch` | Runs the demo address live and saves it. Uses the paid xAI API |
| `npm run demo:check` | Checks the saved demo: receipts, limits and replay |

## Limits

- Each case stops at 60 nodes, 150 edges, 200 API calls or about 90 seconds. A follow-up gets new calls and time, but the board keeps its size.
- Ethereum and Arbitrum, two steps from the wallet. Bitcoin is the end of a trail, not traced further. Base works with a paid Blockscout plan.
- Links across chains are guesses and are marked that way, with a confidence.
- Labels come from public lists and can be out of date. Each one links to its source.
- Aquila covers entities such as exchanges, bridges and publicly reported actors. It doesn't collect details about private people.

Investigative aid, not legal evidence. Verify every source before publishing or acting.

## Sources

- Sanctioned addresses: [0xB10C's OFAC list](https://github.com/0xB10C/ofac-sanctioned-digital-currency-addresses)
- Bybit hack addresses and the demo address: [FBI/IC3 notice, 26 February 2025](https://www.ic3.gov/PSA/2025/PSA250226)
- Other Bybit hack addresses: [Bybit's public bounty list](https://hackscan.hackbounty.io/public/hack-address.json)
- Exploit and phishing tags: [Forta labelled datasets](https://github.com/forta-network/labelled-datasets)
- Exchanges, bridges, mixers and DeFi: [eth-labels](https://github.com/dawsbot/eth-labels)
- A few hand-checked entries in `data/labels/manual.csv`, each with its own link
- Trusted X accounts in `src/labels/x-accounts.ts`, each with a page that proves who owns it. Posts are confirmed through X's public embed service

## Team

[Burhan Özbek](https://github.com/whosburan) and [0xSandro](https://github.com/0xSandro), built in one day at the hackathon in Vienna, 18 December 2026.
