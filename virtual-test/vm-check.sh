#!/usr/bin/env bash
# This deliberately modifies only a fresh disposable Debian ARM64 virtual machine.
set -Eeuo pipefail
[[ $# == 0 ]] || { echo 'Usage: sudo bash virtual-test/vm-check.sh'; exit 2; }
[[ $EUID == 0 ]] || { echo 'Root required inside disposable VM only.'; exit 2; }
[[ $(uname -m) == aarch64 ]] || { echo 'BLOCKED: ARM64 guest required.'; exit 2; }
systemd-detect-virt --vm --quiet || { echo 'BLOCKED: not a detected full VM; do not run on the real Pi.'; exit 2; }
[[ $(ps -p 1 -o comm=) == systemd ]] || { echo 'BLOCKED: systemd PID 1 required.'; exit 2; }
. /etc/os-release
[[ ${ID:-} == debian || ${ID:-} == raspbian ]] || { echo 'BLOCKED: Debian family only.'; exit 2; }
for path in /opt/ai-stickerbox /opt/ai-stickerbox.previous /etc/ai-stickerbox /var/lib/ai-stickerbox; do
  [[ ! -e "$path" && ! -L "$path" ]] || { echo "BLOCKED: existing managed state at $path. Use a fresh VM."; exit 2; }
done
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$root"
owner=$(stat -c %U "$root")
git_cmd=(git -C "$root")
if [[ $owner != root ]]; then git_cmd=(runuser -u "$owner" -- git -C "$root"); fi
[[ -z $("${git_cmd[@]}" status --porcelain --untracked-files=all) ]] || { echo 'Commit the overlay first; update requires a clean checkout.'; exit 2; }
[[ -t 0 ]] || { echo 'Interactive confirmation required.'; exit 2; }
read -r -p 'This installs software and modifies system services inside this disposable VM. Type DISPOSABLE-ARM64-VM: ' answer
[[ $answer == DISPOSABLE-ARM64-VM ]] || exit 2
out=$(mktemp -d /tmp/stickerbox-vm-results.XXXXXXXX)
echo "VM evidence: $out"
exec > >(tee "$out/vm.log") 2>&1
printf 'Guest: '; uname -a
cat /etc/os-release
"${git_cmd[@]}" rev-parse HEAD
health() {
  systemctl is-active --quiet ai-stickerbox.service || return 1
  local port
  port=$(sed -n 's/^PORT=//p' /etc/ai-stickerbox/app.env) || return 1
  [[ $port =~ ^[1-9][0-9]{0,4}$ ]] && (( port <= 65535 )) || return 1
  python3 - "$port" <<'PY'
import json,sys,urllib.request
with urllib.request.urlopen(f'http://127.0.0.1:{sys.argv[1]}/api/health',timeout=5) as r: h=json.load(r)
assert h['imageProvider']=='mock' and h['liveProviders']=='disabled' and h['printing']['physicalOutput'] is False
assert h['asr']['available'] is True, 'Provisioned ASR not reported available'
print('PASS: local mock health with configured ASR')
PY
}
bash scripts/install.sh --preflight --mock --no-hardware --server-only
bash scripts/install.sh --mock --no-hardware --server-only
health
systemctl restart ai-stickerbox.service
for _ in {1..15}; do if health; then break; fi; sleep 1; done
health
bash scripts/install.sh --mock --no-hardware --server-only
health
bash scripts/update.sh
health
bash scripts/doctor.sh
printf 'PASS: fresh/repeat/update/restart health in disposable ARM64 systemd VM.\n'
printf 'Uninstall test requires the existing interactive confirmation. Run now? [y/N] '
read -r answer
if [[ $answer == y || $answer == Y ]]; then
  bash scripts/uninstall.sh
  [[ ! -e /opt/ai-stickerbox && -d /etc/ai-stickerbox && -d /var/lib/ai-stickerbox ]]
  if systemctl is-active --quiet ai-stickerbox.service; then echo 'FAIL: service still running'; exit 1; fi
  echo 'PASS: uninstall removed app, retained config/state; service inactive.'
else
  echo 'NOT RUN: uninstall test.'
fi
printf 'Physical hardware, GUI kiosk startup, live APIs and child safety remain NOT TESTED.\n'
