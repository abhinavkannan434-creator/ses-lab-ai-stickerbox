#!/usr/bin/env bash
set -Eeuo pipefail

readonly APP_DIR="/opt/ai-stickerbox"
readonly ETC_DIR="/etc/ai-stickerbox"
readonly STATE_DIR="/var/lib/ai-stickerbox"
readonly SERVICE_USER="ai-stickerbox"
readonly SERVICE_GROUP="ai-stickerbox"
readonly SERVICE_UNIT="ai-stickerbox.service"
readonly SYSTEM_UNIT_PATH="/etc/systemd/system/ai-stickerbox.service"
readonly USER_UNIT_PATH="/usr/lib/systemd/user/ai-stickerbox-kiosk.service"
: "$APP_DIR" "$ETC_DIR" "$STATE_DIR" "$SERVICE_UNIT" "$SYSTEM_UNIT_PATH" "$USER_UNIT_PATH"
if [[ -d "$APP_DIR/runtime/bin" ]]; then
  export PATH="$APP_DIR/runtime/bin:$PATH"
fi

log() { printf '[ai-stickerbox] %s\n' "$*"; }
warn() { printf '[ai-stickerbox] WARNING: %s\n' "$*" >&2; }
die() { printf '[ai-stickerbox] ERROR: %s\n' "$*" >&2; exit 1; }

require_root() {
  [[ "${EUID:-$(id -u)}" -eq 0 ]] || die "Run this command with sudo/root privileges."
}

require_tty() {
  [[ -r /dev/tty && -w /dev/tty ]] || die "An interactive local terminal is required; credentials and approvals are never accepted as arguments."
}

is_debian_family() {
  [[ -r /etc/os-release ]] || return 1
  # shellcheck disable=SC1091
  . /etc/os-release
  [[ ( "${ID:-}" == "debian" || "${ID:-}" == "raspbian" ) &&
     "$(uname -m)" == "aarch64" ]]
}

check_node_runtime() {
  command -v node >/dev/null 2>&1 || { warn "Node.js is not installed."; return 1; }
  command -v corepack >/dev/null 2>&1 || { warn "Install a supported system Corepack for the pinned pnpm."; return 1; }
  node -e 'process.exit(process.versions.node.split(".")[0] === "22" ? 0 : 1)' ||
    { warn "System Node.js 22.x is required (matching package.json)."; return 1; }
}

check_install_tools() {
  local tool
  for tool in df awk tar find stat cmp sha256sum flock systemctl runuser useradd groupadd getent install chown chmod apt-get apt-cache dpkg-query; do
    command -v "$tool" >/dev/null 2>&1 ||
      { warn "Required deployment utility '$tool' is unavailable."; return 1; }
  done
}

check_disk_space() {
  local available_kb
  available_kb="$(df -Pk /opt 2>/dev/null | awk 'NR==2 {print $4}')"
  if [[ ! "$available_kb" =~ ^[0-9]+$ ]] || (( available_kb < 3145728 )); then
    warn "At least 3 GiB free under /opt is required for runtime, build and rollback."; return 1
  fi
}

source_root() {
  local script_dir
  script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[1]}")" && pwd -P)"
  cd -- "$script_dir/.." && pwd -P
}

check_app_contract() {
  local root="$1"
  [[ -f "$root/package.json" ]] || { warn "package.json is absent; the application is not present in this checkout."; return 1; }
  [[ -s "$root/pnpm-lock.yaml" ]] || { warn "pnpm-lock.yaml is absent or empty; refusing an unpinned dependency install."; return 1; }
  command -v node >/dev/null 2>&1 || { warn "Cannot inspect package.json without Node.js."; return 1; }
  node -e '
    const p = require(process.argv[1]);
    const s = p.scripts || {};
    if (!/^pnpm@\d+\.\d+\.\d+$/.test(p.packageManager || "") ||
        !["lint", "typecheck", "build", "test", "test:e2e", "start", "smoke"].every(k => typeof s[k] === "string" && s[k].trim())) {
      console.error("package.json must pin packageManager to pnpm and define build, start, and offline smoke scripts.");
      process.exit(1);
    }
  ' "$root/package.json" || { warn "The application must pin pnpm and define build, start, and offline smoke scripts."; return 1; }
}

