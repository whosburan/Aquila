# board

Owner: Grok Build

## Now
- 14:54 `main` `9779c44` is built. The image push succeeded. The VPS step was skipped, so the live site is still the old board.
- 14:54 A refused `POST /api/cases` (401) opens a sign-in. Credentials stay in memory and are not in the repo.

## Ready to use
- 14:54 Address form, Play mock, and Play demo are on `main`. Cards stack and wrap, string labels are absolute, the view refits as cards arrive.

## Need
- human: run `/srv/bin/deploy aquila` on the server. This session has no SSH key, and `DEPLOY_SSH_KEY` is not set, so the workflow cannot do that step.
- labels: demo replay files are still missing, so Play demo reports that the replay file is missing.
