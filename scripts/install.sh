#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
# shellcheck source=scripts/common.sh
. "$SCRIPT_DIR/common.sh"

usage() {
  cat <<'USAGE'
Usage: sudo bash scripts/install.sh [--preflight] [--mock] [--no-hardware] [--server-only]

Default installation is local-only and starts in mock-image mode. No printer,
microphone, provider credentials, API calls, OS upgrades, or driver installs
are performed. Missing OS packages are installed from the configured apt sources.
--preflight is read-only. --no-hardware skips CUPS/USB/audio utilities;
--server-only skips Chromium. Neither option probes devices or enables autologin.
USAGE
}

preflight=false
mock=false
no_hardware=false
server_only=false
for arg in "$@"; do
  case "$arg" in
    --preflight) preflight=true ;;
    --mock) mock=true ;;
    --no-hardware) no_hardware=true ;;
    --server-only) server_only=true ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; die "Unknown option: $arg" ;;
  esac
done

root="$(source_root)"
status=0
is_debian_family || { warn "Supported deployment target is Debian/Raspberry Pi OS on aarch64; current OS/architecture is not confirmed supported."; status=1; }
check_install_tools || status=1
check_disk_space || status=1
[[ -s "$root/pnpm-lock.yaml" ]] || { warn "Missing genuine pnpm-lock.yaml; refusing installation."; status=1; }
if command -v node >/dev/null; then
  check_app_contract "$root" || status=1
fi
# Resolve prerequisites before modifying packages, accounts, or services. Do not
# add repositories, replace a site's runtime, or download a portable toolchain.
packages=(ca-certificates curl python3)
if command -v ip >/dev/null 2>&1; then
  if ! ip route show default | grep -q '^default' && ! ip -6 route show default | grep -q '^default'; then
    warn "No default route detected. Provisioning needs approved package caches or network; no external connectivity probe performed."
  fi
else
  warn "Cannot inspect routes without iproute2; package reachability is untested."
fi
if ! command -v node >/dev/null; then
  candidate="$(LC_ALL=C apt-cache policy nodejs 2>/dev/null | awk '/Candidate:/ { print $2 }')" || candidate=""
  [[ "${candidate#*:}" == 22.* ]] || { warn "Provision approved system Node.js 22.x; apt has no compatible candidate."; status=1; }
  packages+=(nodejs)
elif ! node -e 'process.exit(process.versions.node.split(".")[0] === "22" ? 0 : 1)'; then
  warn "Existing Node is unsupported; provision approved system Node.js 22.x first."
  status=1
fi
command -v corepack >/dev/null || packages+=(node-corepack)
[[ "$no_hardware" == true ]] || packages+=(cups cups-client python3-cups usbutils alsa-utils ffmpeg)
if [[ "$server_only" != true ]] && ! command -v chromium >/dev/null && ! command -v chromium-browser >/dev/null; then
  packages+=(chromium)
fi
missing=()
for pkg in "${packages[@]}"; do
  [[ "$(dpkg-query -W -f='${db:Status-Status}' "$pkg" 2>/dev/null || true)" == installed ]] || missing+=("$pkg")
