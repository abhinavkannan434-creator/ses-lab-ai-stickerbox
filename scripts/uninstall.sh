#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
# shellcheck source=scripts/common.sh
. "$SCRIPT_DIR/common.sh"

[[ $# -eq 0 ]] || die "No arguments are accepted."
require_root
require_tty
[[ ! -L "$APP_DIR" && ! -L "$ETC_DIR" && ! -L "$STATE_DIR" ]] ||
  die "Refusing symlinked managed paths."
if [[ -d "$APP_DIR" ]]; then
  [[ -f "$ETC_DIR/install-owner" && ! -L "$ETC_DIR/install-owner" &&
     "$(stat -c '%U:%a' "$ETC_DIR/install-owner")" == "root:600" &&
     "$(cat "$ETC_DIR/install-owner")" == "ai-stickerbox-managed-app-v1" &&
     -f "$APP_DIR/.ai-stickerbox-managed" && ! -L "$APP_DIR/.ai-stickerbox-managed" &&
     "$(cat "$APP_DIR/.ai-stickerbox-managed")" == "ai-stickerbox-managed-app-v1" ]] ||
    die "Installed-app ownership record is absent/invalid; refusing to remove this directory."
fi
[[ ! -e "$APP_DIR" || -d "$APP_DIR" ]] || die "Installed application path is not a directory; refusing removal."
verify_unit_ownership
safe_confirm "UNINSTALL" "First stop/disable the kiosk in every logged-in desktop user's session. Remove app code/system service; preserve settings, credentials, data and CUPS queues." ||
  die "Uninstall cancelled."
systemctl disable --now "$SERVICE_UNIT" 2>/dev/null || true
rm -f -- "$SYSTEM_UNIT_PATH" "$USER_UNIT_PATH" "$ETC_DIR/systemd.sha256"
systemctl daemon-reload
rm -rf -- "$APP_DIR"
rm -f -- "$ETC_DIR/install-owner"
log "Application code and service removed. Configuration, credentials, state, logs, CUPS queues, and service account are preserved."
printf 'To remove retained configuration/state later, first make a verified backup, then remove %s and %s manually as root.\n' "$ETC_DIR" "$STATE_DIR"
