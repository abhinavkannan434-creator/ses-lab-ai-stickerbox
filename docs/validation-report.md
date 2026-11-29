# Validation report

## Incremental development checks — 2026-11-29

The adult-control page was served unchanged on an ephemeral loopback port with
synthetic API responses. An integrated-browser test opened the locked page,
submitted a synthetic PIN, observed the unlocked state, logged out, observed
the locked state again and verified an empty PIN input (PASS). This tested the
browser interaction, **not** scrypt, Linux file ownership, or a real Hono session.
The authentication regression tests must also pass in the approved Node runtime.

A second browser run against synthetic printer responses initially failed:
the preview reset handler was scoped inside the sign-in callback. After fixing
its scope, the page displayed a decoded PNG, sent exactly one simulated submit
on explicit confirmation, reported **physical output not confirmed**, and
locked again on logout (PASS). The locked adult page had a visible unlock
button and no horizontal overflow at 800×480, 1280×720, 1920×1080 and 390×844.
This was not a full kiosk, CUPS, hardware, or end-to-end authentication test.

The six checked-in sticker fixtures all parsed as XML and their canonical
SHA-256 digests matched the application manifest. Default configuration was
checked for mock images and disabled cloud, print and history settings. These
are static checks, not evaluation of a live image classifier.

The original ten Bash scripts had CRLF endings. After normalization, an
additional check caught CRLF in three newly added scripts. The final byte
check found LF-only contents, a shebang and no BOM in all 13 scripts.
The host could not start `npm test` (exit 1: command not found); this is a
toolchain failure, not a passing or failing application assertion.

### Historical baseline (before the incremental changes above)

**Report date:** 2026-11-29. **Scope:** README, notices, deployment scripts (excluding `scripts/build-cad.sh`, outside this task), systemd, config, GitHub workflow and documentation. No commit, push, publication, target hardware, provider inference API request or app implementation was performed by this task.

## Repository evidence

- The initial inventory contained `AGENTS.md` only; a partial `package.json`/source scaffold appeared during concurrent integration. At handoff, the manifest had no pinned `packageManager`, no `pnpm-lock.yaml`, and no required offline `smoke`, lint or e2e scripts. No Git repository or verified full app workflow was available to this task.
- Current execution environment is Windows; `bash`, Node.js/npm, Git, ShellCheck and shfmt were unavailable when checked. WSL is not installed. No Linux systemd, Pi, CUPS, audio/display/printer hardware or provider credentials were available.
- This means the Linux scripts and units could not be executed or validated by their native tools here. A Windows Python launcher was present but could not start, so Python/YAML static checks were also unavailable.
- `sticker-dream` source SHA/license/layout and Stickerbox feature documents remain unresearched. Official ModelScope API-Inference intro/limits, Cloudflare pricing and KNAON guide were reviewed 2026-11-29; account-specific access, exact live protocol execution, provider data terms and KNAON driver binary details remain unverified.

## Deliverables implemented

- `scripts/install.sh`: preflight and locked app-install contract; refuses missing lockfile/package-manager/offline-smoke contract. It does not install OS packages or perform hardware/provider actions.
- `scripts/doctor.sh`: best-effort read-only OS/network-route/audio/display/CUPS reports, redacts credentials, does not call APIs or print. Route presence is not internet reachability.
- `scripts/configure.sh`: local root/TTY-only hidden credential prompts, root-only systemd environment file, cloud/print/paid defaults remain disabled; no API call.
- `scripts/test-hardware.sh`: explicit adult-gated action wrappers; the current package manifest has no audio/print/live test commands and no such command was executed.
- `scripts/update.sh`, `scripts/uninstall.sh`, `scripts/kiosk.sh`, shared helper, deployment defaults and hardened systemd templates.
- Documentation includes the operational sequence, hazards, privacy, threat model, safety, provider checklist, reference-parity research status and rollback.

## Test evidence

| Check | Result | Evidence/limitation |
|---|---|---|
| Read AGENTS.md completely | Completed | Read in bounded ranges because full tool response exceeded limit |
| Official provider/vendor documentation review | **PASS (documentation only)** | ModelScope intro/limits, Cloudflare pricing/REST guide and KNAON guide checked 2026-11-29; Qwen endpoint/async details incorporated from supplied verified model-page findings |
| PowerShell static file/default/link/Markdown check | **PASS** | 26 requested deliverables exist; defaults are safe; local Markdown links and fences, README final section, config prompt and CI network-isolation marker pass |
| Inspect tracked/worktree status | Not applicable | Directory was not a Git repository |
| `for script in scripts/*.sh; do bash -n "$script"; done` | **NOT RUN** | Bash unavailable in current Windows environment |
| ShellCheck / systemd-analyze | **NOT RUN** | Tools unavailable |
| `scripts/install.sh --preflight` | **NOT RUN** | Bash unavailable; expected blocked due missing package-manager pin, lockfile and smoke contract |
| Install/repeat/update/uninstall | **NOT RUN** | No Linux systemd target or application; no changes to host made |
| Unit/integration/browser/CI tests | **NOT RUN** | No Linux execution; current package scripts do not satisfy the required CI contract |
| Secrets scan / dependency/license scan | **NOT RUN** | No Git and no dependency tree; manually avoided example secrets |
| Pi ARM64, ASR, UI, mock print, real printer | **NOT TESTED** | No target; app behavior was outside this task and not executed |
| ModelScope/Cloudflare API/quota | **NOT TESTED** | No account inspected and no API request; only cited platform docs/pricing reviewed |
| Mechanical fit, thermal, vibration, physical safety | **NOT TESTED** | No hardware measurements or physical assessment |

No check is reported PASS for deployment, application, physical safety, provider access or child-use readiness. The GitHub workflow is configured to fail when the required pnpm lockfile/package contract is absent; no CI run or result is claimed.

## Release blockers

1. Complete and license-review the application, source, lockfile, curated assets, backend safety gates and test suite.
2. Run shell syntax/ShellCheck/systemd verification on Linux; test install/repeat/update/uninstall in disposable Debian/Raspberry Pi OS and ARM64.
3. Implement and independently test local ASR, demo workflow, output moderation, adult authorization, privacy deletion, print adapter and one-job limits.
4. Review/complete modular CAD and measurement worksheet; perform physical fit, stability, temperature and access assessment.
5. Verify current account/model-specific provider availability and quota, exact asynchronous polling schema, token permissions, terms/data locations and regional eligibility before any live setup.
6. Obtain institutional privacy/ethics and child safety approval before any child use.
