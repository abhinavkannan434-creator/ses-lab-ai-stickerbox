#!/usr/bin/env bash
set -Eeuo pipefail

[[ "$EUID" != 0 ]] || { printf 'Run as the intended desktop user, never with sudo.\n' >&2; exit 1; }
source_file=/opt/ai-stickerbox/systemd/ai-stickerbox-kiosk.desktop
dir="${XDG_CONFIG_HOME:-$HOME/.config}/autostart"
entry="$dir/ai-stickerbox-kiosk.desktop"
if [[ "${1:-}" == "--disable" && $# == 1 ]]; then
  if [[ -L "$entry" && "$(readlink "$entry")" == "$source_file" ]]; then rm -- "$entry"; fi
  systemctl --user disable --now ai-stickerbox-kiosk.service
  exit
fi
[[ $# == 0 ]] || { printf 'Usage: bash scripts/enable-kiosk.sh [--disable]\n' >&2; exit 2; }
[[ -r "$source_file" && -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]] ||
  { printf 'Install first, then run in the actual desktop session.\n' >&2; exit 1; }
mkdir -p -- "$dir"
if [[ ! -L "$entry" || "$(readlink "$entry")" != "$source_file" ]]; then
  ln -s -- "$source_file" "$entry" || { printf 'Refusing to overwrite an existing desktop entry.\n' >&2; exit 1; }
fi
systemctl --user daemon-reload
exec /opt/ai-stickerbox/scripts/start-kiosk-session.sh
