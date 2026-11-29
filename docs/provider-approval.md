# Optional provider approval checklist

This checklist is a prerequisite, not approval evidence. Platform documentation facts below were reviewed on **2026-11-29**; account-specific access, quotas, legal/privacy review, moderation and live operation remain **NOT VERIFIED**. Candidate model availability or account creation does not establish a free, lawful or safe hosted service.

## Dated official-document findings (2026-11-29)

### ModelScope API-Inference

- The [intro guide](https://www.modelscope.cn/docs/model-service/API-Inference/intro.md) says API-Inference is free for registered ModelScope users and links official [registration](https://www.modelscope.cn/docs/accounts/registration) and [token management](https://www.modelscope.cn/docs/accounts/token) instructions. It also says an Alibaba Cloud account must be bound and must pass real-name authentication before API-Inference can be used ([binding](https://www.modelscope.cn/docs/accounts/aliyun-binding-and-authorization), [real-name requirements](https://help.aliyun.com/zh/account/real-name-authentication)).
- The official [limits page](https://www.modelscope.cn/docs/model-service/API-Inference/limits.md) describes dynamic rate/concurrency adjustment with platform load, aims to support single-concurrency use, and says model coverage is a changing subset. It directs users to the API-Inference badge/example on each model page. It does **not** give a stable per-account quota; a free platform policy is not proof of a user's Germany eligibility or usable quota.
- The [Qwen/Qwen-Image page](https://www.modelscope.cn/models/Qwen/Qwen-Image) documents `https://api-inference.modelscope.cn/v1/images/generations`, header `X-ModelScope-Async-Mode: true`, and asynchronous task polling. Exact payload/response and polling details must come from the current model-page example when implementing; no adapter or API call was tested here.
- The [Tongyi-MAI/Z-Image-Turbo page](https://www.modelscope.cn/models/Tongyi-MAI/Z-Image-Turbo) has a hosted inference demo, but the API-Inference marker and API route were not verified. A demo is not evidence of hosted API support.

### Cloudflare Workers AI pricing

- The official [pricing page](https://developers.cloudflare.com/workers-ai/platform/pricing/) checked on 2026-11-29 lists 10,000 Neurons/day free, with daily reset at 00:00 UTC. The Workers Free row says requests above the allocation require an upgrade; the page states that when a limit is exceeded, further operations fail. On Workers Paid, usage above the included free allocation is charged at $0.011 per 1,000 Neurons. Neurons vary with model and compute; actual per-image usage and account plan were not measured.
- This is a dated public pricing snapshot, not an unlimited/free guarantee for a particular model/account. No Paid plan, credits, payment or fallback is authorized.

## Provider-specific primary-source review

### ModelScope

- [x] Official API-Inference intro/limits and the Qwen/Qwen-Image and Z-Image-Turbo pages reviewed on 2026-11-29 (links above); findings are limited to what those pages document.
- [ ] Exact hosted model ID and API-Inference badge/example verified for this account; Z-Image-Turbo API support remains unverified.
- [ ] Germany/international eligibility and account terms verified.
- [x] Qwen/Qwen-Image image-generation endpoint and async header/task-polling mode documented on model page; exact live schema/polling workflow and implementation remain untested.
- [ ] Current account-specific quota/limits visible; Alibaba account binding and real-name authentication complete; no billable fallback/payment.
- [ ] Token creation method confirmed from current official instructions; least-privilege token scope for this image API still needs verification.
- [ ] Data recipient/location, retention, deletion, age terms and privacy/security terms reviewed.

### Cloudflare Workers AI (manual alternative only)

- [ ] Official pages reviewed: [sign-up](https://dash.cloudflare.com/sign-up), [API tokens](https://dash.cloudflare.com/profile/api-tokens), [FLUX.1 Schnell](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/), [pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/), [REST API](https://developers.cloudflare.com/workers-ai/get-started/rest-api/).
- [x] Official REST guide's documented token-creation flow, required custom-token scopes and Account ID requirement recorded (2026-11-29); no account token created or validated.
- [ ] Exact model/API schema, request limits and response image format verified.
- [x] Public pricing documentation checked 2026-11-29: 10,000 Neurons/day free; Free-plan excess operations fail/require upgrade; Workers Paid excess is $0.011/1,000 Neurons.
- [ ] Actual account plan, per-model Neuron use/availability and account usage verified; no billing/payment activation.
- [ ] Data processing, region, retention, deletion, age terms and privacy/security terms reviewed.

  The REST guide reviewed 2026-11-29 documents the dashboard flow **Workers AI → Use REST API → Create a Workers AI API Token**, with a prefilled token template and a separate Account ID. It states a manually-created custom token needs both `Workers AI - Read` and `Workers AI - Edit`. This documents the guide's stated requirement; no account token was created or tested.

## Cross-cutting gates

- [ ] Institution authorizes external processing for defined purpose; DPO/privacy/ethics review addresses lawful basis and age obligations.
- [ ] Adult-operated synthetic prompt only; no voice/audio, child data, photos, PII, employer/university confidential materials.
- [ ] Input screening and output moderation independently reviewed; if uncertain/unavailable/errors, block.
- [ ] App code reviewed for exact provider, no automatic fallback/retry/fixture substitution, timeout/rate limits/cancellation and strict output validation.
- [ ] One-call cap and spending/quota observation verified; an adult explicitly authorizes each smoke test.
- [ ] Cloud and print remain disabled except in the separately approved test invocation; logs do not reveal token/content.
- [ ] Token stored only using local `sudo bash scripts/configure.sh`; file permissions verified on Linux.
- [ ] Revocation, rotation, rollback and post-test quota/usage check completed.

## Current status

The dated platform-document facts above were reviewed, but no provider account was inspected and no API request was made. Germany eligibility, account-specific quota, hosted availability for this account, ModelScope token permissions, data locations/retention, terms, child-use approval and output moderation remain unverified. Cloudflare's documented token template/scopes are not a tested account authorization. Do not enable live mode until applicable checks have evidence and the application is implemented. `scripts/configure.sh` stores a selected provider/model and credential only; it does not prove entitlement or make a request.
