import { resolveSafeIntent } from "../safety/fixtures";
import { approveOfflineFixture, getValidatedClassifier, screenQuarantinedBytes } from "../safety/outputGate";
import type { Locale } from "../shared/contracts";
import type { CloudflareFluxAdapter } from "./cloudflareFlux";
import type { ModelScopeQwenImageAdapter } from "./modelScopeQwenImage";

type Source =
  | { kind: "offline" }
  | { kind: "cloudflare"; adapter: Pick<CloudflareFluxAdapter, "generate"> }
  | { kind: "modelscope"; adapter: Pick<ModelScopeQwenImageAdapter, "generateReviewedFixture"> };

export async function generateSticker(
  prompt: string, locale: Locale, requestId: string, source: Source = { kind: "offline" },
) {
  const intent = resolveSafeIntent(prompt, locale);
  if (!intent.ok) return { status: "rejected", reason: intent.reason } as const;
  const { fixture } = intent;
  if (source.kind === "offline") {
    const approval = approveOfflineFixture(fixture.id, requestId);
    if (!approval) return { status: "blocked", reason: "fixture-unavailable" } as const;
    return { status: "approved", fixture, approval } as const;
  }

  const classifier = getValidatedClassifier();
  if (!classifier) return { status: "blocked", reason: "classifier-unavailable" } as const;
  try {
    if (source.kind === "modelscope") {
      // Metadata only; do not download output URLs or disclose task IDs.
      await source.adapter.generateReviewedFixture(fixture.id);
      return { status: "quarantined" } as const;
    }
    const image = await source.adapter.generate(`Simple ${fixture.id} sticker, monochrome line art on white, no text.`);
    return await screenQuarantinedBytes(image.imageBytes, classifier);
  } catch {
    return { status: "blocked", reason: "provider-error" } as const;
  }
}
