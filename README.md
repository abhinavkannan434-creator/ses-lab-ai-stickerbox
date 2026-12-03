# SES-Lab AI Sticker Box — commissioning archive

> Historical engineering branch. For the current portfolio, interactive demo, CAD and verification results, see [prototype-v2](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox/tree/prototype-v2). The notes below describe this earlier development stage.

> **Development handoff, not a child-use release.** The app pins pnpm and provides build, test and offline smoke commands, but this checkout lacks a generated `pnpm-lock.yaml`. CI and the installer deliberately reject an unlocked build. No end-to-end test, target hardware, live provider or child-safety approval is implied by the presence of code. Keep prototypes adult-supervised and offline.

## What this repository does and does not establish

The deployment uses a loopback-only service, an unprivileged service identity, protected configuration, read-only diagnostics and explicit adult commissioning commands. Application and hardware verification are separate gates; a successful package build would not establish either.

| Area | Current status |
|---|---|
| Installation and runtime prerequisites | Installer, service and kiosk startup implemented; **blocked** until the pnpm lockfile is generated and reviewed; clean/repeat install not tested |
| UI, local ASR, curated demo, raster, mock printer | **Not verified as complete; end-to-end not tested** |
| Optional ModelScope/Cloudflare adapters | **Not verified; provider availability and protocol unverified** |
| CAD dimensions, fit evidence, physical fit | Not assessed by this deployment task; physical fit **NOT TESTED** |
| Child-facing or live-AI release | **Not permitted**; moderation, adult authorization, institutional approval and physical assessment are not verified/approved |
| CI, application tests, Pi/ARM64, live API and hardware | See [validation status](docs/validation-report.md); no successful CI, target deployment, live call or physical output claimed |

The deployment/doc changes do not independently validate application modules or any CAD that may be integrated in parallel. This is not a product safety certification, a GDPR/legal determination, a claim of free hosted inference, or proof of hardware compatibility. See [validation status](docs/validation-report.md).

## Hardware and mechanical assumptions

Use the existing Pi case and printer as unmodified devices in the [integrated Revision A mechanical assembly](hardware/cad/README.md). The package includes the connected side cradle, compact microphone saddle and provisional top-mounted 10-inch tablet support. Power the printer only from its manufacturer-specified external supply; power the Pi separately. Never connect printer power to GPIO, construct mains wiring, enclose power supplies, or obstruct cooling, ports, SD access, paper path, lid/latch motion, vents or feet. Keep the actual display on an independent stable stand until the Revision A tablet bracket passes measured load, retention and stability checks. Keep paper changes, jams, the hot print head and moving feed under adult control.

Pi 5 board dimensions cited in project requirements (85 x 56 mm) are **not** enclosure dimensions. The Y813BT nominal envelope (182 x 99 x 87 mm) is provisional, not verified for the actual variant. Case size, access sweep, printer feet/vents, stock, DPI, display and microphone geometry remain unknown. No physical fit, load, thermal, vibration, adhesive or child-contact test has been done. Read [hardware integration and measurement requirements](docs/hardware-integration.md) before any fabrication or connection.

## Development and deployment prerequisites

Deployment target: Raspberry Pi OS or Debian on 64-bit ARM, systemd, system Node.js **22.x** and Corepack running **pnpm 10.20.0**. Kiosk mode needs a working desktop session and Chromium. Install uses configured apt sources for missing prerequisites. It does not add repositories, run a full OS upgrade, install a printer vendor driver, change boot/display settings or enable autologin. If approved repositories do not supply a compatible runtime, provision it through your system administrator.

On an **approved development machine**, use `corepack pnpm install --lockfile-only` to generate the missing lockfile. Review the resolved versions and integrity records, then use `corepack pnpm install --frozen-lockfile`. Run `lint`, `typecheck`, `build`, `test`, `smoke` and Chromium `test:e2e` using [the package and kiosk commands](config/deployment.md). The smoke test starts a fresh loopback server and checks mock health and the built frontend. CI provisions dependencies before running app checks with external networking disabled. None of these commands requires an AI account. Cold provisioning needs package access or a prepared cache; “offline demo” refers to operation after provisioning.

## First prepare and preflight

From an authorized personal/university development checkout, inspect the files and current branch yourself. Do not copy employer data or use an employer system for university credentials or live provider calls. The maintainer's intended public academic repository is [ses-lab-ai-stickerbox](https://github.com/abhinavkannan434-creator/ses-lab-ai-stickerbox). See [the commissioning requirements](docs/commissioning.md), [child-safety requirements](docs/child-safety.md) and [privacy requirements](docs/privacy.md) before deployment; this is not a validated production release.

