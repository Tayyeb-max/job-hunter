#!/usr/bin/env bash
# Runs from cron every minute on the home server. Checks the "live" GitHub release,
# and if it is a new build: downloads it, swaps ~/jh/app, restarts, health-checks,
# and rolls back if the new build does not come up.
# Public repo, direct release URLs: no token and no API rate limit.
REPO="Tayyeb-max/job-hunter"
BASE="https://github.com/$REPO/releases/download/live"
JH="$HOME/jh"
LOG="$JH/logs/deploy.log"
log() { echo "[$(date '+%F %T')] $*" >> "$LOG"; }
cd "$JH" || exit 1
mkdir -p dl logs

NEW=$(curl -fsSL --max-time 20 "$BASE/VERSION" 2>/dev/null | tr -d '[:space:]')
[[ "$NEW" =~ ^[0-9a-f]{40}$ ]] || exit 0            # no release yet, or GitHub unreachable
CUR=$(cat "$JH/VERSION" 2>/dev/null)
[ "$NEW" = "$CUR" ] && exit 0
[ "$NEW" = "$(cat "$JH/BAD_VERSION" 2>/dev/null)" ] && exit 0   # failed before, wait for a newer push

log "new build ${NEW:0:7} (was ${CUR:0:7}), downloading"
curl -fsSL --max-time 300 -o dl/new.tgz "$BASE/jh-app.tgz" || { log "download failed"; exit 0; }
rm -rf app.new && mkdir app.new
tar xzf dl/new.tgz -C app.new --strip-components=1 || { log "bad archive"; rm -rf app.new; exit 0; }
[ -f app.new/server.js ] || { log "archive has no server.js"; rm -rf app.new; exit 0; }

# Next renames its process to "next-server", so find the app by the port it listens on.
# cron's start.sh relaunches it within a minute.
restart() {
  local pid
  pid=$(ss -ltnp 2>/dev/null | grep '127.0.0.1:3300' | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | head -1)
  [ -n "$pid" ] && kill "$pid" 2>/dev/null
}
healthy() {
  for _ in $(seq 1 24); do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 4 http://127.0.0.1:3300/login)
    [ "$code" = "200" ] && return 0
    sleep 5
  done
  return 1
}

rm -rf app.old && mv app app.old && mv app.new app
echo "$NEW" > "$JH/VERSION"
restart
sleep 3
if healthy; then
  log "live ${NEW:0:7}"
else
  log "health check failed, rolling back to ${CUR:0:7}"
  echo "$NEW" > "$JH/BAD_VERSION"
  rm -rf app.bad && mv app app.bad && mv app.old app
  echo "$CUR" > "$JH/VERSION"
  restart
fi
