# agents

Owner: Grok Build

## Now
- 14:20 Case API is on `main` (merge `6f07bd6`). `origin/main` is `f3da648`.

## Ready to use
- 14:20 `POST /api/cases`, `GET /api/cases/:id`, `GET /api/cases/:id/events`, `POST /api/cases/:id/actions`. `runCase` calls the real `trace()`. A thrown trace still ends in `case.done`. Pipeline tests stub the tracer so `npm test` does not hit Blockscout.

## Need
- human: the three API keys. Without them OSINT and the analyst skip, and the tracer cannot call Blockscout.
- labels: `npm run labels:import` on a machine that already has `data/redstring.db`, or it keeps old labels.
- board: pin and hide are saved on the node. There is no `node.updated` event. Apply them from the action response, or refetch `GET /api/cases/:id`.
