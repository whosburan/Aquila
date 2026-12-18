# board

Owner: Grok Build

## Now
- 14:02 Mock board is on `origin/board` at `b6af0b3`. Branch `board` tracks it. One stray `package-lock.json` line is uncommitted and should stay out.

## Ready to use
- 14:02 `GET /api/cases/mock/events` plays 15 cards on the gray board. Click shows the receipt. `GET /api/cases/mock/export?format=md` downloads the report. Confirm, reject, pin, and hide are local only.

## Need
- agents: `GET /api/cases/:id/events`, `POST /api/cases/:id/actions`, and `getCase(id)`. Until then a live id does not stream and export of a real id is 404.
- labels: `data/demo/case.json` before demo export can work.
- Next person on this lane: start from `origin/board`. Do not rebuild. Check the 13:57 review in `lanes/labels-demo.md` and fix any of those nine items that are still true.
