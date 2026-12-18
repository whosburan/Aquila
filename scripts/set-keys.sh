#!/usr/bin/env bash
# Paste the three API keys once. They are never shown, logged, or passed as arguments.
#   scripts/set-keys.sh            save to .env in every local worktree, then test them
#   scripts/set-keys.sh --server   also save them on the server and restart the app there
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
host=root@89.167.18.18

# Reads NAME=value lines from stdin and replaces or adds each one in the file. Everything else stays.
read -r -d '' update <<'SH' || true
umask 077
touch "$file" && chmod 600 "$file"
new=$(cat)
tmp=$(mktemp "$file.XXXXXX")
NEW="$new" awk '
  BEGIN { n = split(ENVIRON["NEW"], l, "\n"); for (i = 1; i <= n; i++) { p = index(l[i], "="); if (p) { k = substr(l[i], 1, p - 1); order[++c] = k; val[k] = l[i] } } }
  { k = $0; sub(/=.*/, "", k); if (k in val) { if (!(k in done)) print val[k]; done[k] = 1 } else print }
  END { for (i = 1; i <= c; i++) if (!(order[i] in done)) { print val[order[i]]; done[order[i]] = 1 } }
' "$file" > "$tmp"
cat "$tmp" > "$file"
rm -f "$tmp"
SH

lines=""
echo "Paste each key and press Enter. Nothing will appear. Press Enter alone to skip one."
for name in XAI_API_KEY BLOCKSCOUT_API_KEY ETHERSCAN_API_KEY; do
  while :; do
    printf '%s: ' "$name"
    IFS= read -rs value || value=""
    value=$(printf '%s' "$value" | tr -d '[:space:]')
    if [ -z "$value" ]; then echo "skipped"; break; fi
    case $value in
      *[!A-Za-z0-9_.-]*) echo "that has characters a key never has. Try again." ;;
      *) echo "got ${#value} characters"; lines="$lines$name=$value"$'\n'; break ;;
    esac
  done
done
unset value
[ -n "$lines" ] || { echo "nothing to save"; exit 0; }

git worktree list --porcelain | sed -n 's/^worktree //p' | while IFS= read -r dir; do
  [ -f "$dir/package.json" ] || continue
  git -C "$dir" check-ignore -q .env || { echo "skipped $dir: .env is not ignored there"; continue; }
  printf '%s' "$lines" | file="$dir/.env" bash -c "$update"
  echo "saved $dir/.env"
done

key() { printf '%s' "$lines" | sed -n "s/^$1=//p"; }
# The header goes in through stdin, so the key never shows up in the process list.
status() { curl -s -o /dev/null -m 15 -w '%{http_code}' -K - "$1" <<< "$2" || true; }
say() { if [ "$2" = 200 ]; then echo "  $1: works"; else echo "  $1: refused (HTTP $2)"; fi; }
echo "Testing:"
if [ -n "$(key XAI_API_KEY)" ]; then
  say "xAI" "$(status https://api.x.ai/v1/models "header = \"Authorization: Bearer $(key XAI_API_KEY)\"")"
fi
if [ -n "$(key BLOCKSCOUT_API_KEY)" ]; then
  for chain in "Ethereum 1" "Arbitrum 42161" "Base 8453"; do
    say "Blockscout ${chain% *}" "$(status "https://api.blockscout.com/${chain#* }/api/v2/addresses/0x684d4b58Dc32af786BF6D572A792fF7A883428B9/transactions" "header = \"Authorization: Bearer $(key BLOCKSCOUT_API_KEY)\"")"
  done
fi
if [ -n "$(key ETHERSCAN_API_KEY)" ]; then
  # Etherscan answers 200 even for a bad key, so look at the body.
  if curl -s -m 15 -K - <<< "url = \"https://api.etherscan.io/v2/api?chainid=1&module=contract&action=getsourcecode&address=0xD37BbE5744D730a1d98d8DC97c42F0Ca46aD7146&apikey=$(key ETHERSCAN_API_KEY)\"" | grep -q '"status":"1"'; then
    echo "  Etherscan: works"
  else echo "  Etherscan: refused"; fi
fi

if [ "${1:-}" = --server ]; then
  printf '%s' "$lines" | ssh "$host" "file=/srv/aquila/.env; $update"
  ssh "$host" /srv/bin/deploy aquila > /dev/null 2>&1 && echo "saved on the server and restarted"
fi