```bash
cd ai-stickerbox
bash scripts/install.sh --preflight
```

Preflight is read-only: it checks OS/architecture, runtime and apt candidates, available disk (at least 1 GiB under `/opt`), local route information when available, and the package contract. It does not contact providers or probe devices. **Do not proceed without the reviewed lockfile and successful application checks.** Then on the supported host use:

```bash
sudo bash scripts/install.sh --mock --no-hardware
sudo bash scripts/doctor.sh
sudo bash scripts/doctor.sh --json
```

`--no-hardware` skips CUPS/PyCUPS, USB/audio utilities and FFmpeg; omit it when preparing hardware commissioning. Add `--server-only` to skip Chromium on a headless target. The installer builds and smokes a staged app as the dedicated service account, installs it under `/opt/ai-stickerbox`, and checks the backend at `/api/health` on loopback (default port 3000). Settings live under `/etc/ai-stickerbox`, private state under `/var/lib/ai-stickerbox`, and logs in journald. Existing settings are preserved unless `--mock` is supplied, which resets provider/cloud/print/history switches without removing stored credentials. Install sends no AI requests, configures no queue and prints nothing.

Defaults in `config/default.env`: `IMAGE_PROVIDER=mock`, `IMAGE_MODEL=none`, `ASR_PROVIDER=local`, `ALLOW_PAID_APIS=false`, `CLOUD_ENABLED=false`, `PRINT_ENABLED=false`, `AUTO_PRINT=false`, `HISTORY_ENABLED=false`, with provisional caps of 10 daily generation requests and 10 daily prints. A mock must be clearly labeled PRE-GENERATED/DEMO and never represented as fresh AI generation. The app must fail closed if the actual asset manifest, moderation, or server-side safety checks are missing.

**Optional local speech:** text input works without a microphone, model or decoder. For English/German speech, separately provision a trusted `whisper-cli` that accepts WAV on stdin (`-f -`) and a multilingual ggml model. Hardware installs include FFmpeg; it must support the codec recorded by the browser. `FFMPEG_BIN`, `WHISPER_BIN` and `WHISPER_MODEL` accept absolute local paths; fresh installs use `/etc/ai-stickerbox/models/ggml-tiny.bin` for the model. The installer does not fetch models or enable cloud transcription. See [local speech setup and limits](src/speech/README.md).

## Offline commissioning sequence

Do not proceed to child use. A responsible adult should supervise synthetic/nonpersonal checks, and obtain university privacy/ethics and safety review before any study or child-facing deployment.

1. **Mechanical and power review:** measure the actual devices and clearances; inspect mounting, cable strain relief, stability, ventilation, hot surfaces, moving feed and small parts. Do not fabricate or mount the monitor until drawings and print-bed fit have been checked. Use separate approved supplies.
2. **Software readiness:** install only after preflight passes. Review service identity, local bind address, file permissions and protected configuration. `doctor.sh` is read-only and reports unknowns rather than asserting readiness.
3. **Display/audio:** configure the existing desktop manually. After verifying service health, run `bash /opt/ai-stickerbox/scripts/enable-kiosk.sh` **as the logged-in graphical user**. This starts the kiosk user service and installs a per-user desktop autostart link. Stop and disable with `bash /opt/ai-stickerbox/scripts/enable-kiosk.sh --disable`. Use the supervised microphone test only with a consenting adult and visible recording indicator.
4. **Printer:** first identify exact printer, stock and driver using the manufacturer’s current documentation and the actual host. The official guide checked 2026-11-29 states the linked Ver1.1.1 `.run` package is aarch64-only and documents interactive setup; unattended support and binary integrity/license remain unverified. Preserve existing queues. `bash scripts/configure-printer.sh --inspect` is read-only. Only after the exact manufacturer driver is separately installed and verified may an adult create a new queue using `sudo bash scripts/configure-printer.sh --create QUEUE_NAME EXACT_USB_URI EXACT_MODEL_ID`; the script accepts only a detected USB URI, refuses existing queues and does not print. Calibrate only with an adult-approved single test label; queue acceptance is not physical-output confirmation.
5. **Offline demo:** run the mock workflow with a synthetic allowlisted idea such as “a cat.” Verify the reviewed fixture is labeled as pre-generated, the preview loads and a manually confirmed mock print reports no physical output. Passing this check does not validate real ASR or the printer. For physical use, keep printing disabled until the separate [measured queue commissioning procedure](config/deployment.md) is complete.
6. **Security/privacy:** complete [child-safety](docs/child-safety.md), [privacy](docs/privacy.md), [threat model](docs/threat-model.md), [hazards](docs/hazards.md) and [commissioning](docs/commissioning.md). No child use without independent safety review, real evaluated output moderation, physical assessment and institutional approval.
7. **Only after these gates:** consider optional live AI as the final commissioning step below. Do not enable automatic printing or history by default.

