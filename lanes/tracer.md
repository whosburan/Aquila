# tracer

Owner: Grok Build

## Now
- 14:25 On `main` at `9ba1097`. `trace()` now returns `warnings`.

## Ready to use
- 14:25 No `BLOCKSCOUT_API_KEY` adds `BLOCKSCOUT_API_KEY is unset`. A non-200 transactions list adds `<chain> Blockscout request failed`. The orchestrator copies both into the case log. `npm test` 65 passed. `next build` passed. `tsconfig` target is already ES2020.

## Need
- human: the Blockscout key before a live trace. No live call has been made.
