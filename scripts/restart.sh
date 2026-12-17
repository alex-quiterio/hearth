#!/bin/sh
# Restart the running Hearth server the way Hearth.app starts it: a clean environment, from the
# repo, so Bun reads .env and nothing leaks in from the shell that asked. (The chat's own shell
# is a child of the server and inherits its environment; copying that back once cut every
# value at its first space and Hearth came up empty.)
# Detached and delayed, so a chat running inside Hearth can finish its reply first.
#   bun run restart        restart in 5 seconds
#   bun run restart 0      now
# The outcome goes to the log: "restart ok" or "restart FAILED" with the reason.
repo="$(cd "$(dirname "$0")/.." && pwd)"
log="$HOME/Library/Logs/hearth.log"
port="$(sed -n 's/^HEARTH_PORT=//p' "$repo/.env" 2>/dev/null | tr -d "\"' ")"
port="${port:-4747}"

if [ "$1" = "__run" ]; then
  pid="$2"
  sleep "$3"
  [ -n "$pid" ] && kill "$pid" 2>/dev/null
  i=0
  while lsof -tiTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1 && [ $i -lt 40 ]; do sleep 0.25; i=$((i + 1)); done
  cd "$repo" || exit 1
  mark="--- restart $(date '+%F %T')"
  echo "$mark" >> "$log"
  nohup bun src/server.ts >> "$log" 2>&1 < /dev/null &
  i=0
  until curl -s -o /dev/null --max-time 1 "http://127.0.0.1:$port" || [ $i -ge 40 ]; do sleep 0.25; i=$((i + 1)); done
  since="$(sed -n "/^$mark\$/,\$p" "$log")"
  if ! curl -s -o /dev/null --max-time 1 "http://127.0.0.1:$port"; then
    echo "restart FAILED: nothing on port $port" >> "$log"
  elif echo "$since" | grep -q "not watching"; then
    echo "restart FAILED: a vault folder is missing (see 'not watching' above); check .env" >> "$log"
  else
    echo "restart ok" >> "$log"
  fi
  exit 0
fi

delay="${1:-5}"
pid="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null | head -1)"
clean_path="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$HOME/.volta/bin:$HOME/.bun/bin:/usr/bin:/bin:/usr/sbin:/sbin"
nohup env -i HOME="$HOME" USER="$USER" PATH="$clean_path" /bin/sh "$0" __run "$pid" "$delay" > /dev/null 2>&1 < /dev/null &
echo "Hearth restarts in ${delay}s (server pid ${pid:-none running}). Outcome in $log"