See [troubleshooting](docs/troubleshooting.md) for recovery. To revert an app update, restore the reviewed prior source revision and rerun install; retain protected configuration and data. For removal, see the uninstall section below.

## Update and uninstall

The update wrapper uses the **current local checkout only**. It does not fetch/pull a remote and refuses a dirty Git working tree. Review and update source yourself before running:

```bash
sudo bash scripts/update.sh
```

It reuses the install contract and preserves `/etc/ai-stickerbox`, state, logs and CUPS configuration. Back up these directories using an approved protected backup process before upgrades.

To remove only the app and service, interactively:

```bash
sudo bash scripts/uninstall.sh
```

Before uninstall, disable the kiosk within each logged-in desktop user's session. The script cannot assume usernames or reach into user-session managers. It preserves `/etc/ai-stickerbox` application settings/credentials, `/var/lib/ai-stickerbox`, journald logs, service account and printer queues (it removes only its private install/unit ownership markers). Review and securely remove retained configuration/data manually only when authorized and after a backup/retention decision. Never paste secrets into shell arguments, issue trackers, chat, logs, screenshots or Git.

## Adult PIN (local commissioning)

After installation, run `sudo python3 scripts/set-admin-pin.py` from a local
adult-controlled terminal. Enter a unique 8–16 digit PIN at the hidden prompts.
Open `/adult.html` on the local kiosk. Sessions expire after five minutes;
**Lock** revokes the session immediately. Running the command again rotates
the credential and invalidates the previous session. No default PIN exists.
Unlocking the page does not enable cloud AI or commission a printer.

## Optional live AI configuration

**Final setup step only. Live use is still unverified and blocked in this checkout.** Official provider documentation was checked on **2026-11-29**. ModelScope says API-Inference is free to registered users, but use requires binding an Alibaba Cloud account and completing real-name authentication; quotas/rate limits adjust dynamically and model coverage varies. Cloudflare documents a shared free allocation of 10,000 Neurons/day. These platform-level terms do not prove Germany eligibility, account-specific access/quota, the selected model's exact cost, or institutional approval. Terms can change; recheck official sources immediately before any request. Do not add a payment method, activate a Paid plan, purchase credits or enable automatic/billable fallback. If any entitlement or account state is unclear, remain in mock mode.

Before any credentials are entered, finish all hardware and offline checks, obtain institutional/privacy approval, independently review fail-closed input/output moderation and server authorization, and verify your own current provider terms and quota in the official account. Only an adult should operate the local device. Never send provider tokens in chat or commit them.

### ModelScope (preferred candidate; account eligibility not verified)

