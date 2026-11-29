# Threat model (deployment template)

## Assets and trust boundaries

Assets include child/adult prompts, voice, generated image bytes, content approvals, print jobs, provider credentials, settings, and physical access to hot/moving printer parts. Trust boundaries include the browser, loopback HTTP service, systemd service account, root-owned config, provider network, CUPS/USB device, desktop session and nearby users. Application/API source was not assessed by this deployment task, so this is a design checklist, not a security assessment.

## Threat actors and misuse

- Child or casual user bypasses UI, changes provider/limits, prints/reprints unsafe or duplicate content.
- Local unprivileged user or malicious page attempts CSRF, localhost access, secret disclosure or unauthenticated API calls.
- Prompt injection/obfuscation, identifying text, unsafe provider output or parser/file exploit bypasses moderation.
- Provider account is compromised, quota exhausted, model access changes, or an unexpected paid request occurs.
- Crash/replay/restart leaves audio, pending jobs or stale approval; update introduces malicious/incorrect source.
- Physical user pulls cables, reaches hot head/feed, tips assembly or accesses small/loose parts.
- Accidental log/diagnostic export or backup exposes personal data or token.

## Required mitigations (not implemented/verified)

| Threat | Required control | Current status |
|---|---|---|
| Direct route/print bypass | Backend authz and shared gate; fail closed; content-hash approval | NOT TESTED; app routes not reviewed |
| Child/admin control abuse | Adult credential set locally, throttle, timeout, CSRF/origin, no default PIN | NOT VERIFIED |
| Unsafe/ambiguous prompt or PII | Local normalization and conservative allowlist, no cloud on uncertainty | NOT VERIFIED |
| Unsafe generated image | Quarantine, independent evaluated moderation, strict validation, no display/print until approval | NOT VERIFIED |
| Secret exposure | Root-owned protected config, backend only, redacted logs, no browser/args | Config template only; not Linux-tested |
| Cost/quota exhaustion | Cloud off, no paid calls, daily caps, no automatic failover/retry | Config defaults only; app enforcement not verified |
| Duplicate/replayed print | Request IDs/deduplication, one label, explicit retry semantics, status distinction | NOT VERIFIED |
| Persistent child data | Volatile processing, cleanup on cancel/error/crash, history off | NOT VERIFIED |
| Network exposure | Loopback binding, firewall/auth for any future remote access | systemd/config templates; not runtime-tested |
| Physical injury | Adult supervision and measured assessment; no unverified display bracket | No CAD/hardware assessment |

## Required abuse-case tests

Test direct API, thumbnail, history, reprint and print bypass; expired/replayed/hash-mismatched approval; unauthorized admin/CSRF; rate-limit and restart; moderation timeout/error; invalid/oversized image; duplicate/retried print; cancellation; logs/diagnostic export; secret permissions and browser absence; provider disable and blocked-egress modes. Use benign/synthetic test cases only. All such tests remain NOT TESTED here.

## Residual risk and release decision

No child-facing live mode until application security, independent moderation evaluation, physical safety, privacy and institutional approvals are complete. No security certification or formal pen test is claimed. Kiosk mode is only a usability measure, not a sandbox.
