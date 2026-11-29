# Adult-supervised commissioning

**Status: commissioning has not been performed.** No Pi, printer, microphone, display, label stock, provider account or university approval was available in this delivery. This is a staged checklist, not evidence of acceptance.

## Before connecting devices

1. Use only an authorized personal/university development and deployment environment; keep university data/accounts separate from employer systems.
2. Obtain institutional privacy/ethics and safety review before any study or child-facing use. See [privacy](privacy.md), [child safety](child-safety.md) and [provider approval](provider-approval.md).
3. Measure the actual devices and complete [hardware worksheet](hardware-integration.md). Review cable, power, ventilation, stability, print-head and paper-feed hazards.
4. Confirm Raspberry Pi OS 64-bit/debian architecture, actual model/RAM, disk, desktop and supported Node runtime. No OS image or upgrade is part of this procedure.
5. Review the installed source/lockfile/license, service unit, local bind address, file permissions, update/rollback path and no-secret defaults.

## Install and offline software checks

From the reviewed checkout:

```bash
bash scripts/install.sh --preflight
sudo bash scripts/install.sh --mock --no-hardware
sudo bash scripts/doctor.sh
```

In the package manifest inspected for this delivery, `pnpm-lock.yaml`, a pinned `packageManager`, and an offline `smoke` script were absent, so preflight is expected to block installation. Do not bypass that guard. When the application is integrated, confirm install does not ask for provider credentials, access hardware, install a driver, send API traffic or print. Verify service user is non-root; `/etc/ai-stickerbox/app.env` contains safe defaults; provider credential file is absent/empty unless deliberately configured; `/etc/ai-stickerbox/provider.env` is root-only mode `0600`; local service binds only to loopback.

The complete text/voice -> ASR -> allowlisted intent -> reviewed offline asset -> validated raster -> preview -> mock print workflow must pass in the actual app with no provider key and no hardware. Confirm fixtures say PRE-GENERATED/DEMO, unsafe/ambiguous inputs fail closed, cancellation works, and no raw voice/transcript or blocked prompt is retained. It has not been tested here.

## Hardware checks (each needs adult presence)

No print test should occur automatically. `scripts/test-hardware.sh` supports explicit actions only; `scripts/configure-printer.sh --inspect` lists current CUPS devices/models/queues without changes:

```bash
bash scripts/test-hardware.sh --display
bash scripts/test-hardware.sh --microphone
sudo bash scripts/test-hardware.sh --print
```

Display action is detection only; manually verify resolution, touch, focus, recovery and no hidden controls at target resolutions. Audio requires a consenting adult, visible record indicator and local-only test. The app-provided test must cap capture at 15 seconds and remove temporary data. For print, first confirm exact queue/media/calibration and thermal/feed hazards; script requires explicit two-stage typed confirmation and refuses if the application print test is absent. `configure-printer.sh` can inspect/create an explicitly selected new CUPS queue but does not install a driver or print. The KNAON guide reviewed 2026-11-29 describes Ver1.1.1 as aarch64-only with interactive setup; unattended support and binary integrity/license remain unverified. Follow current vendor instructions separately. Print one approved calibration raster only; inspect physical output, and do not equate queue completion with output confirmation.

Verify power supplies independently and all device cooling/access before use. Do not test with children or personal prompts. Do not use child studies before institutional approval.

## Adult safety/privacy gates before any live request

Complete and retain authorized review for all items:

- [ ] University DPO/privacy/legal review: lawful basis, purpose, data recipients/location, retention, transfer, age-related obligations.
- [ ] Ethics/supervision approval for any research with participants; synthetic adult-only tests until then.
- [ ] Threat model and server-side authorization/CSRF/origin/rate-limit review.
- [ ] Input screening reviewed for English/German, obfuscation, ambiguity and PII; no keyword-only claim.
- [ ] Independent output moderation evaluated on appropriate synthetic/benign cases; fail closed on unavailable/uncertain/error. Provider safety is supplementary.
- [ ] Quarantine, content hash, approval invalidation, preview, print, gallery/reprint and direct-route bypass tests pass.
- [ ] Adult PIN/session controls and rate limits implemented/tested; no child access to settings/secrets.
- [ ] Data minimization/deletion/log-redaction verified.
- [ ] Physical stability, access, hot/moving parts, ventilation, stock/adhesive and adult-only paper handling reviewed.
- [ ] Provider account/model, current quota/pricing/terms, permissions, location and schema verified against primary official sources.
- [ ] `ALLOW_PAID_APIS=false`, `PRINT_ENABLED=false`, `AUTO_PRINT=false`, `HISTORY_ENABLED=false` by default; no automatic failover.

The live command requires a separate local adult confirmation for each run:

```bash
sudo bash scripts/test-hardware.sh --live-api
```

It refuses if the project does not define `live:smoke-test`. The present checkout does not. Even later, a command's existence is not proof of safe behavior: review its implementation, verify current free quota and authorize one synthetic nonpersonal call explicitly. Do not use a child's voice, identifying information, confidential material or any employer system. Stop if eligibility is unclear or billing/payment is required.

## Record results without fabricating evidence

Record date, software revision, OS/architecture, exact observed status, operator, synthetic test description, error, and evidence location approved by the institution. Do not record child data or secrets. Distinguish:

- automated test result;
- simulated/mock result;
- device detected;
- queue accepted/completed;
- physical output visually confirmed by an adult;
- live request actually executed;
- institutional review/approval.

No acceptance record is present in this checkout. See [validation report](validation-report.md).
