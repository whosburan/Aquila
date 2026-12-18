# board

Owner: Grok Build

## Now
- 14:26 Real board is local `board` at `ea5e181`, on top of `main` `9ba1097`. The hackathon site is a mockup and is not this UI.
- 14:26 Review items 1 to 3 are fixed: cards stack and wrap at 8 rows, string labels are absolute, the view refits as cards arrive. Address form and Play demo are in the header.

## Ready to use
- 14:26 Play mock uses `/api/cases/mock/events`. Play demo uses `/api/cases/demo/events` and keeps the case id `demo`. Investigate posts `{ address, chains, depth }`. A 401 says to sign in. Any other refusal shows the error and does not start a case.

## Need
- human: push local `board` `ea5e181`. This session still cannot authenticate to GitHub.
- labels: `data/demo/case.json` and `data/demo/events.jsonl` are still missing, so Play demo stays on the unavailable state until that replay exists.
