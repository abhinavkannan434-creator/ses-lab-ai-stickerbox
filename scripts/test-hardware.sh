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
    check_app_contract "$APP_DIR" || die "Installed application contract is unavailable."
    node -e 'const p=require(process.argv[1]); process.exit(p.scripts?.["hardware:audio-test"] ? 0 : 1)' "$APP_DIR/package.json" ||
      die "No hardware:audio-test application command exists; no recording was started."
    corepack pnpm --dir "$APP_DIR" run hardware:audio-test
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
    check_app_contract "$APP_DIR" || die "Installed application contract is unavailable."
    node -e 'const p=require(process.argv[1]); process.exit(p.scripts?.["hardware:print-test"] ? 0 : 1)' "$APP_DIR/package.json" ||
      die "No hardware:print-test application command exists; no print was sent."
    safe_confirm "ADULT" "Adult only: confirm printer/stock, hot-head and moving-feed hazards, paper area clear, and one test label is acceptable." ||
      die "Print test cancelled."
    safe_confirm "PRINT-ONE" "The application must use its validated calibration pattern, never a user prompt. Confirm at most one label." ||
      die "Print test cancelled."
    runuser -u "$SERVICE_USER" -- env HOME="$STATE_DIR" PRINT_ENABLED=true \
      AUTO_PRINT=false CLOUD_ENABLED=false PRINT_QUEUE="$queue" MAX_DAILY_PRINTS=1 \
      corepack pnpm --dir "$APP_DIR" run hardware:print-test
    log "Command returned. CUPS acceptance is not physical-output confirmation; inspect and record actual output."
    ;;
  --live-api)
    require_root
    require_tty
    [[ ! -L "$ETC_DIR" && "$(stat -c '%U:%G:%a' "$ETC_DIR")" == "root:$SERVICE_GROUP:750" ]] ||
      die "Configuration directory owner/permissions are unexpected."
    [[ ! -L "$ETC_DIR/app.env" &&
       "$(stat -c '%U:%a' "$ETC_DIR/app.env")" == "root:644" ]] ||
      die "Application configuration owner/permissions are unexpected."
    [[ -r "$ETC_DIR/provider.env" ]] || die "No protected provider credential is configured."
    [[ -r "$ETC_DIR/app.env" ]] || die "Application settings are absent."
    [[ ! -L "$ETC_DIR/provider.env" ]] || die "Refusing a symlinked credential file."
    [[ "$(stat -c '%U:%a' "$ETC_DIR/provider.env")" == "root:600" ]] ||
      die "Credential file must be root-owned mode 0600."
    provider="$(sed -n 's/^IMAGE_PROVIDER=//p' "$ETC_DIR/app.env" | head -n 1)"
    model_id="$(sed -n 's/^IMAGE_MODEL=//p' "$ETC_DIR/app.env" | head -n 1)"
    [[ "$provider" == "modelscope" || "$provider" == "cloudflare" ]] ||
      die "A live provider is not selected."
    valid_model_id "$model_id" || die "A selected exact provider model ID is required."
    credential_values="$(python3 - "$ETC_DIR/provider.env" "$provider" <<'PY'
import re, sys

path, provider = sys.argv[1:]
expected = {
    "modelscope": {"MODELSCOPE_API_TOKEN"},
    "cloudflare": {"CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"},
}[provider]
values = {}
selected = None
for line in open(path, encoding="utf-8"):
    line = line.rstrip("\n")
    if not line:
        continue
    if line.startswith("IMAGE_PROVIDER="):
        if selected is not None or line != f"IMAGE_PROVIDER={provider}":
            print("Credential file provider does not match settings.", file=sys.stderr)
            sys.exit(1)
        selected = provider
        continue
    match = re.fullmatch(r'([A-Z_]+)="([A-Za-z0-9._~+/=-]+)"', line)
    if match is None or match.group(1) not in expected or match.group(1) in values:
        print("Credential file format is invalid.", file=sys.stderr)
        sys.exit(1)
    values[match.group(1)] = match.group(2)
if selected != provider or set(values) != expected:
    print("Required provider credential is missing.", file=sys.stderr)
    sys.exit(1)
for key in ("MODELSCOPE_API_TOKEN", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"):
    if key in expected:
        print(values[key])
PY
)" || die "Protected credential file is invalid."
    mapfile -t credential_array <<< "$credential_values"
    if [[ "$provider" == "modelscope" ]]; then
      MODELSCOPE_API_TOKEN="${credential_array[0]}"
      CLOUDFLARE_API_TOKEN=""
      CLOUDFLARE_ACCOUNT_ID=""
    else
      CLOUDFLARE_API_TOKEN="${credential_array[0]}"
      CLOUDFLARE_ACCOUNT_ID="${credential_array[1]}"
      MODELSCOPE_API_TOKEN=""
    fi
    check_app_contract "$APP_DIR" || die "Installed application contract is unavailable."
    node -e 'const p=require(process.argv[1]); process.exit(p.scripts?.["live:smoke-test"] ? 0 : 1)' "$APP_DIR/package.json" ||
      die "No live:smoke-test application command exists; no request was sent."
    safe_confirm "ADULT" "Only synthetic, nonpersonal prompt; confirm adult supervision, institutional approval, documented free quota/terms, and no billing activation." ||
      die "Live test cancelled."
    safe_confirm "SAFETY-REVIEWED" "Confirm input/output moderation has been independently reviewed and is fail-closed; provider features alone are not this gate." ||
      die "Live test cancelled."
    safe_confirm "ONE-CALL" "Authorize exactly one live provider request. It can incur cost if your account is not free; verify your account first." ||
      die "Live test cancelled."
    {
      printf 'export HOME=%q\n' "$STATE_DIR"
      printf 'export IMAGE_PROVIDER=%q IMAGE_MODEL=%q CLOUD_ENABLED=true ALLOW_PAID_APIS=false\n' "$provider" "$model_id"
      printf 'export PRINT_ENABLED=false AUTO_PRINT=false MAX_DAILY_REQUESTS=1 MAX_DAILY_PRINTS=0\n'
      printf 'export MODELSCOPE_API_TOKEN=%q CLOUDFLARE_API_TOKEN=%q CLOUDFLARE_ACCOUNT_ID=%q\n' \
        "$MODELSCOPE_API_TOKEN" "$CLOUDFLARE_API_TOKEN" "$CLOUDFLARE_ACCOUNT_ID"
      printf 'exec corepack pnpm --dir %q run live:smoke-test\n' "$APP_DIR"
    } | runuser --login --user "$SERVICE_USER" -- bash --noprofile --norc -s
    ;;
  -h|--help) usage ;;
  *) usage >&2; die "Unknown test action: $action" ;;
esac
