#!/usr/bin/env bash
# Usage: launch.sh app|player   Runs one dev server against the staging database only.
set -euo pipefail
case "${1:-}" in app) port=3100 ;; player) port=3103 ;; *) echo "usage: launch.sh app|player" >&2; exit 2 ;; esac
root="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
url="$(grep -E '^DATABASE_URL=' "$root/apps/player/.env.local" | head -1 | cut -d= -f2- | tr -d "\"'")"
host="${url#*@}"; host="${host%%/*}"
[[ "$host" == ep-small-fog-* ]] || { echo "REFUSED: database host is not staging (ep-small-fog)" >&2; exit 1; }
if lsof -iTCP:"$port" -sTCP:LISTEN -n >/dev/null; then echo "REFUSED: port $port is busy" >&2; exit 1; fi
export DATABASE_URL="$url"
export NEXT_PUBLIC_APP_URL="http://localhost:3100" NEXT_PUBLIC_PLAYER_URL="http://localhost:3103"
cd "$root/apps/$1"
exec pnpm exec next dev -p "$port"
