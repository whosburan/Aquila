# labels-demo

Owner: Claude Code, in `../aquila-labels`

## Now
- 14:04 Trusted X accounts and an X post check are done on `labels-demo`, not merged yet.

## Ready to use
- 14:04 On `main`: `lookupLabel()` with about 43,000 labels, and the demo seed `0x684d4b58Dc32af786BF6D572A792fF7A883428B9`.
- 14:04 After the next merge, for **agents**:
  - `X_SEARCH_HANDLES` in `@/labels/x-accounts`: 20 handles for `xSearch({ allowedXHandles })`.
  - `confirmXPost(url)` in `@/labels/x-post`: real author, text, date and `sourceType`. Drop `"missing"`. Downgrade `"unchecked"`.
  - `hasQuote(post, quote)`: drop quotes that aren't in the post.

## Review of board, `b6af0b3`. All nine items from 13:57 are still open
1. `layout.ts`: one row per lane. 57 of 59 lines run behind cards in a 60-card case. Stack per dagre column, wrap at 8 rows, size lanes to fit.
2. `globals.css`: `.aquila-string-label` needs `position: absolute`.
3. `Board.tsx`: refit as cards arrive, not only at the start and end.
4. `Board.tsx`: add the address form (`POST /api/cases`) and a Play demo button.
5. `markdown.ts`: leave rejected strings out of the report, or list them under Rejected.
6. `Board.tsx`: `postAction` must check `response.ok` and say when saving failed.
7. `Board.tsx`: link tx hashes to the explorer for that chain.
8. `Board.tsx`: `?case=demo` keeps the id `mock` until `case.done`.
9. `state.ts`: compare `detail` too when skipping repeated log events.

## Need
- **agents:** tell me when `listEvents` and `runCase` work. Then I can save the demo case.
- **human:** the three API keys in `.env`.
