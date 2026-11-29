#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
# shellcheck source=scripts/common.sh
. "$SCRIPT_DIR/common.sh"

usage() {
  cat <<'USAGE'
Usage:
  bash scripts/test-hardware.sh --microphone
  bash scripts/test-hardware.sh --display
  sudo bash scripts/test-hardware.sh --print
  sudo bash scripts/test-hardware.sh --live-api

Each action is an explicit, adult-supervised commissioning step. Print and
live-provider tests require additional prompts and application support. No
test is run by install, update, doctor, or normal startup.
USAGE
}

[[ $# -eq 1 ]] || { usage >&2; die "Choose exactly one test."; }
action="$1"
case "$action" in
  --microphone)
    [[ "${EUID:-$(id -u)}" -ne 0 ]] || die "Run the microphone test as the logged-in desktop user, without sudo."
    require_tty
    safe_confirm "RECORD" "Adult-supervised test. The app must indicate recording; do not use a child's voice." ||
      die "Audio test cancelled."
    printf 'Say a short, nonpersonal test phrase. Recording for five seconds, then playing it locally.\n'
    python3 - <<'PY'
import subprocess
device = "default"
recorded = subprocess.run(["arecord", "-q", "-D", device, "-d", "5", "-c", "1",
                           "-r", "16000", "-f", "S16_LE", "-t", "raw"],
                          stdout=subprocess.PIPE, timeout=8, check=True).stdout
if len(recorded) != 160000:
    raise SystemExit("Incomplete five-second recording; check the selected input.")
subprocess.run(["aplay", "-q", "-t", "raw", "-c", "1", "-r", "16000", "-f", "S16_LE"],
               input=recorded, timeout=8, check=True)
PY
    log "Capture and playback commands completed. Confirm audibility, then test recognition in the kiosk."
    ;;
  --display)
    printf 'DISPLAY=%s WAYLAND_DISPLAY=%s\n' "${DISPLAY:-unset}" "${WAYLAND_DISPLAY:-unset}"
    if command -v xrandr >/dev/null 2>&1 && [[ -n "${DISPLAY:-}" ]]; then xrandr --query; fi
    if command -v wlr-randr >/dev/null 2>&1 && [[ -n "${WAYLAND_DISPLAY:-}" ]]; then wlr-randr; fi
    log "Detection only. Verify touch, resolution, rotation and kiosk recovery manually; no display setting was changed."
    ;;
  --print)
    require_root
    require_tty
    [[ -r "$ETC_DIR/printer-queue" && ! -L "$ETC_DIR/printer-queue" ]] ||
      die "No managed printer queue is configured; no print was sent."
    [[ "$(stat -c '%U:%a' "$ETC_DIR/printer-queue")" == "root:600" ]] ||
      die "Printer queue marker permissions/owner are unexpected."
    mapfile -t queue_record < "$ETC_DIR/printer-queue"
    [[ "${#queue_record[@]}" -eq 3 &&
       "${queue_record[0]}" =~ ^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$ ]] ||
      die "Printer queue marker is malformed."
    queue="${queue_record[0]}"
    lpstat -p "$queue" >/dev/null 2>&1 || die "Configured CUPS queue is unavailable; no print was sent."
    printf 'Use the exact media keyword and observed stock. Current CUPS options follow.\n'
    lpoptions -p "$queue" -l
    IFS= read -r -p "Media keyword: " media < /dev/tty
    IFS= read -r -p "Driver resolution in DPI: " dpi < /dev/tty
    IFS= read -r -p "Measured stock width in mm: " width < /dev/tty
    IFS= read -r -p "Measured stock height in mm: " height < /dev/tty
    IFS= read -r -p "Test border inset in mm: " margin < /dev/tty
    safe_confirm "ADULT" "Adult only: confirm printer/stock, hot-head and moving-feed hazards, paper area clear, and one test label is acceptable." ||
      die "Print test cancelled."
    safe_confirm "PRINT-ONE" "The application must use its validated calibration pattern, never a user prompt. Confirm at most one label." ||
      die "Print test cancelled."
    cd -- "$APP_DIR"
    runuser -u "$SERVICE_USER" -- env -i HOME="$STATE_DIR" PATH="/usr/bin:/bin" STICKERBOX_ADULT_CALIBRATION=one \
      "$APP_DIR/runtime/bin/node" --import tsx scripts/calibration.ts "$queue" "${queue_record[1]}" "$media" "$dpi" "$width" "$height" "$margin"
    log "Command returned. CUPS acceptance is not physical-output confirmation; inspect and record actual output."
    ;;
  --live-api)
    require_root
    require_tty
    cd -- "$APP_DIR"
    # Check the actual release gate before reading protected credentials.
    runuser -u "$SERVICE_USER" -- "$APP_DIR/runtime/bin/node" --import tsx --input-type=module -e '
      import {getValidatedClassifier} from "./src/safety/outputGate.ts";
      if (!getValidatedClassifier()) {
        console.error("Live test blocked: independent output moderation has not been validated. No token read and no request sent.");
        process.exit(1);
      }
    '
    die "A reviewed live smoke runner must accompany a future validated classifier release."
    ;;
  -h|--help) usage ;;
  *) usage >&2; die "Unknown test action: $action" ;;
esac
