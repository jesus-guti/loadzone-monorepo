#!/usr/bin/env bash
# Starts the staff app for the lineup drag fixture. Refuses any database host
# other than staging. Does not print the connection string.
set -euo pipefail
url="$(grep -E '^DATABASE_URL=' apps/player/.env.local | head -1 | cut -d= -f2- | tr -d "\"'")"
host="${url#*@}"
host="${host%%/*}"
[[ "$host" == ep-small-fog-* ]] || { echo "REFUSED: database host is not staging (ep-small-fog)" >&2; exit 1; }
export DATABASE_URL="$url"
export LINEUP_DRAG_FIXTURE=1
export NEXT_PUBLIC_APP_URL="${NEXT_PUBLIC_APP_URL:-http://127.0.0.1:3198}"
export NEXT_PUBLIC_WEB_URL="${NEXT_PUBLIC_WEB_URL:-http://127.0.0.1:3198}"
export NEXT_PUBLIC_DOCS_URL="${NEXT_PUBLIC_DOCS_URL:-http://127.0.0.1:3198}"
export NEXT_PUBLIC_PLAYER_URL="${NEXT_PUBLIC_PLAYER_URL:-http://127.0.0.1:3198}"
if [[ -z "${AUTH_SECRET:-}" ]]; then
  export AUTH_SECRET="lineup-drag-fixture"
fi
cd apps/app
exec pnpm exec next dev -p 3198
