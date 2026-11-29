#!/usr/bin/env bash
set -Eeuo pipefail
root="$(cd -- "$(dirname -- "$0")/.." && pwd -P)"
cd -- "$root"
# shellcheck source=scripts/common.sh
. scripts/common.sh
if check_app_contract "$root/tests"; then
  die "A directory without a locked package contract was accepted."
fi
for bad in 'https://localhost:3000' 'http://127.0.0.1:3000@invalid.example' 'http://localhost:65536' 'http://localhost:3000/path'; do
  if message="$(STICKERBOX_URL="$bad" bash scripts/kiosk.sh 2>&1)"; then
    die "Invalid kiosk URL was accepted."
  fi
  [[ "$message" == 'Refusing non-local kiosk URL.' ]] || die "URL guard was not reached."
done
if [[ "$(uname -m)" == x86_64 ]]; then
  if message="$(bash scripts/install.sh --preflight --mock --no-hardware --server-only 2>&1)"; then
    die "Deployment preflight accepted unsupported architecture."
  fi
  [[ "$message" == *'PRE-FLIGHT BLOCKED'* ]] || die "Preflight did not report blocked deployment."
fi
