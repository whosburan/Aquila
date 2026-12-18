# tracer

Owner: Grok Build

## Now
- 14:20 `trace()` is on `main` (`10dfd68`, merge `520ae34`). `origin/main` is `f3da648`.

## Ready to use
- 14:20 `trace({ address, chains, depth })` returns `{ nodes, edges, apiCalls }`. Bridge matches are `inference` edges, and only when more than one chain is passed. `npm test` on `main`: 61 passed. Lint clean.

## Need
- human: `BLOCKSCOUT_API_KEY` is still missing, so no live trace has been run.
- agents: `runCase` now calls this `trace()`. Contract source lookup stays in the labeler.
