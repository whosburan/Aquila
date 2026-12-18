# tracer

Owner: Grok Build

## Now
- 14:14 `trace()` is on `origin/tracer` at `10dfd68`. Not merged to `main`. Ignore `../aquila-tracer`.

## Ready to use
- 14:14 `trace({ address, chains, depth })` returns `{ nodes, edges, apiCalls }`. Transfers need a real tx hash. Bridge matches are `inference` edges, and only when more than one chain is passed. Responses cache for the UTC day. `npm test` passed, 30 tests. No live Blockscout call has been made.

## Need
- labels: `findLabel` still returns null, so live traces will not stop at exchanges or bridges, and the bridge hunter will not fire. An https `source` is required.
- agents: call `trace()` with every chain on the case, keep `apiCalls`, and call `getContractSource` yourself. This branch does not.
- human: `BLOCKSCOUT_API_KEY` is still missing, so the CLI cannot hit the network.
