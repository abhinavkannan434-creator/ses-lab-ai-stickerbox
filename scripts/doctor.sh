#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
# shellcheck source=scripts/common.sh
. "$SCRIPT_DIR/common.sh"

json=false
for arg in "$@"; do
  case "$arg" in
    --json) json=true ;;
    -h|--help) printf 'Usage: bash scripts/doctor.sh [--json]\nRead-only checks; queries local health only, never providers.\n'; exit 0 ;;
    *) die "Unknown option: $arg" ;;
  esac
done

os="unknown"
[[ -r /etc/os-release ]] && os="$(. /etc/os-release; printf '%s' "${PRETTY_NAME:-unknown}")"
arch="$(uname -m 2>/dev/null || printf unknown)"
model="NOT TESTED"
if [[ -r /proc/device-tree/model ]]; then
  model="$(tr -d '\000' < /proc/device-tree/model)"
fi
memory="unknown"
[[ -r /proc/meminfo ]] && memory="$(awk '/MemTotal:/ {printf "%.1f GiB", $2/1024/1024}' /proc/meminfo)"
disk="unknown"
if command -v df >/dev/null 2>&1; then disk="$(df -hP / 2>/dev/null | awk 'NR==2 {print $4 " free on /"}')"; fi
network="NOT TESTED (no route probe utility)"
if command -v ip >/dev/null 2>&1; then
  if ip route show default 2>/dev/null | grep -q '^default ' ||
     ip -6 route show default 2>/dev/null | grep -q '^default '; then
    network="ROUTE DETECTED (internet reachability not tested)"
  else
    network="WARN (no default route detected; offline mode remains available)"
  fi
fi
app_health="NOT TESTED"
if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet "$SERVICE_UNIT"; then
  port=3000
  if [[ -r "$APP_DIR/config/kiosk-port" ]]; then IFS= read -r port < "$APP_DIR/config/kiosk-port"; fi
  if [[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] && (( port <= 65535 )) &&
     [[ "$(curl -q --noproxy '*' --silent --max-time 2 --output /dev/null --write-out '%{http_code}' "http://127.0.0.1:$port/api/health")" == 200 ]]; then
    app_health="PASS (service active, loopback health returned 200; workflow not tested)"
  else
    app_health="WARN (unit active, health endpoint unavailable; check configured port and journald)"
  fi
elif [[ -d "$APP_DIR" ]]; then app_health="WARN (service not active)"
else app_health="NOT INSTALLED"
fi
audio="NOT TESTED"
if command -v arecord >/dev/null 2>&1; then audio="DETECTED (ALSA utility present; microphone capture not tested)"; fi
display="NOT TESTED"
[[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]] && display="SESSION DETECTED (screen/touch not tested)"
printer="NOT TESTED"
media="NOT TESTED"
if command -v lpstat >/dev/null 2>&1; then
  if lpstat -p >/dev/null 2>&1; then printer="QUEUE LIST AVAILABLE (printer/media/output not verified)"
  else printer="WARN (CUPS query unavailable; no test print sent)"
  fi
fi
if [[ -r "$ETC_DIR/printer-queue" && ! -L "$ETC_DIR/printer-queue" &&
      "$(stat -c '%U:%a' "$ETC_DIR/printer-queue" 2>/dev/null || true)" == "root:600" ]] &&
   command -v lpoptions >/dev/null 2>&1; then
  managed_queue=""
  IFS= read -r managed_queue < "$ETC_DIR/printer-queue" || true
  if [[ "$managed_queue" =~ ^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$ ]] &&
     lpoptions -p "$managed_queue" -l >/dev/null 2>&1; then
    media="OPTIONS AVAILABLE (stock, margins and DPI still require confirmation)"
  else
    media="WARN (managed queue/media options unavailable)"
  fi
fi
provider="mock default expected; credentials not inspected"
if [[ -r "$ETC_DIR/app.env" && ! -L "$ETC_DIR/app.env" ]]; then
  selected="$(sed -n 's/^IMAGE_PROVIDER=//p' "$ETC_DIR/app.env" | head -n 1)"
  [[ -n "$selected" ]] && provider="configured mode: $selected (readiness not verified)"
fi

if [[ "$json" == true ]]; then
  python3 - "$os" "$model" "$arch" "$memory" "$disk" "$network" "$app_health" "$audio" "$display" "$printer" "$media" "$provider" <<'PY'
import json, sys
keys = ("os", "model", "architecture", "memory", "disk", "network",
        "application", "audio", "display", "printer", "media", "provider")
print(json.dumps(dict(zip(keys, sys.argv[1:])), indent=2))
PY
else
  printf '%-18s %s\n' \
    "OS:" "$os" "Device model:" "$model" "Architecture:" "$arch" \
    "Memory:" "$memory" "Disk:" "$disk" "Network:" "$network" "Application:" "$app_health" \
    "Audio:" "$audio" "Display:" "$display" "Printer:" "$printer" \
    "Media:" "$media" "Image provider:" "$provider"
  printf '\nNOT TESTED: physical fit, microphone recording, screen/touch, label media, DPI, print output, live API, moderation, child safety, thermal/stability behavior.\n'
fi
