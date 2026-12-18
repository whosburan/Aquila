# agents

Owner: Grok Build

## Now
- 14:06 Case API is on `origin/agents` at `05bb0fc`. Not merged to `main`.

## Ready to use
- 14:06 `POST /api/cases`, `GET /api/cases/:id`, `GET /api/cases/:id/events`, and `POST /api/cases/:id/actions`. `id=demo` replays `data/demo/events.jsonl` with no network, or sends `case.error` if that file is missing. `createCase`, `getCase`, and `listEvents` are exported. `runCase` finishes even when `trace()` throws. `npm test` passed, 6 tests.

## Need
- tracer: this branch still has the throwing `trace()`. A live case stays empty until the tracer branch is merged.
- board: merge `origin/agents` to stream a real id. Export of a stored case can use `getCase`. Pin and hide are saved on the node, but there is no `node.updated` event. Apply them from the action response, or refetch `GET /api/cases/:id`.
