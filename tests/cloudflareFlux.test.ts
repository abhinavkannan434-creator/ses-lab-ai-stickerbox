import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  CloudflareFluxAdapter,
  MAX_CLOUDFLARE_IMAGE_BYTES,
  type CloudflareFluxOptions,
} from "../src/generation/cloudflareFlux";

const ACCOUNT_ID = "0123456789abcdef0123456789abcdef";
const TOKEN = "synthetic-test-token";
const MODEL = "@cf/black-forest-labs/flux-1-schnell";

const jsonResponse = (body: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...extraHeaders },
  });

function fakeTransport(responses: Response[]) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetcher: typeof fetch = async (input, init = {}) => {
    calls.push({ url: String(input), init });
    const result = responses.shift();
    if (!result) throw new Error("Unexpected request");
    return result;
  };
  return { calls, fetcher };
}

function adapter(fetcher: typeof fetch, options: Partial<CloudflareFluxOptions> = {}) {
  return new CloudflareFluxAdapter({
    enabled: true,
    accountId: ACCOUNT_ID,
    apiToken: TOKEN,
    fetcher,
    ...options,
  });
}

describe("Cloudflare FLUX.1 Schnell protocol adapter (mock transport only)", () => {
  it("is disabled by default and has no implicit network transport", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const disabled = new CloudflareFluxAdapter({ fetcher, accountId: ACCOUNT_ID, apiToken: TOKEN });
    await expect(disabled.generate("a flower")).rejects.toMatchObject({ code: "disabled" });

    const noTransport = new CloudflareFluxAdapter({ enabled: true, accountId: ACCOUNT_ID, apiToken: TOKEN });
    await expect(noTransport.generate("a flower")).rejects.toMatchObject({ code: "transport_unavailable" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("posts the documented account/model request and returns bounded quarantined bytes only", async () => {
    const imageBytes = Buffer.from("synthetic image payload");
    const { calls, fetcher } = fakeTransport([
      jsonResponse({ success: true, result: { image: imageBytes.toString("base64") } }),
    ]);

    const result = await adapter(fetcher).generate("a reviewed flower sticker", 8);
    expect(result).toMatchObject({
      status: "quarantined",
      moderation: "unavailable",
      provider: "cloudflare-workers-ai",
      model: MODEL,
      byteLength: imageBytes.length,
      sha256: createHash("sha256").update(imageBytes).digest("hex"),
    });
    expect(Buffer.from(result.imageBytes)).toEqual(imageBytes);
    expect(result.imageBytes.byteLength).toBeLessThanOrEqual(MAX_CLOUDFLARE_IMAGE_BYTES);
    expect(JSON.stringify({ ...result, imageBytes: undefined })).not.toContain("synthetic image payload");

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(
      `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/ai/run/${MODEL}`,
    );
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.redirect).toBe("error");
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(headers.get("content-type")).toBe("application/json");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      prompt: "a reviewed flower sticker",
      steps: 8,
    });
  });

  it("rejects malformed configuration and input before any request", async () => {
    const { calls, fetcher } = fakeTransport([]);
    await expect(new CloudflareFluxAdapter({
      enabled: true,
      accountId: "bad-account",
      apiToken: TOKEN,
      fetcher,
    }).generate("flower")).rejects.toMatchObject({ code: "invalid_configuration" });

    await expect(new CloudflareFluxAdapter({
      enabled: true,
      accountId: ACCOUNT_ID,
      apiToken: "",
      fetcher,
    }).generate("flower")).rejects.toMatchObject({ code: "missing_credentials" });

    const live = adapter(fetcher);
    for (const [prompt, steps] of [
      ["", undefined],
      [" ".repeat(1), undefined],
      ["x".repeat(2049), undefined],
      ["flower", 0],
      ["flower", 9],
      ["flower", 1.5],
    ] as const) {
      await expect(live.generate(prompt, steps)).rejects.toMatchObject({ code: "invalid_input" });
    }
    expect(calls).toHaveLength(0);
  });

  it.each([
    [401, "credentials"],
    [403, "credentials"],
    [402, "quota"],
    [429, "quota"],
    [503, "provider_unavailable"],
    [400, "provider_failed"],
  ] as const)("maps HTTP %s to a safe error", async (status, code) => {
    const { fetcher } = fakeTransport([jsonResponse({ errors: [{ message: "provider detail" }] }, status)]);
    await expect(adapter(fetcher).generate("flower")).rejects.toMatchObject({ code });
  });

  it("handles quota and provider errors in the REST envelope and validates response identity", async () => {
    for (const [body, code] of [
      [{ success: false, errors: [{ code: 429, message: "limit reached" }] }, "quota"],
      [{ success: false, errors: [{ code: 1000, message: "internal detail" }] }, "provider_failed"],
      [{ success: true, account_id: "ffffffffffffffffffffffffffffffff", result: { image: "YQ==" } }, "invalid_response"],
      [{ success: true, result: { model: "another/model", image: "YQ==" } }, "invalid_response"],
      [{ success: true, provider: "another-provider", result: { image: "YQ==" } }, "invalid_response"],
    ] as const) {
      const { fetcher } = fakeTransport([jsonResponse(body)]);
      await expect(adapter(fetcher).generate("flower")).rejects.toMatchObject({ code });
    }
  });

  it("rejects malformed base64, oversized response bodies, and non-JSON responses", async () => {
    const invalidBase64 = fakeTransport([jsonResponse({ success: true, result: { image: "not base64!" } })]);
    await expect(adapter(invalidBase64.fetcher).generate("flower")).rejects.toMatchObject({
      code: "invalid_response",
    });

    const oversized = fakeTransport([
      jsonResponse(
        { success: true, result: { image: "YQ==" } },
        200,
        { "content-length": String(MAX_CLOUDFLARE_IMAGE_BYTES * 2) },
      ),
    ]);
    await expect(adapter(oversized.fetcher).generate("flower")).rejects.toMatchObject({
      code: "output_too_large",
    });

    const nonJson = fakeTransport([
      new Response("not json", { headers: { "content-type": "text/plain" } }),
    ]);
    await expect(adapter(nonJson.fetcher).generate("flower")).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("maps caller cancellation and request deadlines without retrying", async () => {
    const controller = new AbortController();
    let calls = 0;
    const abortingFetch: typeof fetch = async () => {
      calls += 1;
      controller.abort();
      throw new DOMException("cancelled test request", "AbortError");
    };
    await expect(adapter(abortingFetch).generate("flower", undefined, controller.signal)).rejects.toMatchObject({
      code: "cancelled",
    });
    expect(calls).toBe(1);

    const timeoutFetch: typeof fetch = (_input, init = {}) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new DOMException("timeout", "AbortError")), { once: true });
      });
    await expect(adapter(timeoutFetch, { timeoutMs: 10 }).generate("flower")).rejects.toMatchObject({
      code: "timeout",
    });
  });
});
