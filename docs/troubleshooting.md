# Troubleshooting and rollback

All commands below are intended for the supported Linux deployment. They have not been executed on the target Pi.

## Preflight or install refuses

Run the read-only check and address each missing prerequisite:

```bash
bash scripts/install.sh --preflight
```

The current checkout is expected to block because its partial `package.json` does not pin the pnpm package manager and `pnpm-lock.yaml`/offline `smoke` script are absent. Do not create placeholder manifests or disable checks to force install. For a supported target, verify Debian/Raspberry Pi OS, aarch64, Node 20+, Corepack/pnpm, available space, and the locked app contract. Install itself does not install OS packages, printer drivers, or update the OS.

## Service unavailable

```bash
sudo systemctl status ai-stickerbox.service
sudo journalctl -u ai-stickerbox.service --no-pager -n 100
sudo bash scripts/doctor.sh
```

Logs can contain operational details; review/redact before sharing. Never include credentials, raw speech, prompts or device identifiers. Check systemd unit and application startup contract. A running service is not proof that the UI, safety gates or workflow are healthy.

## Kiosk does not launch

Kiosk is not enabled automatically. Use the actual signed-in desktop user's session, install a supported Chromium package through the OS's approved method, and verify the service on loopback. Do not use `--no-sandbox`, disable browser protections, create insecure auto-login or run a GUI as root. The current unit template is optional; the application URL/port must be confirmed before enablement. If kiosk fails, exit to the normal desktop using the institution's documented desktop recovery procedure; no custom OS lockout is configured.

## Audio/display/printer unavailable

`doctor.sh` reports detection only and is read-only. Check OS device listings and manufacturer's current docs as an adult. The KNAON guide reviewed 2026-11-29 describes the Ver1.1.1 `.run` package as aarch64-only and provides an interactive setup sequence; unattended support and package integrity were not verified. Do not change overlays, permissions, display rotation, CUPS queue, driver or paper settings without exact hardware evidence and operator confirmation. Missing audio/printer must not prevent mock development. Do not print until exact media/queue and one-label authorization have been checked.

## Provider quota/auth/model failure

Official platform pricing/limits reviewed 2026-11-29 are summarized in [provider approval](provider-approval.md): ModelScope API-Inference requires Alibaba account binding and real-name authentication, with dynamic/model-dependent limits; Cloudflare lists 10,000 Neurons/day on Workers Free and says operations fail after limits are exceeded, while Workers Paid usage above the free allocation is billable. Account access, exact model usage, token scopes and data terms remain unverified. Keep `IMAGE_PROVIDER=mock`, `CLOUD_ENABLED=false`, `ALLOW_PAID_APIS=false`. Do not retry repeatedly, switch providers automatically, submit a duplicate print, use an unofficial proxy, or add billing. Verify current official provider account status, then revoke/rotate via provider console if needed. No provider API connection is needed for startup or doctor.

## Update and rollback

`scripts/update.sh` uses only the local reviewed Git checkout and refuses dirty changes; it does not fetch a remote. Preserve configuration and data. For rollback, check out a previously reviewed revision, rerun install, restart and verify mock mode. Restore a backup only if its provenance and integrity are known. Do not use force-push or overwrite provider settings.

## Uninstall

`sudo bash scripts/uninstall.sh` asks for typed confirmation and removes only `/opt/ai-stickerbox` and its system service. It intentionally retains `/etc/ai-stickerbox` including credentials, `/var/lib/ai-stickerbox`, logs, service account and CUPS configuration. Revoke provider tokens in their official console before any authorized credential disposal. Back up or apply institution-approved deletion/retention policy before removing retained data manually.