done
if ((${#missing[@]})); then
  log "Missing OS packages: ${missing[*]}"
  LC_ALL=C apt-get -s --no-remove --no-install-recommends install "${missing[@]}" >/dev/null ||
    { warn "Cannot resolve prerequisites. Check approved repository metadata (sudo apt-get update) or provision prerequisites manually."; status=1; }
fi
if [[ "$(uname -s)" != "Linux" ]]; then
  warn "Install only runs on Linux; preflight may be used on another host to inspect source completeness."
  status=1
fi

if [[ "$preflight" == true ]]; then
  if [[ "$status" -eq 0 ]]; then
    log "PRE-FLIGHT PASS: prerequisites present or apt-resolvable; frozen install and application checks have not run. No changes were made."
  else
    log "PRE-FLIGHT BLOCKED: see the warnings above. No changes were made."
  fi
  exit "$status"
fi

[[ "$status" -eq 0 ]] || die "Preflight failed. Resolve the listed prerequisites; no installation changes were made."
require_root
if ((${#missing[@]})); then
  DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends --no-remove "${missing[@]}" ||
    die "OS dependency installation failed; check configured repositories and network."
fi
check_node_runtime && check_app_contract "$root" || die "Runtime or package contract is still unavailable."
[[ -r /etc/os-release ]] || die "Cannot identify the operating system."
# shellcheck disable=SC1091
. /etc/os-release
[[ ( "${ID:-}" == "raspbian" || "${ID:-}" == "debian" ) && "$(uname -m)" == "aarch64" ]] ||
  die "Install is limited to Raspberry Pi OS or Debian aarch64. This is not a hardware validation."

for managed_path in "$APP_DIR" "$ETC_DIR" "$STATE_DIR"; do
  [[ ! -L "$managed_path" ]] || die "Refusing symlinked managed path: $managed_path"
done
case "$root/" in
  "$APP_DIR/"*) die "Source checkout must not be inside the installed application directory." ;;
esac
if [[ -d "$APP_DIR" ]]; then
  existing_entry="$(find "$APP_DIR" -mindepth 1 -maxdepth 1 -print -quit)"
  if [[ -n "$existing_entry" ]]; then
    [[ -f "$ETC_DIR/install-owner" && ! -L "$ETC_DIR/install-owner" ]] ||
      die "Refusing to replace non-empty $APP_DIR without this installer's ownership marker."
    [[ "$(cat "$ETC_DIR/install-owner")" == "ai-stickerbox-managed-app-v1" ]] ||
      die "Installed-app ownership marker is invalid; inspect the directory manually."
  fi
fi
require_service_identity
install -d -o root -g root -m 0755 "$APP_DIR"
install -d -o "$SERVICE_USER" -g "$SERVICE_GROUP" -m 0700 "$STATE_DIR"
install -d -o root -g "$SERVICE_GROUP" -m 0750 "$ETC_DIR"
[[ ! -L "$ETC_DIR/models" ]] || die "Refusing a symlinked ASR model directory."
install -d -o root -g "$SERVICE_GROUP" -m 0750 "$ETC_DIR/models"
[[ "$(stat -c '%U:%G:%a' "$ETC_DIR")" == "root:$SERVICE_GROUP:750" ]] ||
  die "Configuration directory owner/permissions are unexpected; inspect it manually."

[[ ! -L "$ETC_DIR/install-owner" ]] || die "Refusing a symlinked install ownership marker."
if [[ -e "$ETC_DIR/install-owner" ]]; then
  [[ -f "$ETC_DIR/install-owner" && ! -L "$ETC_DIR/install-owner" &&
     "$(stat -c '%U:%a' "$ETC_DIR/install-owner")" == "root:600" &&
     "$(cat "$ETC_DIR/install-owner")" == "ai-stickerbox-managed-app-v1" ]] ||
    die "Installed-app ownership marker is invalid; inspect it manually."
else
  printf '%s\n' "ai-stickerbox-managed-app-v1" > "$ETC_DIR/install-owner"
  chown root:root "$ETC_DIR/install-owner"
  chmod 0600 "$ETC_DIR/install-owner"
fi
verify_unit_ownership
[[ ! -L "$ETC_DIR/app.env" && ! -L "$ETC_DIR/provider.env" ]] ||
  die "Refusing symlinked configuration files."
if [[ ! -e "$ETC_DIR/app.env" ]]; then
  install -o root -g root -m 0644 "$root/config/default.env" "$ETC_DIR/app.env"
fi
if [[ ! -e "$ETC_DIR/provider.env" ]]; then
  install -o root -g root -m 0600 /dev/null "$ETC_DIR/provider.env"
fi
[[ "$(stat -c '%U:%a' "$ETC_DIR/provider.env")" == "root:600" ]] ||
  die "Existing provider.env must be root-owned mode 0600; inspect and protect it manually."
[[ "$(stat -c '%U:%a' "$ETC_DIR/app.env")" == "root:644" ]] ||
  die "Existing app.env must be root-owned mode 0644; inspect and protect it manually."
port="$(sed -n 's/^PORT=//p' "$ETC_DIR/app.env")"
[[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] && (( port <= 65535 )) ||
  die "Invalid PORT in app.env; set one explicit TCP port before deploying."

# Keep the last working build running until the new locked build passes smoke.
stage="${APP_DIR}.building.$$"
previous="${APP_DIR}.previous"
[[ ! -e "$previous" && ! -L "$previous" ]] ||
  die "A previous deployment remains at $previous; inspect and recover it before retrying."
mkdir -m 0750 -- "$stage" || die "Cannot exclusively create build directory."
trap 'rm -rf -- "$stage"' EXIT
printf '%s\n' "ai-stickerbox-managed-app-v1" > "$stage/.ai-stickerbox-managed"
tar -C "$root" \
  --exclude='.env' --exclude='.env.*' --exclude='.npmrc*' --exclude='*.key' \
  --exclude='*.pem' --exclude='provider.env' --exclude='admin-pin' \
  -cf - src assets scripts config systemd package.json pnpm-workspace.yaml \
  pnpm-lock.yaml tsconfig.json vite.config.ts | tar -C "$stage" --no-same-owner -xf -

chown -R "$SERVICE_USER:$SERVICE_GROUP" "$stage"
(
  cd -- "$stage"
  runuser -u "$SERVICE_USER" -- env HOME="$STATE_DIR" corepack pnpm install --prod=false --frozen-lockfile
  runuser -u "$SERVICE_USER" -- env HOME="$STATE_DIR" corepack pnpm run build
)
(
  cd -- "$root"
  for asset in src/printing/ipp.py src/imaging/masters/*.gray.gz; do
    [[ -f "$asset" && ! -L "$asset" && ! -L "$stage/$asset" ]] && cmp -s -- "$asset" "$stage/$asset" ||
      die "Required print asset missing or changed during staging."
  done
)

if [[ "$mock" == true ]]; then
  for setting in IMAGE_PROVIDER CLOUD_ENABLED ALLOW_PAID_APIS PRINT_ENABLED AUTO_PRINT HISTORY_ENABLED; do
    case "$setting" in
      IMAGE_PROVIDER) value="mock" ;;
      *) value="false" ;;
    esac
    if grep -q "^${setting}=" "$ETC_DIR/app.env"; then
      sed -i "s/^${setting}=.*/${setting}=${value}/" "$ETC_DIR/app.env"
    else
      printf '%s=%s\n' "$setting" "$value" >> "$ETC_DIR/app.env"
    fi
  done
  chown root:root "$ETC_DIR/app.env"
  chmod 0644 "$ETC_DIR/app.env"
fi

(
  cd -- "$stage"
  runuser -u "$SERVICE_USER" -- env HOME="$STATE_DIR" \
  IMAGE_PROVIDER=mock CLOUD_ENABLED=false ALLOW_PAID_APIS=false \
  PRINT_ENABLED=false AUTO_PRINT=false HISTORY_ENABLED=false \
  corepack pnpm run smoke
)

[[ -f "$stage/.ai-stickerbox-managed" && ! -L "$stage/.ai-stickerbox-managed" &&
   "$(cat "$stage/.ai-stickerbox-managed")" == "ai-stickerbox-managed-app-v1" ]] ||
  die "Application build removed the install marker; refusing to enable service."
chown -R root:root "$stage"
[[ ! -L "$stage/config" && ! -e "$stage/config/kiosk-port" && ! -L "$stage/config/kiosk-port" ]] ||
  die "Unexpected staged kiosk port file."
printf '%s\n' "$port" > "$stage/config/kiosk-port"
chmod 0644 "$stage/config/kiosk-port"
find "$stage" -type d -exec chmod 0755 {} +
find "$stage" -type f -exec chmod go-w {} +
if [[ -d "$stage/scripts" ]]; then
  find "$stage/scripts" -maxdepth 1 -type f -name '*.sh' -exec chmod 0755 {} +
fi
systemctl stop "$SERVICE_UNIT" 2>/dev/null || ! systemctl is-active --quiet "$SERVICE_UNIT" || die "Cannot stop existing service."
mv -T -- "$APP_DIR" "$previous"
mv -T -- "$stage" "$APP_DIR" || { mv -T -- "$previous" "$APP_DIR"; die "Cannot activate staged build."; }
install -o root -g root -m 0644 "$root/systemd/ai-stickerbox.service" "$SYSTEM_UNIT_PATH"
install -d -o root -g root -m 0755 /usr/lib/systemd/user
install -o root -g root -m 0644 "$root/systemd/ai-stickerbox-kiosk.service" "$USER_UNIT_PATH"
{
  sha256sum "$SYSTEM_UNIT_PATH" | awk '{print $1}'
  sha256sum "$USER_UNIT_PATH" | awk '{print $1}'
} > "$ETC_DIR/systemd.sha256.new.$$"
chown root:root "$ETC_DIR/systemd.sha256.new.$$"
chmod 0600 "$ETC_DIR/systemd.sha256.new.$$"
mv -f "$ETC_DIR/systemd.sha256.new.$$" "$ETC_DIR/systemd.sha256"
systemctl daemon-reload
systemctl enable --now "$SERVICE_UNIT"
ready=false
for _ in {1..15}; do
  if systemctl is-active --quiet "$SERVICE_UNIT" &&
     [[ "$(curl -q --noproxy '*' --silent --max-time 2 --output /dev/null --write-out '%{http_code}' "http://127.0.0.1:$port/api/health")" == 200 ]]; then
    ready=true
    break
  fi
  sleep 1
done
[[ "$ready" == true ]] || die "Installed service failed its loopback health check. Inspect journald; last deployment retained in $previous."
rm -rf -- "$previous"

if [[ "$mock" == true ]]; then
  log "Mock mode selected. Non-secret provider/print/history switches were forced off; stored credentials are retained but inactive."
fi
if [[ "$no_hardware" != true ]]; then
  warn "No hardware was probed or configured. Run scripts/doctor.sh and commissioning checks later."
else
  log "Installed without probing or requiring any hardware."
fi
log "Installed application service. Fresh-install defaults disable AI and printing; existing settings were preserved unless --mock was supplied. Inspect systemctl status $SERVICE_UNIT."
if [[ "$server_only" != true ]]; then
  log "Kiosk is opt-in. From the intended logged-in desktop account, run: bash /opt/ai-stickerbox/scripts/enable-kiosk.sh"
fi
