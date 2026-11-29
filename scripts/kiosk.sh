#!/usr/bin/env bash
set -Eeuo pipefail

port=3000
if [[ -r /opt/ai-stickerbox/config/kiosk-port ]]; then
  IFS= read -r port < /opt/ai-stickerbox/config/kiosk-port
fi
url="${STICKERBOX_URL:-http://127.0.0.1:$port}"
if [[ ! "$url" =~ ^http://(127\.0\.0\.1|localhost):([1-9][0-9]{0,4})$ ]] || (( BASH_REMATCH[2] > 65535 )); then
  printf 'Refusing non-local kiosk URL.\n' >&2
  exit 1
fi
[[ "$EUID" != 0 && -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]] ||
  { printf 'Launch as the logged-in graphical user, not as root.\n' >&2; exit 1; }
command -v curl >/dev/null || { printf 'curl is required for readiness checks.\n' >&2; exit 1; }
ready=false
for _ in {1..30}; do
  if [[ "$(curl -q --noproxy '*' --silent --max-time 2 --output /dev/null --write-out '%{http_code}' "$url/api/health")" == 200 &&
        "$(curl -q --noproxy '*' --silent --max-time 2 --output /dev/null --write-out '%{http_code}' "$url/")" == 200 ]]; then
    ready=true
    break
  fi
  sleep 1
done
[[ "$ready" == true ]] || { printf 'Local service or kiosk page not ready.\n' >&2; exit 1; }

browser=""
for candidate in chromium chromium-browser; do
  if command -v "$candidate" >/dev/null 2>&1; then browser="$(command -v "$candidate")"; break; fi
done
[[ -n "$browser" ]] || { printf 'Chromium is not installed; use the supported desktop browser manually.\n' >&2; exit 1; }
umask 077
profile="${XDG_CACHE_HOME:-$HOME/.cache}/ai-stickerbox-kiosk"
mkdir -p "$profile"
exec "$browser" --kiosk --no-first-run --user-data-dir="$profile" "$url/"
