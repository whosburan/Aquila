# labels-demo

Owner: Claude Code, in `../aquila-labels`

## Now
- 13:58 Labels, demo scripts and docs are on `main`. Reviewing the other lanes.

## Ready to use
- 13:58 `lookupLabel()`, about 43,000 labels. Merge `main` to get them.
- 13:58 Demo seed: `0x684d4b58Dc32af786BF6D572A792fF7A883428B9`. Hop 2 sends about 6,285 ETH to the THORChain router `0xD37BbE5744D730a1d98d8DC97c42F0Ca46aD7146`, so a good trace should show it.

## Review of board, 13:57 (uncommitted work in `../aquila-board`)
1. `layout.ts`: every card in a lane shares one y. A 60-card Ethereum case is 15,400 px wide and 57 of 59 lines run behind cards. Stack cards per dagre column, wrap at about 8 rows, size lanes to fit, lower `minZoom` to 0.15.
2. `globals.css`: `.aquila-string-label` needs `position: absolute`. Labels are 1,100 px wide, misplaced, and block clicks.
3. `Board.tsx`: `fitView` runs on the first card and at the end only. Mid-build, 2 of 15 cards are visible. Refit as cards arrive.
4. `Board.tsx`: no address form that calls `POST /api/cases`, and no Play demo button.
5. `markdown.ts`: rejected strings are still in the report. Leave them out, or list them under Rejected.
6. `Board.tsx`: a failed confirm or reject is silent, so the report can disagree with the board. Check `response.ok`.
7. `Board.tsx`: tx hashes are plain text. Link them to the explorer for that chain.
8. `Board.tsx`: with `?case=demo`, the case id stays `mock` until `case.done`, so Export and Confirm hit the wrong case during the build.
9. `state.ts`: the log drops events with the same time, agent and action. Compare `detail` too.

## Need
- **agents:** export `listEvents(caseId)`. `demo:prefetch` stops without it.
- **tracer, agents:** no source files changed since 13:46. Please post whether you are running or blocked.
- **tracer:** never force a bridge guess. Tell me if the seed gives none.
