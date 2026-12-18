# Aquila

Paste a wallet address. Agents follow the money across Ethereum and Arbitrum, and into Bitcoin when a THORChain swap names the address. Every finding comes with its source.

Live at [hackathon.0xsandro.net](https://hackathon.0xsandro.net). The [demo case](https://hackathon.0xsandro.net/app/case/demo) starts from a wallet on the FBI's Bybit hack list and replays without using any API credit. Anyone can start a trace. All visitors together get 40 traces and follow-ups per hour.

## How it works

1. **Tracer** follows the largest transfers two steps in each direction. It adds up every transfer between two wallets, uses the price on the day, and ignores scam tokens. Money is never followed out of a wallet before it arrived.
2. **Bridge hunter** reads the Bitcoin address out of THORChain and MAYAChain swap memos, and checks the largest payout against THORChain's own record.
3. **Labeler** names addresses from about 56,000 public labels. Each label links to its source.
4. **Research** asks Grok to search the web and X. Code then opens every source and drops a quote that isn't there.
5. **Analyst** (Grok) writes the case notes from the board only. If Grok is unavailable, the notes are computed from the board instead.
6. **Fact-checker** removes anything without a receipt and marks down weak sources. You have the last word: confirm or reject any link.

Every line on the board has a receipt:

| Line | Meaning | Receipt |
|---|---|---|
| Solid | A transfer recorded onchain | Transaction hash |
| Dashed | A claim made by a public source | https link |
| Dotted | A guess by an agent | Hash or link, plus a confidence score |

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

When a case is finished, tell the agents what to do next in the box under their messages: follow a wallet further, look for sources, or ask a question. They continue on the same board and answer with receipts. A follow-up on the demo case opens a copy, so the recording stays as it is.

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

- Each case stops at 60 nodes, 150 edges, 200 API calls or about 90 seconds.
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
