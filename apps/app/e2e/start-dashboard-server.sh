#!/usr/bin/env bash
# Staff app for the dashboard Playwright check. Staging host only.
# Does not print the connection string.
set -euo pipefail
root="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
url="$(grep -E '^DATABASE_URL=' "$root/apps/player/.env.local" | head -1 | cut -d= -f2- | tr -d "\"'")"
host="${url#*@}"
host="${host%%/*}"
[[ "$host" == ep-small-fog-* ]] || { echo "REFUSED: database host is not staging (ep-small-fog)" >&2; exit 1; }
if lsof -iTCP:3199 -sTCP:LISTEN -n >/dev/null; then
  echo "REFUSED: port 3199 is busy" >&2
  exit 1
fi
export DATABASE_URL="$url"
export AUTH_SECRET="${AUTH_SECRET:-dashboard-e2e-local}"
export AUTH_TRUST_HOST=true
export NEXT_PUBLIC_APP_URL="${NEXT_PUBLIC_APP_URL:-http://127.0.0.1:3199}"
export NEXT_PUBLIC_WEB_URL="${NEXT_PUBLIC_WEB_URL:-http://127.0.0.1:3199}"
export NEXT_PUBLIC_DOCS_URL="${NEXT_PUBLIC_DOCS_URL:-http://127.0.0.1:3199}"
export NEXT_PUBLIC_PLAYER_URL="${NEXT_PUBLIC_PLAYER_URL:-http://127.0.0.1:3199}"
cd "$root/apps/app"
exec pnpm exec next dev -p 3199
