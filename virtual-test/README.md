# SES-Lab virtual acceptance package

**Purpose:** test the existing application before deploying to the physical Raspberry Pi. This is an additive overlay, not a replacement source tree or a firmware image. No application, CAD, installer or safety files are overwritten. API keys are not required.

## Quick start (Windows or Linux)

1. Use the latest authorized `ses-lab-ai-stickerbox` checkout on your personal laptop. Extract the entire ZIP into the repository root, not a nested folder. It adds `virtual-test/` and `.github/workflows/virtual-acceptance.yml` only. Keep the existing code and dependency lockfile.
2. Start Docker Desktop in Linux-container mode (or Docker Engine on Linux) and have Python 3 available. Ensure the Docker context is your trusted local machine. The build downloads locked npm dependencies, OS/browser dependencies and the repository's pinned Whisper source/model. No AI API or paid inference is involved. The first build may be large.
3. From the repository root run:

```powershell
python virtual-test/run.py
```

On Linux, use `python3` if `python` is unavailable. Use `--model base` if Tiny misrecognizes the synthetic test phrases (Base requires more resources). This is an additional test run, not grounds for marking Tiny as passed.

For a check without Docker: `python virtual-test/run.py --check-only`. It checks input files and stages an allowlisted build context; it does not run the application.

The actual tests execute in Docker with `--network none`, no host hardware passthrough, no API credentials and cloud/physical printing disabled. Output is written to a new `stickerbox-virtual-results-...` folder next to the repository. The process returns nonzero if any check fails. Inspect `docker-build.log` if provisioning fails or `status.tsv` and per-check logs if execution fails. No failed check is silently converted to a pass.

## GitHub alternative (no local Docker)

Commit the extracted `virtual-test/` directory and the workflow file (not the ZIP itself), then push to the intended branch. On GitHub, open Actions → Virtual hardware acceptance → Run workflow, choose your branch/model and run. The workflow supports manual dispatch and runs on changes to its own workflow file on `prototype-v2` (currently Base model for ASR diagnosis). Ordinary source pushes do not trigger this larger suite. Download the `stickerbox-virtual-results` artifact, including logs, JSON reports, screenshots and label PDFs. GitHub Actions usage/quota is subject to your account. Do not send API keys or private data to this public project.

The virtual suite also runs a research-only diagnostic on its own two generated synthetic recordings, recording raw synthetic transcript, recognized intent, and latency. It does not expose raw speech from the production API or weaken exact matching. The failed Tiny acceptance run remains a failure; the Base comparison is a separate run.

## Automated tests and expected output

| Test | Actual mechanism | Evidence |
|---|---|---|
| Lint, typecheck, production build | Existing pinned pnpm scripts | `lint.log`, `typecheck.log`, `build.log` |
| Existing unit/integration and browser regressions | Vitest and Playwright, real application build | `unit.log`, `browser-regression.log`, `smoke.log` |
| English/German speech | Synthetic eSpeak audio → FFmpeg WebM/Opus → real local whisper.cpp → reviewed transcript API | `api-en.log`, `api-de.log`, JSON |
| Browser touch-size demo | Real Chromium, 1280×800; typed fallback and synthetic microphone via Chromium's fake capture device | `*-browser.json`, actual `*-home.png`, recording/transcript/preview/print screenshots |
| Virtual printing | Actual PrintService, monochrome rasterization, PDF generation and durable test ledger with an injected file-only spooler | `*-virtual-label.pdf`, `*-acceptance.json`, duplicate/restart assertions |
| PDF geometry | Poppler inspection/render of actual generated PDFs | `pdf-validation.log`, `*-pdf-render.png` |
| Privacy and safety | Refusal of personal-data synthetic prompt, local-only traffic assertions, existing safety tests | Logs and JSON |

**Important distinction:** the virtual printer is a test-only spooler that writes the actual production label PDF. It is not a real CUPS daemon/USB driver test. No production device validation or permission controls are relaxed. The 50 × 50 mm stock and 203 DPI are test settings, not measured printer specifications. Synthetic speech is not a test of the physical microphone or human recognition accuracy. Do not add a child's voice to test artifacts.

## ARM64 installer acceptance (separate full VM)

Docker cannot establish the real systemd installation lifecycle. Create a fresh disposable Debian ARM64 VM with systemd as PID 1 (e.g. QEMU or another full ARM64 hypervisor), take a snapshot, and clone the committed checkout including this overlay. Install Git if missing. The provided guard checks architecture, virtualization, OS, systemd and absence of existing installation/state. No physical Pi or host installation.

Inside that disposable VM, run:

```bash
sudo bash virtual-test/vm-check.sh
```

Type the explicit disposable-VM confirmation. The script runs the real installer preflight, installation (mock, no hardware, server only), service health with provisioned ASR, restart, repeated install, update and doctor. Uninstall is an optional additional interactive test; the upstream uninstall script preserves configuration and state. It writes `/tmp/stickerbox-vm-results.*` logs. The source checkout must be clean because the real update script requires that. Use the normal approved package sources and network or provision dependencies per the project's existing documentation; the VM script does not spoof ARM64 or systemd.

This does not test the GUI kiosk login/session, USB printer, real mic/touchscreen, physical fit, load, heat or child safety. Take the VM snapshot before the test; restore it rather than running this on any non-disposable system.

## Local evidence and release state

See `local-evidence/validation.md` and the real sample label generated independently from the current GitHub raster source. Full Docker/Whisper and ARM64 tests remain pending until this overlay is executed. Do not merge a failing change or treat the offline review library as a validated live-image classifier. Keep external AI disabled; API keys remain the last commissioning step.
