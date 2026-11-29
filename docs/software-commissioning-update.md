# Software commissioning update

Scope: printer authorization and interruption recovery, based on `5e65f4ac87669deb1c5c42f76bae46dbd7e52ec4`. CAD and deployment assets are unchanged.

- Capture the exact authenticated adult session and revalidate it before CUPS reservation/dispatch and before physical-output confirmation, including after asynchronous preflight. Expired, logged-out or replaced sessions fail closed.
- Adult controls can discover an existing reserved/submitted/processing/held/stopped/unknown job or a queue-completed job whose output has not been observed. Inspecting recovery performs only GET requests. It never submits or retries a label automatically.
- Queue completion remains distinct from observed physical output. Ambiguous submissions require an adult to inspect the real queue; do not retry.
- Added regression tests for expiry during asynchronous authorization, revoked dispatch, restart recovery, and a browser recovery view using synthetic HTTP responses.

Validation: full dependency installation, Vitest, Playwright and Raspberry Pi commissioning have not been executed in the assistant environment. Run the existing GitHub CI application job or `corepack pnpm install --frozen-lockfile`, then `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm build`, `corepack pnpm smoke`, and `corepack pnpm test:e2e` in an authorized environment. No live AI API, physical print, or child use is approved by this change. Live generation remains disabled pending independently validated moderation and provider approval.
