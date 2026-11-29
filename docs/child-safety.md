# Child safety and supervised-use policy

## Release boundary

This repository is **not approved for child use**. This task did not verify an application safety implementation, independently evaluated image moderation, adult authentication, curated asset manifest, hardware assembly or institutional approval. Kiosk mode is not a security boundary. Do not enable live AI, unsupervised printing or child access. Synthetic adult-operated demonstrations only after independent application review.

## Required server-side flow

The application must enforce: deliberate bounded input -> local transcription -> input screen -> conservative child-safe allowlist -> reviewed local fixture or explicitly authorized generation -> quarantined bytes and strict format/size/dimension checks -> independent output moderation -> content/policy/request-bound approval -> preview -> adult-authorized print. Every route, image URL/thumbnail, history/gallery, print and reprint path must enforce the same checks server-side. Prompt edit, transformation, byte change, policy change or replay invalidates approval. Blocked/uncertain items never reach preview, history or print. Cancellation stops pending work; it cannot promise cancelling a printer job already accepted.

## Input and output policy requirements

- Prefer reviewed English/German allowlisted intents (nature, friendly fantasy, animals, educational objects, nonviolent robots). Unknown, ambiguous, unsupported-language, PII or failed screening must refuse or return a clearly labeled reviewed alternative; never send unknown text externally.
- Normalize Unicode, casing, spacing and obfuscation. Screen for sexual/exploitative content, graphic violence, hate, bullying, self-harm, dangerous instructions, intoxicants, weapons-focused requests and identifying details. Use context; do not block benign terms solely on keywords. A keyword filter is not a reliable multilingual safety system.
- Bound prompt/audio/request length, concurrency, duration (maximum 15 seconds), generation/print rates, retries and output dimensions. Do not record continuously. Do not log raw prompts, audio or blocked content.
- Treat provider safety as supplementary. Generated media remains quarantined until independent, properly licensed moderation has been evaluated for intended age/context and resource limits. Any missing, uncertain, crashed, timed-out or unsupported moderation verdict must fail closed. No moderation model or test result is present here.
- Keep fixtures explicitly labeled. Mock verdicts are test-only, never production safety authorization.

## Adult controls and physical supervision

The backend must require an adult-authenticated session for settings, provider changes, print enablement, history, deletion/reprint, limits, diagnostics and kiosk exit. Implement secure PIN/password enrollment (no default), salted password hashing, attempt throttling, session expiry, CSRF/origin protection, local binding and audit without personal data. Child UI cannot change provider, policy, keys, system settings or limits. Current code does not implement these controls.

An adult must supervise every prototype session and all paper changes/jams. Keep hot print head and moving paper-feed inaccessible without modifying manufacturer safety mechanisms. Do not make child-safe/food-safe/adhesive or regulatory conformity claims. Evaluate tipping, cable pulling, sharp edges, loose small parts, ports, vents, stability, temperature, pinch/access, stock and placement on actual hardware.

## Safety verification required before release

- [ ] EN/DE allow, block, ambiguous, mixed-language, obfuscation and benign false-positive tests.
- [ ] PII and unknown intents fail closed without external request or logging.
- [ ] Moderation unavailable/error/timeout/uncertain leaves content quarantined.
- [ ] Direct API/image/thumbnail/print/reprint/history bypass attempts rejected.
- [ ] Prompt/image hash, policy version, approval binding and replay invalidation verified.
- [ ] Unauthorized admin, CSRF/origin and rate-limit attempts rejected.
- [ ] Duplicate jobs, cancellation, restart, queue errors and physical confirmation modeled honestly.
- [ ] No raw voice/transcript persistence; deletion and crash cleanup verified.
- [ ] Safe default config; no credentials in frontend, logs, process args or diagnostics.
- [ ] Independent moderation evaluation, physical risk assessment, institutional approvals and adult supervision documented.

All items are **NOT TESTED** in this delivery. See [hazard register](hazards.md) and [commissioning](commissioning.md).
