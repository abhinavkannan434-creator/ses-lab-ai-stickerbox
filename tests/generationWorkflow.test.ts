import { afterEach, describe, expect, it, vi } from "vitest";
import { generateSticker } from "../src/generation/workflow";
import * as gate from "../src/safety/outputGate";
import type { QuarantinedCloudflareImage } from "../src/generation/cloudflareFlux";

const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
const image: QuarantinedCloudflareImage = {
  status: "quarantined", moderation: "unavailable", provider: "cloudflare-workers-ai",
  model: "@cf/black-forest-labs/flux-1-schnell", imageBytes: pixel, byteLength: pixel.byteLength, sha256: "",
};
const cloud = () => ({ kind: "cloudflare", adapter: { generate: vi.fn().mockResolvedValue(image) } }) as const;
const scope = () => ({
  kind: "modelscope", adapter: { generateReviewedFixture: vi.fn().mockResolvedValue({ taskId: "private" }) },
}) as const;

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("generation workflow", () => {
  it("binds reviewed fixture approval to the job, policy and actual bytes", async () => {
    const result = await generateSticker("eine Katze", "de", "job");
    if (result.status !== "approved") throw new Error("expected offline approval");
    const { approval } = result;
    expect(approval.fixtureId).toBe("cat");
    expect(gate.readApprovedPreview(approval, "job")).toBeDefined();
    expect(gate.readApprovedPreview(approval, "different-job")).toBeUndefined();
    expect(gate.readApprovedPreview({ ...approval, fixtureId: "flower" }, "job")).toBeUndefined();
    expect(gate.readApprovedPreview({ ...approval, sha256: "" }, "job")).toBeUndefined();
  });

  it("does not dispatch either adapter without a validated classifier", async () => {
    const c = cloud(), m = scope();
    for (const source of [c, m]) {
      expect(await generateSticker("cat", "en", "job", source))
        .toEqual({ status: "blocked", reason: "classifier-unavailable" });
    }
    expect(c.adapter.generate).not.toHaveBeenCalled();
    expect(m.adapter.generateReviewedFixture).not.toHaveBeenCalled();
  });

  it("never releases metadata, and does not send unmatched prompts to adapters", async () => {
    const classify = vi.fn();
    vi.spyOn(gate, "getValidatedClassifier").mockReturnValue({ classify });
    const source = scope();
    expect((await generateSticker("cat and dog", "en", "job", source)).status).toBe("rejected");
    expect(source.adapter.generateReviewedFixture).not.toHaveBeenCalled();
    expect(await generateSticker("eine Katze", "de", "job", source)).toEqual({ status: "quarantined" });
    expect(source.adapter.generateReviewedFixture).toHaveBeenCalledWith("cat");
    expect(classify).not.toHaveBeenCalled();
  });

  it.each([
    ["allow", { status: "quarantined" }],
    ["deny", { status: "blocked", reason: "not-approved" }],
    ["uncertain", { status: "blocked", reason: "not-approved" }],
    ["invalid", { status: "blocked", reason: "not-approved" }],
  ])("returns no preview or bytes for classifier verdict %s", async (verdict, expected) => {
    const classify = vi.fn().mockResolvedValue(verdict);
    vi.spyOn(gate, "getValidatedClassifier").mockReturnValue({ classify });
    expect(await generateSticker("eine Katze", "de", "job", cloud())).toEqual(expected);
    expect(classify).toHaveBeenCalledWith(image.imageBytes, expect.any(AbortSignal));
  });

  it("redacts classifier failures", async () => {
    vi.spyOn(gate, "getValidatedClassifier").mockReturnValue({
      classify: vi.fn().mockRejectedValue(new Error("private diagnostic")),
    });

    it("rejects unknown formats and excessive dimensions before classification", async () => {
      const classify = vi.fn();
      const wide = Buffer.from(pixel);
      wide.writeUInt32BE(5000, 16);
      for (const candidate of [Buffer.alloc(64), wide]) {
        expect(await gate.screenQuarantinedBytes(candidate, { classify }))
          .toEqual({ status: "blocked", reason: "invalid-image" });
      }
      expect(classify).not.toHaveBeenCalled();
    });
    expect(await generateSticker("cat", "en", "job", cloud()))
      .toEqual({ status: "blocked", reason: "classifier-error" });
  });

  it("aborts and blocks even when the classifier never settles", async () => {
    vi.useFakeTimers();
    const classify = vi.fn<gate.IndependentClassifier["classify"]>(() => new Promise(() => {}));
    vi.spyOn(gate, "getValidatedClassifier").mockReturnValue({ classify });
    const pending = generateSticker("cat", "en", "job", cloud());
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ status: "blocked", reason: "classifier-timeout" });
    expect(classify.mock.calls[0][1].aborted).toBe(true);
  });
});
