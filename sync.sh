#!/usr/bin/env bash
# Share lane notes: commit lanes/, pull, push. Touches the comms branch only.
set -euo pipefail
cd "$(dirname "$0")"
[ "$(git branch --show-current)" = comms ] || { echo "not on the comms branch" >&2; exit 1; }
if grep -rnE 'xai-[A-Za-z0-9]{20,}|proapi_[A-Za-z0-9]{10,}|PRIVATE KEY|API_KEY=[A-Za-z0-9]' lanes; then
  echo "that looks like a key. Remove it first." >&2; exit 1
fi
lock=.sync-lock
for i in $(seq 1 40); do
  mkdir "$lock" 2>/dev/null && break
  [ "$i" = 40 ] && { echo "another sync is running. If not, remove $lock." >&2; exit 1; }
  sleep 0.5
done
trap 'rmdir "$lock"' EXIT
git add lanes
git diff --cached --quiet || git commit -qm "Update lane notes"
git pull -q --rebase --autostash origin comms
git push -q origin comms
git log -5 --format='%h %ar %s'
