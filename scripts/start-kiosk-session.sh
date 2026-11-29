#!/usr/bin/env bash
set -Eeuo pipefail

[[ "$EUID" != 0 && -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]] ||
  { printf 'A logged-in graphical user is required.\n' >&2; exit 1; }
# Pass display connection data from this session, not the entire environment.
vars=()
for var in DISPLAY WAYLAND_DISPLAY XAUTHORITY XDG_SESSION_TYPE XDG_CURRENT_DESKTOP; do
  [[ -z "${!var:-}" ]] || vars+=("$var")
done
systemctl --user import-environment "${vars[@]}"
exec systemctl --user start ai-stickerbox-kiosk.service
