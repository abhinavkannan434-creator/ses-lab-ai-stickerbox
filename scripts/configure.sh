#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
# shellcheck source=scripts/common.sh
. "$SCRIPT_DIR/common.sh"

[[ $# -eq 0 ]] || die "This script accepts no arguments. Enter credentials only at the protected local prompt."
require_root
require_tty
[[ ! -L "$ETC_DIR" ]] || die "Refusing a symlinked configuration directory."
[[ -d "$ETC_DIR" ]] || die "Run the installer first; $ETC_DIR does not exist."
[[ "$(stat -c '%U:%G:%a' "$ETC_DIR")" == "root:$SERVICE_GROUP:750" ]] ||
  die "Configuration directory owner/permissions are unexpected; inspect manually."
getent group "$SERVICE_GROUP" >/dev/null 2>&1 || die "Service group is missing; run the installer first."
getent passwd "$SERVICE_USER" >/dev/null 2>&1 || die "Service account is missing; run the installer first."
[[ ! -L "$ETC_DIR/app.env" && ! -L "$ETC_DIR/provider.env" ]] ||
  die "Refusing symlinked configuration files."
[[ -r "$ETC_DIR/app.env" ]] || die "Application configuration is missing; run the installer first."
[[ "$(stat -c '%U:%a' "$ETC_DIR/app.env")" == "root:644" ]] ||
  die "app.env must be root-owned mode 0644; inspect it manually."
safe_confirm "ADULT" "Administrator only. Confirm that institutional/privacy approval and supervised-use review have been completed before storing any provider credential." ||
  die "Configuration cancelled; no changes made."

printf '\nSelect provider (this stores credentials only; external calls remain disabled):\n1) ModelScope (availability/quota/schema not verified by this project)\n2) Cloudflare Workers AI (availability/quota/schema not verified by this project)\n3) Disable external providers and remove saved provider credential\nChoice: ' > /dev/tty
choice=""
IFS= read -r choice < /dev/tty || die "Could not read selection."

provider=""
model_id=""
credential_name=""
account_id=""
token=""
case "$choice" in
  1)
    provider="modelscope"
    credential_name="MODELSCOPE_API_TOKEN"
    model_id="Qwen/Qwen-Image"
    printf 'Verify Qwen/Qwen-Image hosted access and free allowance at https://www.modelscope.ai/models/Qwen/Qwen-Image and obtain a token in your ModelScope account.\nModelScope token (input hidden): ' > /dev/tty
    IFS= read -r -s token < /dev/tty
    printf '\n' > /dev/tty
    valid_secret "$token" || die "Credential is empty or contains unsupported characters; no file changed."
    ;;
  2)
    provider="cloudflare"
    credential_name="CLOUDFLARE_API_TOKEN"
    model_id="@cf/black-forest-labs/flux-1-schnell"
    printf 'Verify Workers Free, then create a scoped Workers AI token at https://dash.cloudflare.com/profile/api-tokens\nCloudflare account ID (input hidden): ' > /dev/tty
    IFS= read -r -s account_id < /dev/tty
    printf '\nCloudflare API token (input hidden): ' > /dev/tty
    IFS= read -r -s token < /dev/tty
    printf '\n' > /dev/tty
    if [[ ! "$account_id" =~ ^[[:xdigit:]]{32}$ ]] || ! valid_secret "$token"; then
      die "Expected a 32-digit hexadecimal account ID and a valid token."
    fi
    ;;
  3)
    safe_confirm "REMOVE" "This selects mock mode and deletes the stored provider credential." ||
      die "Removal cancelled; no changes made."
    cp -p -- "$ETC_DIR/app.env" "$ETC_DIR/app.env.new.$$"
    sed -i -e 's/^IMAGE_PROVIDER=.*/IMAGE_PROVIDER=mock/' -e 's/^IMAGE_MODEL=.*/IMAGE_MODEL=none/' \
      -e 's/^CLOUD_ENABLED=.*/CLOUD_ENABLED=false/' -e 's/^ALLOW_PAID_APIS=.*/ALLOW_PAID_APIS=false/' "$ETC_DIR/app.env.new.$$"
    mv -f "$ETC_DIR/app.env.new.$$" "$ETC_DIR/app.env"
    install -o root -g root -m 0600 /dev/null "$ETC_DIR/provider.env.new.$$"
    mv -f "$ETC_DIR/provider.env.new.$$" "$ETC_DIR/provider.env"
    systemctl try-restart "$SERVICE_UNIT" >/dev/null 2>&1 || true
    log "External provider disabled; mock defaults restored and credential file cleared."
    exit 0
    ;;
  *) die "Invalid selection; no changes made." ;;
