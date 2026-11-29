# Deployment architecture and boundaries

## Current state

This checkout has an incomplete application scaffold plus deployment/documentation templates. The scripts intentionally require a pinned pnpm package manager and lockfile, `build`/`start`/offline `smoke` scripts before installing. This deployment task did not inspect or verify the actual HTTP routes, health behavior, end-to-end UI, speech/image/printer adapters or application-level security. Do not treat systemd activation as end-to-end readiness.

## Intended local deployment contract

- One Node.js service runs as dedicated non-login `ai-stickerbox`, binds to loopback only, and reads non-secret defaults from `/etc/ai-stickerbox/app.env`.
- Optional provider credentials are stored outside the app at `/etc/ai-stickerbox/provider.env`, mode `0600`, root-only. systemd reads this file before starting the service account and supplies the selected environment to the backend. Package install/build runs as the service user but cannot read the credential file. The UI must never expose or return values.
- `/opt/ai-stickerbox` contains reviewed, pinned application source/build; `/var/lib/ai-stickerbox` is service-owned state; application logs go to journald. Defaults prohibit paid API usage, cloud, physical printing, auto-print and history.
- The system service has systemd hardening, no root, no home access, no SUID/privilege escalation, and restricted writable paths. Node JIT is not disabled because it may require executable memory. Do not weaken OS or Chromium sandbox controls to make a kiosk launch.
- The optional kiosk runs as the actual interactive desktop user, not as root or the backend account. It is not enabled automatically and does not create auto-login. It requires a working local app and Chromium and opens only a loopback URL.
- No remote binding, network exposure, printer configuration, API test, hardware probe with side effect, or OS upgrade is performed by install.

## State and release contract

Pipeline requirements (not implemented here): deliberate bounded capture -> local ASR -> input screening -> constrained safe intent/template -> reviewed asset or explicitly approved provider -> quarantine/output moderation -> validated raster -> content-bound approval -> preview -> adult-authorized print. Do not let a UI-only state machine protect API routes.

The app must distinguish mock/pre-generated output, generated output, submitted print job, CUPS completion, and operator-confirmed physical output. It must not infer the final state from a queue response. See [child safety](child-safety.md), [privacy](privacy.md) and [threat model](threat-model.md).

## Service/app integration checklist

- [ ] `package.json` has pinned `packageManager`, `build`, `start`, `smoke` and regression test scripts.
- [ ] `pnpm-lock.yaml` is committed; install uses frozen resolution.
- [ ] App honors `HOST=127.0.0.1`, configured port, mode flags, caps and cancellation.
- [ ] Health/readiness endpoints reveal no secrets or personal data; kiosk health URL is documented.
- [ ] App has backend authentication/authorization, CSRF/origin protection and local-only binding.
- [ ] Service needs no root, shell interpolation, writable app directory or browser access to provider credentials.
- [ ] `live:smoke-test`, `hardware:audio-test`, `hardware:print-test` are separate, explicit, tested commands before wrappers can invoke them.
- [ ] Tests fail closed on missing moderation and verify no sensitive logging, egress, duplicate print or bypass.
- [ ] Clean/repeated install, update, rollback and uninstall are tested on disposable supported Linux, then on target ARM64.
