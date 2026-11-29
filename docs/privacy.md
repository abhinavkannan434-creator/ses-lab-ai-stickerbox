# Privacy and data minimization

## Status and intended defaults

Application data flows were not traced or privacy-tested in this deployment task. Intended defaults are no accounts for children, no continuous recording, no raw-audio/transcript/prompt logs, no tracking/analytics/camera, no history, no provider connection, and no printing. Configuration defaults set cloud/printing/auto-print/history/paid APIs off. A setting is not evidence that the app enforces it.

## Local-first requirements

- Capture only after deliberate user action, with visible mic indicator and hard 15-second stop.
- Use local speech recognition; convert to bounded local PCM only as required; delete temporary audio and transcript after success/cancel/error and on crash recovery.
- Do not persist blocked text, child identifiers, raw voice, analytics or device identifiers. Logs should use coarse stage timings/error classes, redacted from export.
- Keep history off. If later approved, store only approved artwork, short retention, automatic expiry, adult-controlled delete-all and reprint subject to renewed safety approval.
- Do not expose credentials to browser JS, browser storage, URLs, logs, diagnostics or command arguments. Secure config stays root/service-only.

## External provider disclosure gates

Cloud is disabled by default. Before any live provider use, an authorized institutional review must identify recipient/provider, precise data sent, purpose, account/data region, retention/deletion, international transfer, security terms, lawful basis, age-related obligations and user-facing notice. Only screened, nonpersonal sticker text may ever leave the device; never upload audio, photos, names, school/contact details, employer material or confidential documents. Do not assume consent alone creates a lawful basis. Research with children requires applicable ethics/privacy approval and supervision.

Current provider data handling, region, account eligibility, retention and terms were not researched or verified. Do not make a live request based on the candidate model list. No API call was made.

## Diagnostics and access

Read-only diagnostics must not display credentials or raw user content. Exported diagnostics should omit host/device IDs unless strictly necessary and approved. Bind service to loopback; no unauthenticated remote access. The current doctor reports broad OS/model/runtime/service/device presence only and does not read tokens.

## Retention and deletion decision log

No storage schema or retention period is implemented. Any future retention must specify owner, location, purpose, expiry, delete behavior (including backups), and verification before it is enabled. Keep settings defaults off and document deletion as tested only after actual implementation. Institutional approval is **NOT TESTED / NOT OBTAINED** here.
