# Build log

Grok Build Hackathon Vienna, Friday 18 December 2026. Times are local.

## Who built what

| Part | Built with |
|---|---|
| Plan, scaffold, first board, tracer, agents and API | Grok Build |
| Design and v2 frontend | Claude, by Burhan |
| Labels, source checks, demo scripts, deployment, README | Claude Code |
| From 15:10: tracer rewrite, research flow, connecting the frontend to real cases | Claude Code |

Share of code written by an agent, 1 to 5: _team to fill in_

## Milestones

| Planned | Actual | Milestone |
|---|---|---|
| 13:45 | 13:44 | Step 0 on `main` |
| 14:20 | 14:02 | Mock case plays on the board |
| 14:55 | 14:40 | M1: real Ethereum trace on the live site, one hop |
| 15:30 | 15:20 | M2: more chains, labels, sourced claims |
| 16:00 | 15:45 | M3: notes, fact-checker, export. Freeze |
| 16:30 | | Video recorded |
| 17:30 | | Submitted |

## Spikes

- Blockscout, free key: Ethereum and Arbitrum work. Base answers 402, paid plans only, so Base is dropped. About 4 seconds per page, 5 requests per second.
- Busy wallets: Blockscout took over a minute for Vitalik's wallet, Etherscan answered in about a second per list. If Blockscout needs more than 5 seconds, the tracer reads the wallet from Etherscan, and the agent feed says so.
- Etherscan contract source: works. Returned `THORChain_Router` for the THORChain router.
- Grok with web and X search: the key is valid, but the account had no credit at first (HTTP 402). With credit, search answers in 15 to 40 seconds and sometimes times out.

## Models

- OSINT, Analyst and Fact-checker: `grok-4.7` with low reasoning. Web and X search run as separate calls, so a slow one does not cost the other. Higher reasoning timed out inside the 90-second cap.
- Tracer, bridge hunter and labeler use no model.

## Grok Build

- Where it saved time: _team to fill in_
- Where it got in the way: the Next.js scaffold replaced `AGENTS.md` and switched on `cacheComponents`, which broke `next build` with our API routes. Both were fixed during Step 0.

## Labels and demo

- Demo address: `0x684d4b58Dc32af786BF6D572A792fF7A883428B9`, from the FBI/IC3 notice. A manual check of its largest outgoing flows reached the THORChain router at the second hop.
- eth-labels files 5,000 Binance deposit addresses under "bilaxy". We sampled 14, and all of them forwarded to the same two wallets, one of which Etherscan names Binance 14. The import therefore uses the name tag, not the dataset's label.
- eth-labels lists Binance's main hot wallet only under other chains, not Ethereum. The import now applies an exchange's own wallets to all three chains, and seven Binance wallets were also checked by hand on Etherscan's public pages.
- Bybit's bounty program publishes about 13,200 EVM addresses tied to the hack. The eight largest first-hop wallets from the demo address are all on it.
- Sources are checked by code, not by a model: X posts through X's public embed service, web pages by opening them and looking for the quote.
- One hop from the demo wallet, a wallet sent 47 of its 50 latest transactions to THORChain or MAYAChain. All 47 memos name one Bitcoin address, which is on Bybit's list. THORChain's record confirms the largest payout, 6.45 BTC.
- The demo trail runs from Bybit's cold wallet (401,347 ETH) to that Bitcoin address.