esac

printf '\nSelected model: %s\n' "$model_id" > /dev/tty
printf '\nFinal confirmation: choose this provider only after verifying your own current free-tier eligibility, quota, terms, provider permissions, and institutional approval. No live request will be made. Type CONFIGURE to continue: ' > /dev/tty
reply=""
IFS= read -r reply < /dev/tty || die "Could not read confirmation."
[[ "$reply" == "CONFIGURE" ]] || die "Configuration cancelled; no changes made."

umask 077
secret_file="$ETC_DIR/provider.env.new.$$"
config_file="$ETC_DIR/app.env.new.$$"
[[ ! -e "$secret_file" && ! -L "$secret_file" &&
   ! -e "$config_file" && ! -L "$config_file" ]] ||
  die "Refusing a pre-existing temporary configuration path."
trap 'rm -f -- "${secret_file:-}" "${config_file:-}"' EXIT
{
  printf 'IMAGE_PROVIDER=%s\n' "$provider"
  if [[ "$provider" == "modelscope" ]]; then
    printf '%s=' "$credential_name"; systemd_quote "$token"; printf '\n'
  else
    printf 'CLOUDFLARE_ACCOUNT_ID='; systemd_quote "$account_id"; printf '\n'
    printf '%s=' "$credential_name"; systemd_quote "$token"; printf '\n'
  fi
} > "$secret_file"
chmod 0600 "$secret_file"
chown root:root "$secret_file"
cp -p "$ETC_DIR/app.env" "$config_file" 2>/dev/null || cp "$SCRIPT_DIR/../config/default.env" "$config_file"
if grep -q '^IMAGE_PROVIDER=' "$config_file"; then
  sed -i "s/^IMAGE_PROVIDER=.*/IMAGE_PROVIDER=$provider/" "$config_file"
else
  printf '\nIMAGE_PROVIDER=%s\n' "$provider" >> "$config_file"
fi
if grep -q '^IMAGE_MODEL=' "$config_file"; then
  sed -i "s|^IMAGE_MODEL=.*|IMAGE_MODEL=$model_id|" "$config_file"
else
  printf 'IMAGE_MODEL=%s\n' "$model_id" >> "$config_file"
fi
sed -i 's/^CLOUD_ENABLED=.*/CLOUD_ENABLED=false/; s/^ALLOW_PAID_APIS=.*/ALLOW_PAID_APIS=false/; s/^PRINT_ENABLED=.*/PRINT_ENABLED=false/; s/^AUTO_PRINT=.*/AUTO_PRINT=false/; s/^HISTORY_ENABLED=.*/HISTORY_ENABLED=false/' "$config_file"
chmod 0644 "$config_file"
chown root:root "$config_file"
mv -f "$secret_file" "$ETC_DIR/provider.env"
mv -f "$config_file" "$ETC_DIR/app.env"
unset token account_id model_id
systemctl try-restart "$SERVICE_UNIT" >/dev/null 2>&1 || true
log "Provider selection and protected credential stored. External AI remains disabled (CLOUD_ENABLED=false); no API call was made."
warn "Only enable a live call during the separately gated synthetic adult test after independent moderation and approval gates pass."
