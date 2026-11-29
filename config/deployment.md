# Package and kiosk contract

The target is Debian/Raspberry Pi OS **aarch64**, systemd, Node **22.x**, and Corepack using the exact `packageManager` in `package.json`. The service starts Node directly; kiosk startup and normal service restarts do not invoke a package manager. Defaults are in `default.env`. Port 3000 is loopback-only on install; the installer copies only the selected port, never the environment or credentials, to the desktop-readable app directory.

**Release blocker:** do not install or release without a genuine, reviewed `pnpm-lock.yaml`. On an approved development machine with this toolchain, generate it using `corepack pnpm install --lockfile-only`. Review the resolved dependencies and integrity hashes, then run:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm run lint
corepack pnpm run typecheck
corepack pnpm run build
corepack pnpm run test
corepack pnpm run smoke
corepack pnpm exec playwright install --with-deps chromium  # development/CI only
corepack pnpm run test:e2e
```

CI provisions dependencies before running checks with external network disabled. The smoke command starts its own loopback server and checks mock health and the built frontend. Browser checks use synthetic typed input and a simulated print, not speech, CUPS or physical output. Passing those checks alone does not qualify a release for child use.

On an approved target use `bash scripts/install.sh --preflight` first. The installer uses only the configured apt sources; it never adds repositories or runs vendor driver installers. If the repository cannot supply Node 22.x or compatible Corepack, have the system administrator provision them through an approved channel. `--server-only` omits the browser; `--no-hardware` skips CUPS and audio/USB utilities; combining the two still builds and smokes the app. A cold installation needs package registry access; no provider credentials are needed. Do not expect a cold installation to work offline.

**Optional physical printer commissioning:** Leave printing disabled. After the approved driver, managed USB queue and supervised calibration label are independently verified, stop `ai-stickerbox.service`. Run `sudo bash scripts/configure-printer.sh --commission MEDIA DPI WIDTH_MM HEIGHT_MM MARGIN_MM THRESHOLD DITHER DAILY_CAP`, substituting measured values, the exact supported CUPS media keyword, `true`/`false` for dithering, and a cap from 1–50. The command confirms queue identity and idle status through the local CUPS socket as the service user. It records `/etc/ai-stickerbox/printer.json` (root:ai-stickerbox, 0640), never enables printing, and never submits a job. Restart the service in mock mode. Any physical print requires separate authorization, `PRINT_ENABLED=true`, `AUTO_PRINT=false` and a valid `MAX_DAILY_PRINTS` in addition to the commissioning record and adult confirmation. To retire the record, disable printing, stop the service and archive the record outside the active configuration path before removing the managed queue.

Once `bash scripts/doctor.sh` confirms health, run **as the intended desktop user in the graphical session**, not with sudo:

```sh
bash /opt/ai-stickerbox/scripts/enable-kiosk.sh
# Exit and disable persistent startup:
bash /opt/ai-stickerbox/scripts/enable-kiosk.sh --disable
```

This creates one per-user XDG autostart link and starts the same user service immediately. It never enables autologin, changes the display server or disables Chromium's sandbox. Do not also create a separate Chromium autostart entry. Use `journalctl --user -u ai-stickerbox-kiosk.service` for browser failures; `journalctl -u ai-stickerbox.service` for backend failures. If deployment fails after the application swap, inspect the service and `/opt/ai-stickerbox.previous`; the installer intentionally will not overwrite the retained directory. Review matching service/config versions before restoring old code. Disable user kiosk startup before uninstall.
