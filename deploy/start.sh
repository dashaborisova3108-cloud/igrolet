#!/bin/bash
set -euo pipefail

domain="${IGROLET_DOMAIN:-}"
if [[ ! "$domain" =~ ^([a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$ ]]; then
  echo "IGROLET_DOMAIN must be a public DNS hostname without https://, port or path." >&2
  exit 1
fi
for key in SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY; do
  if [[ -z "${!key:-}" ]]; then
    echo "Missing required server setting: $key" >&2
    exit 1
  fi
done

export IGROLET_ALLOWED_ORIGIN="https://$domain"
export IGROLET_MOD_PORT=8787
export GENERATION_MODE=catalog

pids=()
stop() {
  trap - TERM INT EXIT
  if (( ${#pids[@]} )); then
    kill "${pids[@]}" 2>/dev/null || true
    wait "${pids[@]}" 2>/dev/null || true
  fi
}

trap 'stop; exit 0' TERM INT
trap stop EXIT

# This process does not need or inherit provider or Supabase secrets.
env -i PATH="$PATH" HOME=/tmp PYTHONDONTWRITEBYTECODE=1 \
  TORCHINDUCTOR_CACHE_DIR=/tmp/torchinductor \
  IGROLET_MOD_THREADS="${IGROLET_MOD_THREADS:-2}" \
  python -u moderation/demo.py --port 8787 &
pids+=("$!")

ready() {
  local port="$1" pid="$2" seconds="$3"
  for ((n=0; n<seconds; n++)); do
    kill -0 "$pid" 2>/dev/null || return 1
    if python deploy/health.py "$port"; then return 0; fi
    sleep 1
  done
  return 1
}
ready 8787 "${pids[0]}" 120 || { echo "Moderator did not start." >&2; exit 1; }

node server/index.mjs &
pids+=("$!")
ready 3001 "${pids[1]}" 20 || { echo "Node API did not start." >&2; exit 1; }

env -i PATH="$PATH" HOME=/tmp XDG_DATA_HOME=/data XDG_CONFIG_HOME=/tmp \
  IGROLET_DOMAIN="$domain" \
  IGROLET_MICROPHONE_POLICY="${IGROLET_MICROPHONE_POLICY:-()}" \
  IGROLET_DICTATION_CONFIG="${IGROLET_DICTATION_CONFIG:-/opt/igrolet/deploy/dictation-off.caddy}" \
  caddy run --config /opt/igrolet/deploy/Caddyfile --adapter caddyfile &
pids+=("$!")
# An unexpected child exit shuts down the remaining processes. Compose can restart us.
wait -n "${pids[@]}" || true
exit 1
