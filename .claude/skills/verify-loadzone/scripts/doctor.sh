#!/usr/bin/env bash
# Read-only: both servers are up, started from this checkout, and pointed at staging.
set -uo pipefail
root="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
status=0
for pair in app:3100 player:3103; do
  name="${pair%:*}"; port="${pair#*:}"
  pid="$(lsof -tiTCP:"$port" -sTCP:LISTEN | head -1)"
  [[ -n "$pid" ]] || { echo "FAIL $name: nothing on $port"; status=1; continue; }
  cwd="$(lsof -a -p "$pid" -d cwd -Fn | sed -n 's/^n//p')"
  [[ "$cwd" == "$root/apps/$name" ]] || { echo "FAIL $name: port $port belongs to $cwd"; status=1; continue; }
  # next-server rewrites its own title, which hides its environment; read the parent that spawned it.
  parent="$(ps -o ppid= -p "$pid" | tr -d ' ')"
  if ps eww -p "$parent" | grep -q 'DATABASE_URL=[^ ]*@ep-small-fog-'; then echo "OK $name on $port (staging)"
  else echo "FAIL $name: cannot confirm staging database"; status=1; fi
done
exit $status
