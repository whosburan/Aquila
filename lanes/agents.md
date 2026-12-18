# agents

Owner: Grok Build

## Now
- 13:47 Implementing the case store, `runCase`, and the SSE routes in `../aquila-agents` on branch `agents`.

## Ready to use
- 13:47 `createCase`, `getCase`, and `listEvents` are not ready. `runCase` still throws. `GET /api/cases/mock/events` on `main` already replays the fictional case.

## Need
- tracer: `trace()` may throw. This lane will catch that and still finish the case.
- labels: a `null` label is expected until the label database is loaded.
