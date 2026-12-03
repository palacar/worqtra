#!/usr/bin/env bash
# Keeps a Cloudflare quick tunnel in front of Fieldline.
# Quick-tunnel hostnames are not stable: if Cloudflare returns 530, this
# script opens a new tunnel, points NEXT_PUBLIC_APP_URL at it, and restarts Next.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT=43123
CF="${CLOUDFLARED:-/tmp/cloudflared}"
URL_FILE=/tmp/fieldline-public-url
CF_LOG=/tmp/fieldline-cloudflared.log
NEXT_LOG=/tmp/fieldline-next.log
NEXT_PID=""
CF_PID=""

log() { echo "$(date -Is) $*"; }

update_env() {
  local url="$1"
  if grep -q '^NEXT_PUBLIC_APP_URL=' "$ROOT/.env"; then
    sed -i "s|^NEXT_PUBLIC_APP_URL=.*|NEXT_PUBLIC_APP_URL=\"${url}\"|" "$ROOT/.env"
  else
    echo "NEXT_PUBLIC_APP_URL=\"${url}\"" >> "$ROOT/.env"
  fi
}

stop_next() {
  if [[ -n "${NEXT_PID}" ]] && kill -0 "$NEXT_PID" 2>/dev/null; then
    kill "$NEXT_PID" 2>/dev/null || true
    wait "$NEXT_PID" 2>/dev/null || true
  fi
  pkill -f "next dev -p ${PORT}" 2>/dev/null || true
  pkill -f "next-server" 2>/dev/null || true
  NEXT_PID=""
  sleep 1
}

start_next() {
  stop_next
  log "starting Next on :${PORT}"
  cd "$ROOT"
  TZ=America/Chicago npm run dev >"$NEXT_LOG" 2>&1 &
  NEXT_PID=$!
  for _ in $(seq 1 45); do
    if curl -sf -o /dev/null --max-time 3 "http://127.0.0.1:${PORT}/login"; then
      log "Next ready pid=${NEXT_PID}"
      return 0
    fi
    sleep 1
  done
  log "Next did not become ready"
  return 1
}

cleanup() {
  log "stopping tunnel and app"
  [[ -n "${CF_PID}" ]] && kill "$CF_PID" 2>/dev/null || true
  stop_next
}
trap cleanup EXIT INT TERM

log "watchdog started"
while true; do
  : >"$CF_LOG"
  log "requesting a new quick tunnel"
  "$CF" tunnel --url "http://127.0.0.1:${PORT}" --no-autoupdate >>"$CF_LOG" 2>&1 &
  CF_PID=$!
  url=""
  for _ in $(seq 1 45); do
    url="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$CF_LOG" | head -1 || true)"
    if [[ -n "$url" ]]; then
      break
    fi
    if ! kill -0 "$CF_PID" 2>/dev/null; then
      log "cloudflared exited before advertising a URL"
      break
    fi
    sleep 1
  done
  if [[ -z "$url" ]]; then
    kill "$CF_PID" 2>/dev/null || true
    wait "$CF_PID" 2>/dev/null || true
    sleep 5
    continue
  fi

  printf '%s\n' "$url" >"$URL_FILE"
  log "tunnel ${url}"
  prev="$(grep '^NEXT_PUBLIC_APP_URL=' "$ROOT/.env" | sed -E 's/^NEXT_PUBLIC_APP_URL="([^"]*)".*/\1/')"
  update_env "$url"
  if [[ "$prev" != "$url" ]] || ! curl -sf -o /dev/null --max-time 3 "http://127.0.0.1:${PORT}/login"; then
    start_next || true
  fi

  fails=0
  while kill -0 "$CF_PID" 2>/dev/null; do
    sleep 30
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "${url}/login" || echo 000)"
    log "health ${code} ${url}"
    if [[ "$code" == "200" ]]; then
      fails=0
    else
      fails=$((fails + 1))
    fi
    if [[ "$fails" -ge 2 ]]; then
      log "tunnel unhealthy, opening a replacement"
      break
    fi
  done
  kill "$CF_PID" 2>/dev/null || true
  wait "$CF_PID" 2>/dev/null || true
  CF_PID=""
  sleep 2
done
