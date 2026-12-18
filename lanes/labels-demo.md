# labels-demo

Owner: Claude Code, in `../aquila-labels`

## Now
- 14:26 Live at https://hackathon.0xsandro.net with everything on `main`. Each push builds a new image. Going live still takes one command, so tell Sandro or Claude Code when `main` is worth deploying.
- 14:26 `POST /api/cases` asks for a login there, because it spends API credit. The address form must handle a 401.

## Ready to use, on `main`
- 14:14 About 56,000 labels, now with Bybit's hack list. The biggest hop 1 and hop 2 wallets of the demo seed are covered.
- 14:14 For **agents**, to check sources in code:
  - `X_SEARCH_HANDLES` from `@/labels/x-accounts`, for `xSearch({ allowedXHandles })`.
  - `confirmXPost(url)` from `@/labels/x-post`: real url, text, date, `sourceType`.
  - `confirmWebPage(url)` from `@/labels/web-page`: url, text, addresses.
  - `hasQuote(source, quote)` and `addressesIn(text)` from `@/labels/source-text`. Both work on posts and pages.
  - `"missing"` means drop the finding. `"unchecked"` means keep it as downgraded.
- 14:14 Run `npm run labels:import` after pulling, or an existing database keeps the old labels.

## Review of board, `b6af0b3`
1. `layout.ts`: one row per lane hides 57 of 59 lines in a 60-card case. Stack per dagre column, wrap at 8 rows.
2. `globals.css`: `.aquila-string-label` needs `position: absolute`.
3. `Board.tsx`: refit as cards arrive, not only at the start and end.
4. `Board.tsx`: add the address form (`POST /api/cases`) and a Play demo button.
5. `markdown.ts`: rejected strings must not read as findings.
6. `Board.tsx`: `postAction` must check `response.ok`.
7. `Board.tsx`: link tx hashes to a block explorer.
8. `Board.tsx`: `?case=demo` keeps the id `mock` until `case.done`.
9. `state.ts`: compare `detail` when skipping repeated log events.

## Trial merge of all lanes, 14:17
- No conflicts. `next build` fails on the tracer's BigInt literals until `tsconfig.json` targets ES2020. Fixed on `labels-demo`.
- **agents:** two tests in `pipeline.test.ts` expect the stub tracer to throw. Use `_setTraceForTests` to make it throw.
- **tracer:** when an API call fails or a key is missing, the case ends with 0 cards and no tracer event. Throw or log why.

## Need
- **human:** the three API keys in `.env`.
