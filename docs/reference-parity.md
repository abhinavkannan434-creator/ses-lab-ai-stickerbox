# Reference parity and licensing research status

**Research status:** Partial official-document research was completed 2026-11-29 for ModelScope API-Inference, Cloudflare pricing and the KNAON Pi driver guide (findings below). No web/Git source for `sticker-dream` or official Stickerbox feature documents were reviewed; exact upstream commit, source layout/license and commercial public feature set remain **unknown**. No feature-parity claim is made.

## References to investigate

- `https://github.com/wesbos/sticker-dream` — project requirements cite hold-to-talk (up to 15 seconds), Whisper, Google Imagen, browser preview, automatic thermal printing and cancellation. These are user-provided reference descriptions, not independently verified implementation details. The upstream README reportedly describes macOS USB support, not a finished Raspberry Pi port; verify directly.
- `https://stickerbox.com/` — commercial inspiration. Publicly documented functions have not been reviewed in this task. Do not infer features or copy branding/design/assets.
- `https://knaon.com/blogs/knaon-y813-bt/how-to-use-printer-on-linux-raspberrypi-via-usb-cable` — official guide checked 2026-11-29. It states the linked Ver1.1.1 `.run` driver is for aarch64 Raspberry Pi only and documents interactive install/desktop printer setup. Driver binary integrity/license and unattended install support remain unverified.
- [ModelScope API-Inference intro](https://www.modelscope.cn/docs/model-service/API-Inference/intro.md), [limits](https://www.modelscope.cn/docs/model-service/API-Inference/limits.md), and official [Qwen/Qwen-Image model page](https://www.modelscope.cn/models/Qwen/Qwen-Image) — findings and account-level caveats are recorded in [provider approval](provider-approval.md). Z-Image-Turbo hosted demo does not establish API-Inference support.
- [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) — 2026-11-29 documentation snapshot described in [provider approval](provider-approval.md); not account eligibility or a guarantee of continued free availability.

## Required follow-up before reuse or parity claims

1. Review the official source repository and record exact commit SHA, branch/date, file layout, license file and relevant limitations. Do not rely on a repository summary or this requirements text as license evidence.
2. If no suitable explicit license is present, do not copy source, tests, assets, prompts or substantial expressive UI. Implement independently from high-level public functional descriptions. Obtain legal/IP review as appropriate.
3. Review commercial product's official documentation for each claimed public feature. Record citation, observed behavior, local implementation status and test evidence without copying its branding or proprietary design.
4. Inspect KNAON driver/package source from the vendor, checksum/signature/provenance, license and installer behavior before any setup. The guide currently states aarch64-only and links Ver1.1.1; do not assume unattended flags or redistribute proprietary files.
5. Add all included dependency/model/artwork notices to `THIRD_PARTY_NOTICES.md`, pin exact versions and retain obligations.

## Parity status (this checkout)

| Capability | Status |
|---|---|
| Hold-to-talk / local transcription | Requirements only; application behavior not verified in this task |
| Curated image/demo and monochrome preview | Not verified in this task |
| Print pipeline and cancellation | Not verified in this task |
| Multilingual safety and admin gates | Documentation requirements only; no implementation or test |
| Commercial gallery/reprint functions | Not researched and not implemented |
| Raspberry Pi driver compatibility | Guide says aarch64 only, links Ver1.1.1; device compatibility and driver binary remain NOT TESTED |