1. Start from the official [API-Inference guide](https://www.modelscope.cn/docs/model-service/API-Inference/intro.md), [usage limits](https://www.modelscope.cn/docs/model-service/API-Inference/limits.md), and [model catalogue](https://www.modelscope.cn/models). The guide links [account registration](https://www.modelscope.cn/docs/accounts/registration), [token management](https://www.modelscope.cn/docs/accounts/token) and the [personal access-token page](https://modelscope.cn/my/myaccesstoken). It states registered users can use API-Inference free, but the account must be bound to Alibaba Cloud and pass real-name authentication ([binding instructions](https://www.modelscope.cn/docs/accounts/aliyun-binding-and-authorization), [Alibaba identity verification](https://help.aliyun.com/zh/account/real-name-authentication)). Check current age/identity, Germany, terms and account eligibility yourself; these have not been established for this project.
2. The official limits page says rate/concurrency limits change dynamically with platform load, targets single-concurrency use, and coverage is model-dependent; use the model-page API-Inference badge/examples as the source of truth. It does not establish a fixed quota or usable access for this account.
3. For **`Qwen/Qwen-Image`**, its official [ModelScope model page](https://www.modelscope.cn/models/Qwen/Qwen-Image) documents image generation at `https://api-inference.modelscope.cn/v1/images/generations`, with `X-ModelScope-Async-Mode: true` and an asynchronous task/polling flow. Before implementing an adapter, follow the current model-page example for exact request/response fields, polling URL, errors, timeouts, cancellation and output validation; do not infer missing schema. A hosted demo or an open-weight model alone does not establish API access.
4. **`Tongyi-MAI/Z-Image-Turbo`** has a hosted inference demo on its [ModelScope page](https://www.modelscope.cn/models/Tongyi-MAI/Z-Image-Turbo), but API-Inference support/marker and a hosted API route were not verified. Treat API support as unavailable until the model page explicitly documents the API-Inference badge and example.
5. If—and only if—all approval gates pass, on the Pi's local trusted terminal run:

   ```bash
   sudo bash scripts/configure.sh
   ```

   Select ModelScope and enter the exact model ID shown by its official model/inference page. The script reads the token without terminal echo and stores it in `/etc/ai-stickerbox/provider.env`, mode `0600`, owned by root; systemd reads this file before starting the service account. The model ID is recorded separately as non-secret configuration. The accepted token input is limited to letters, digits and `._~+/=-` to keep the systemd environment file unambiguous. Credentials are not passed in arguments or exposed to the browser. The script makes **no** provider request and keeps `CLOUD_ENABLED=false`, printing disabled and paid APIs disabled.
6. Verify account binding, identity status, current dynamic limits and selected model access in the official account immediately before any live request. Germany eligibility and any usable quota for this account remain unverified. The live test is separate, explicit, interactive and adult-gated:

   ```bash
   sudo bash scripts/test-hardware.sh --live-api
   ```

   It asks for adult approval, the reviewed safety gates and a one-call confirmation; it refuses if no application `live:smoke-test` command exists. It may incur a charge if account/plan settings differ from assumptions. Never use child, identifying, confidential or personal prompts. No verified live API command or provider adapter is present in this checkout, so no request can currently be made.

### Cloudflare Workers AI (manual fallback; account/model availability not verified)

1. Start only from [Cloudflare sign-up](https://dash.cloudflare.com/sign-up), the official [API token page](https://dash.cloudflare.com/profile/api-tokens), [FLUX.1 Schnell model page](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/), [pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and [REST API guide](https://developers.cloudflare.com/workers-ai/get-started/rest-api/). Follow current official instructions for account ID and token creation.
2. As documented on 2026-11-29, the pricing page lists **10,000 Neurons per day** at no charge on Workers Free, resetting daily at 00:00 UTC. On the Free plan, exceeding this allocation requires upgrading and further operations fail; no paid fallback is implied. On Workers Paid, usage above the free allocation is priced at **$0.011 per 1,000 Neurons**. Actual Neurons per image/model and this account's plan/quota were not checked. Monitor the official dashboard; do not infer that each image fits within the allowance.
3. The official [REST guide](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) directs users to the dashboard's **Workers AI → Use REST API → Create a Workers AI API Token** flow, review the prefilled scope, create/copy the token, and copy the separate Account ID. It says a manually-created custom token requires both `Workers AI - Read` and `Workers AI - Edit`. This is the documented permission requirement; no account or token was created or tested here. Selected-model availability/schema and account billing state still require verification. If the account is on a paid plan, requires payment activation, or the free-limit behavior cannot be confirmed, stop and retain mock mode. Never configure a billable fallback.
4. After the same safety/institutional/hardware gates, run `sudo bash scripts/configure.sh` in a local terminal and select Cloudflare. Enter the exact model ID from its current official page. Account ID and token are hidden input and protected on disk; token input uses the same restricted character set documented above. No request is sent, and provider enablement stays off. No route/schema is inferred here.
5. Check account plan, model-specific support and dashboard usage immediately before an adult-only synthetic test. The gated command is `sudo bash scripts/test-hardware.sh --live-api`; it refuses unless the app supplies a `live:smoke-test` script. This repository does not, so **live use is blocked**.

### Quota, errors, revocation and rollback

Platform documentation now verifies ModelScope's account prerequisites/dynamic model-specific limits and Cloudflare's documented daily Neuron allocation/pricing, as summarized above. No account was configured, quota inspected in a user account, API request made, or live adapter/protocol tested. The application must report authentication, permission, unsupported model, timeout and quota/rate-limit failures honestly; it must not substitute a fixture, silently fail over, retry a billable request, or submit a duplicate print.

For rollback, run `sudo bash scripts/configure.sh`, select option 3, and type `REMOVE`; this restores mock defaults and clears the saved provider credential. Also revoke the token in the provider's official account console, review usage, and restart/verify the local service. Uninstall preserves configuration by design; explicitly remove retained credentials only after revocation and authorized retention review. Keep `CLOUD_ENABLED=false`, `PRINT_ENABLED=false`, `AUTO_PRINT=false` unless a separately reviewed, supported application workflow provides a narrow adult-controlled enablement. Never activate an unimplemented path by editing environment variables alone.
