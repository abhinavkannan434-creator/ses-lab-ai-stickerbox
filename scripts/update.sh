#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
# shellcheck source=scripts/common.sh
. "$SCRIPT_DIR/common.sh"

[[ $# -eq 0 ]] || die "No arguments are accepted."
require_root
[[ -d "$APP_DIR" ]] || die "Application is not installed."
root="$(source_root)"
[[ "$root" != "$APP_DIR" ]] || die "Run update from the checked-out source tree, not the installed copy."
command -v git >/dev/null 2>&1 || die "Git is required to verify the local source checkout."
checkout_owner="$(stat -c '%U' "$root")"
if [[ "$checkout_owner" == "root" ]]; then
  git_cmd=(git -C "$root")
else
  getent passwd "$checkout_owner" >/dev/null 2>&1 ||
    die "Cannot map local checkout owner to an account."
  git_cmd=(runuser --user "$checkout_owner" -- git -C "$root")
fi
[[ "$("${git_cmd[@]}" rev-parse --show-toplevel 2>/dev/null)" == "$root" ]] ||
  die "Update requires a local Git checkout. This script will not fetch or pull from an unverified remote."
if [[ -n "$("${git_cmd[@]}" status --porcelain --untracked-files=all)" ]]; then
  die "Source checkout has local changes. Preserve/review them, then rerun."
fi
log "Updating from the current local checkout only. No remote fetch, provider call, hardware test, or configuration overwrite."
exec bash "$SCRIPT_DIR/install.sh" --no-hardware --server-only
