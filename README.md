# Aquila

Paste a wallet address. Agents trace the funds across Ethereum, Arbitrum and Base, and pin every finding to a board with its source.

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
| `ETHERSCAN_API_KEY` | Contract names and verification |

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
- EVM chains only. Links across bridges are guesses and are marked that way.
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
