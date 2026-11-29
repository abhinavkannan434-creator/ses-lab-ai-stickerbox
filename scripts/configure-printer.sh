#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
# shellcheck source=scripts/common.sh
. "$SCRIPT_DIR/common.sh"

usage() {
  cat <<'USAGE'
Usage:
  bash scripts/configure-printer.sh --inspect
  sudo bash scripts/configure-printer.sh --create QUEUE_NAME USB_URI CUPS_MODEL_ID
  sudo bash scripts/configure-printer.sh --commission MEDIA DPI WIDTH_MM HEIGHT_MM MARGIN_MM THRESHOLD DITHER DAILY_CAP
  sudo bash scripts/configure-printer.sh --remove-managed

This tool never downloads/installs a driver, guesses a model, changes an
existing queue, selects label media, or prints. The operator must first install
and verify the exact manufacturer-supported driver by a separate approved
process. Queue creation requires an exact URI/model already listed by CUPS.
Commissioning records measured settings only, after calibration. It never
sets PRINT_ENABLED, submits a job, or replaces an existing record.
USAGE
}

[[ $# -ge 1 ]] || { usage >&2; die "Choose an action."; }
action="$1"
case "$action" in
  --inspect)
    [[ $# -eq 1 ]] || die "--inspect accepts no other arguments."
    for tool in lpinfo lpstat; do
      command -v "$tool" >/dev/null 2>&1 || die "$tool is unavailable; CUPS is not installed or accessible."
    done
    printf '%s\n' '--- CUPS device URIs (detection only) ---'
    lpinfo -v
    printf '%s\n' '--- Available CUPS models (not proof of vendor support) ---'
    lpinfo -m
    printf '%s\n' '--- Existing queues/status (not proof of physical output) ---'
    lpstat -t
    ;;
  --create)
    [[ $# -eq 4 ]] || { usage >&2; die "Expected queue name, exact detected URI, and exact installed model ID."; }
    require_root
    require_tty
    queue="$2"
    uri="$3"
    model="$4"
    [[ "$queue" =~ ^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$ ]] || die "Queue name must be 1-32 safe ASCII letters, digits, underscore or hyphen."
    [[ "$uri" != *$'\n'* && "$uri" != *$'\r'* &&
       "$model" != *$'\n'* && "$model" != *$'\r'* ]] || die "URI/model contains a line break."
    for tool in lpinfo lpstat lpadmin; do
      command -v "$tool" >/dev/null 2>&1 || die "$tool is unavailable."
    done
    [[ -r /etc/ai-stickerbox/app.env ]] || die "Run the installer first."
    [[ ! -L /etc/ai-stickerbox &&
       "$(stat -c '%U:%G:%a' /etc/ai-stickerbox)" == "root:$SERVICE_GROUP:750" ]] ||
      die "Configuration directory owner/permissions are unexpected."
    [[ "$uri" == usb://* ]] || die "Only an explicitly detected USB URI is accepted."
    [[ ! -e /etc/ai-stickerbox/printer-queue ]] || die "A managed queue marker already exists; inspect it before changing anything."
    if lpstat -p "$queue" >/dev/null 2>&1; then die "Queue '$queue' already exists; existing queues are never overwritten."; fi
    lpinfo -v | awk -v requested="$uri" '$NF == requested {found=1} END {exit !found}' ||
      die "The exact URI was not reported by lpinfo -v; no queue created."
    lpinfo -m | awk -v requested="$model" '$1 == requested {found=1} END {exit !found}' ||
      die "The exact model ID was not reported by lpinfo -m; no queue created."
    safe_confirm "ADULT" "Confirm this exact printer/URI/model and that the manufacturer driver is already installed and verified. This creates a new CUPS queue; it does not print." ||
      die "Queue configuration cancelled."
    marker=/etc/ai-stickerbox/printer-queue
    marker_new="$marker.new.$$"
    [[ ! -e "$marker_new" && ! -L "$marker_new" ]] ||
      die "A pending queue marker exists; inspect it manually before continuing."
    trap 'rm -f -- "${marker_new:-}"' EXIT
    printf '%s\n%s\n%s\n' "$queue" "$uri" "$model" > "$marker_new"
    chown root:root "$marker_new"
    chmod 0600 "$marker_new"
    lpadmin -p "$queue" -E -v "$uri" -m "$model"
    mv -f "$marker_new" "$marker"
    unset marker_new
    trap - EXIT
    log "Created new queue '$queue'. No label/media calibration or print was performed."
    ;;
  --commission)
    [[ $# -eq 9 ]] || { usage >&2; die "Supply all eight measured commissioning parameters."; }
    require_root
    require_tty
    marker="$ETC_DIR/printer-queue"
    target="$ETC_DIR/printer.json"
    [[ ! -L "$ETC_DIR" && "$(stat -c '%U:%G:%a' "$ETC_DIR")" == "root:$SERVICE_GROUP:750" &&
       -f "$marker" && ! -L "$marker" && "$(stat -c '%U:%a' "$marker")" == "root:600" ]] ||
      die "A protected installer directory and managed CUPS queue marker are required."
    [[ ! -e "$target" && ! -L "$target" ]] || die "A printer record already exists; refusing to overwrite it."
    [[ "$(grep '^PRINT_ENABLED=' "$ETC_DIR/app.env")" == 'PRINT_ENABLED=false' &&
       "$(grep '^AUTO_PRINT=' "$ETC_DIR/app.env")" == 'AUTO_PRINT=false' ]] ||
      die "Disable physical and automatic printing before commissioning."
    systemctl is-active --quiet "$SERVICE_UNIT" && die "Stop $SERVICE_UNIT before commissioning."
    mapfile -t record < "$marker"
    [[ ${#record[@]} == 3 ]] || die "Malformed managed CUPS queue marker."
    cd -- "$APP_DIR"
    shift
    json="$(runuser -u "$SERVICE_USER" -- node --import tsx --input-type=module -e '
      import {parseCommission} from "./src/printing/config.ts";
      const [queue, deviceUri, media, dpi, width, height, margin, threshold, dither, cap] = process.argv.slice(1);
      if (![dpi,width,height,margin,threshold,cap].every(x => /^\d+(\.\d+)?$/.test(x)) ||
          !["true","false"].includes(dither)) process.exit(1);
      console.log(JSON.stringify(parseCommission({commissioned:true,queue,deviceUri,media,
        dpi:+dpi,widthMm:+width,heightMm:+height,marginMm:+margin,threshold:+threshold,
        dither:dither==="true",maxDailyPrints:+cap})));
    ' -- "${record[0]}" "${record[1]}" "$@")" || die "Invalid label geometry, identity, settings or daily limit."
    runuser -u "$SERVICE_USER" -- timeout 10 /usr/bin/python3 -I src/printing/ipp.py ready "${record[0]}" "${record[1]}" "$1" >/dev/null ||
      die "Local CUPS did not confirm the same idle USB queue and exact supported media."
    safe_confirm "COMMISSION" "Confirm the adult observed the calibration label and verified stock, dimensions, DPI, margins and daily cap. This records settings only." ||
      die "Commissioning cancelled."
    umask 077
    pending="$ETC_DIR/.printer.json.new.$$"
    (set -o noclobber; printf '%s\n' "$json" > "$pending") || die "Cannot exclusively create pending record."
    trap 'rm -f -- "$pending"' EXIT
    chown "root:$SERVICE_GROUP" "$pending"
    chmod 0640 "$pending"
    ln -T -- "$pending" "$target" || die "Cannot publish protected record without overwrite."
    log "Recorded settings in $target. Physical printing remains disabled."
    ;;
  --remove-managed)
    [[ $# -eq 1 ]] || die "--remove-managed accepts no other arguments."
    require_root
    require_tty
    marker=/etc/ai-stickerbox/printer-queue
    [[ ! -e "$ETC_DIR/printer.json" && ! -L "$ETC_DIR/printer.json" ]] ||
      die "Disable printing, stop the service and retire its commissioning record before removing the managed queue."
    [[ -f "$marker" && ! -L "$marker" ]] || die "No managed queue marker exists."
    [[ "$(stat -c '%U:%a' "$marker")" == "root:600" ]] || die "Managed queue marker permissions/owner are unexpected."
    mapfile -t marker_values < "$marker"
    [[ "${#marker_values[@]}" -eq 3 ]] || die "Managed queue marker is malformed."
    queue="${marker_values[0]}"
    uri="${marker_values[1]}"
    [[ "$queue" =~ ^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$ ]] || die "Managed queue marker is malformed."
    for tool in lpadmin lpstat; do
      command -v "$tool" >/dev/null 2>&1 || die "$tool is unavailable."
    done
    lpstat -v "$queue" | awk -v requested="$uri" '$NF == requested {found=1} END {exit !found}' ||
      die "Queue device URI differs from the managed marker; inspect manually and do not remove it."
    pending_jobs="$(lpstat -o "$queue" 2>/dev/null || true)"
    if [[ -n "$pending_jobs" ]]; then
      die "Queue has pending jobs; manage them explicitly before removing the queue."
    fi
    safe_confirm "REMOVE" "Remove only the marked queue '$queue'. No job or other queue will be changed." ||
      die "Queue removal cancelled."
    lpadmin -x "$queue"
    rm -f -- "$marker"
    log "Removed managed queue '$queue'; no other queues were touched."
    ;;
  -h|--help) usage ;;
  *) usage >&2; die "Unknown action: $action" ;;
esac