require_service_identity() {
  getent group "$SERVICE_GROUP" >/dev/null 2>&1 ||
    groupadd --system "$SERVICE_GROUP"
  if ! getent passwd "$SERVICE_USER" >/dev/null 2>&1; then
    useradd --system --gid "$SERVICE_GROUP" --home-dir "$STATE_DIR" \
      --no-create-home --shell /usr/sbin/nologin "$SERVICE_USER"
  fi
  [[ "$(id -gn "$SERVICE_USER")" == "$SERVICE_GROUP" ]] ||
    die "Existing service user '$SERVICE_USER' has an unexpected primary group; inspect it manually."
  local uid shell home groups members
  uid="$(id -u "$SERVICE_USER")"
  home="$(getent passwd "$SERVICE_USER" | cut -d: -f6)"
  shell="$(getent passwd "$SERVICE_USER" | cut -d: -f7)"
  groups="$(id -nG "$SERVICE_USER")"
  members="$(getent group "$SERVICE_GROUP" | cut -d: -f4)"
  [[ "$uid" -ne 0 && "$home" == "$STATE_DIR" && "$shell" == "/usr/sbin/nologin" &&
     "$groups" == "$SERVICE_GROUP" && -z "$members" ]] ||
    die "Existing service identity is not a dedicated non-login account with only its private group; inspect it manually."
}

valid_secret() {
  local value="$1"
  [[ "$value" =~ ^[A-Za-z0-9._~+/=-]+$ ]]
}

valid_model_id() {
  local value="$1"
  [[ "$value" =~ ^[@A-Za-z0-9._/-]+$ ]]
}

verify_unit_ownership() {
  local marker="$ETC_DIR/systemd.sha256" expected_system expected_user
  local -a hashes=()
  [[ ! -L "$SYSTEM_UNIT_PATH" && ! -L "$USER_UNIT_PATH" ]] ||
    die "Refusing symlinked systemd unit paths."
  if [[ ! -e "$marker" ]]; then
    [[ ! -e "$SYSTEM_UNIT_PATH" && ! -e "$USER_UNIT_PATH" ]] ||
      die "A systemd unit with this name already exists without an installer ownership record; inspect it manually."
    return 0
  fi
  [[ -f "$marker" && ! -L "$marker" &&
     "$(stat -c '%U:%a' "$marker")" == "root:600" ]] ||
    die "Systemd ownership record is invalid; inspect it manually."
  mapfile -t hashes < "$marker"
  [[ "${#hashes[@]}" -eq 2 ]] || die "Systemd ownership record is malformed."
  expected_system="${hashes[0]}"
  expected_user="${hashes[1]}"
  if [[ -e "$SYSTEM_UNIT_PATH" ]]; then
    [[ "$(sha256sum "$SYSTEM_UNIT_PATH" | awk '{print $1}')" == "$expected_system" ]] ||
      die "System service unit differs from the installer's recorded version; refusing to overwrite/remove it."
  fi
  if [[ -e "$USER_UNIT_PATH" ]]; then
    [[ "$(sha256sum "$USER_UNIT_PATH" | awk '{print $1}')" == "$expected_user" ]] ||
      die "Kiosk user unit differs from the installer's recorded version; refusing to overwrite/remove it."
  fi
}

systemd_quote() {
  printf '"%s"' "$1"
}

safe_confirm() {
  local expected="$1" prompt="$2" reply=""
  printf '%s\nType %s to continue: ' "$prompt" "$expected" > /dev/tty
  IFS= read -r reply < /dev/tty || return 1
  [[ "$reply" == "$expected" ]]
}
