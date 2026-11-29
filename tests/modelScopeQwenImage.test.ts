import { describe, expect, it, vi } from "vitest";
import {
  ModelScopeAdapterError,
  ModelScopeQwenImageAdapter,
} from "../src/generation/modelScopeQwenImage";

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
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

describe("ModelScope Qwen Image protocol adapter (mock transport only)", () => {
  it("is disabled by default and has no implicit network transport", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const disabled = new ModelScopeQwenImageAdapter({ fetcher });
    await expect(disabled.generateReviewedFixture("cat")).rejects.toMatchObject({ code: "disabled" });

    const missingTransport = new ModelScopeQwenImageAdapter({ enabled: true, accessToken: "test-token" });
    await expect(missingTransport.generateReviewedFixture("cat")).rejects.toMatchObject({
      code: "transport_unavailable",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("submits the fixed model prompt, polls the documented async task, and returns quarantined metadata only", async () => {
    const { calls, fetcher } = fakeTransport([
      response({ task_id: "task_123" }, 202),
      response({ task_status: "PENDING" }),
      response({ task_status: "SUCCEED", output_images: ["https://cdn.modelscope.cn/result/opaque.png"] }),
    ]);
    const adapter = new ModelScopeQwenImageAdapter({
      enabled: true,
      accessToken: "test-token",
      fetcher,
      pollIntervalMs: 0,
      maxPollAttempts: 3,
    });

    const result = await adapter.generateReviewedFixture("cat");
    expect(result).toEqual({
      status: "quarantined",
      moderation: "unavailable",
      model: "Qwen/Qwen-Image",
      taskId: "task_123",
      outputCount: 1,
    });
    expect(JSON.stringify(result)).not.toContain("cdn.modelscope.cn");
    expect(calls).toHaveLength(3);

    expect(calls[0].url).toBe("https://api-inference.modelscope.ai/v1/images/generations");
    const submitHeaders = new Headers(calls[0].init.headers);
    expect(submitHeaders.get("authorization")).toBe("Bearer test-token");
    expect(submitHeaders.get("x-modelscope-async-mode")).toBe("true");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      model: "Qwen/Qwen-Image",
      prompt: "Simple friendly cat sticker, centered monochrome line art, bold black outlines, white background, no text.",
    });

    expect(calls[1].url).toBe("https://api-inference.modelscope.ai/v1/tasks/task_123");
    expect(new Headers(calls[1].init.headers).get("x-modelscope-task-type")).toBe("image_generation");
    expect(calls.every((call) => call.url.startsWith("https://api-inference.modelscope.ai/"))).toBe(true);
  });

  it("does not submit user-provided or unknown fixture prompts", async () => {
    const { calls, fetcher } = fakeTransport([]);
    const adapter = new ModelScopeQwenImageAdapter({
      enabled: true,
      accessToken: "test-token",
      fetcher,
    });
    await expect(adapter.generateReviewedFixture("custom-user-prompt")).rejects.toMatchObject({
      code: "invalid_response",
    });
    expect(calls).toHaveLength(0);
  });

  it.each([
    [401, "credentials"],
    [403, "credentials"],
    [429, "quota"],
    [503, "provider_unavailable"],
  ] as const)("maps HTTP %s to a safe error code", async (status, code) => {
    const { fetcher } = fakeTransport([response({ message: "provider detail not shown" }, status)]);
    const adapter = new ModelScopeQwenImageAdapter({
      enabled: true,
      accessToken: "test-token",
      fetcher,
      pollIntervalMs: 0,
    });
    await expect(adapter.generateReviewedFixture("flower")).rejects.toMatchObject({ code });
  });

  it("fails closed on malformed task responses, bad output URLs, failed tasks, and polling exhaustion", async () => {
    const invalidTask = fakeTransport([response({ task_id: "task_123" }), response({ task_status: "SUCCEED" })]);
    const invalidAdapter = new ModelScopeQwenImageAdapter({
      enabled: true,
      accessToken: "test-token",
      fetcher: invalidTask.fetcher,
      pollIntervalMs: 0,
    });
    await expect(invalidAdapter.generateReviewedFixture("star")).rejects.toMatchObject({
      code: "invalid_response",
    });

    const nonHttps = fakeTransport([
      response({ task_id: "task_123" }),
      response({ task_status: "SUCCEED", output_images: ["http://127.0.0.1/image.png"] }),
    ]);
    const nonHttpsAdapter = new ModelScopeQwenImageAdapter({
      enabled: true,
      accessToken: "test-token",
      fetcher: nonHttps.fetcher,
      pollIntervalMs: 0,
    });
    await expect(nonHttpsAdapter.generateReviewedFixture("star")).rejects.toMatchObject({
      code: "invalid_response",
    });

    const failed = fakeTransport([response({ task_id: "task_123" }), response({ task_status: "FAILED" })]);
    const failedAdapter = new ModelScopeQwenImageAdapter({
      enabled: true,
      accessToken: "test-token",
      fetcher: failed.fetcher,
      pollIntervalMs: 0,
    });
    await expect(failedAdapter.generateReviewedFixture("star")).rejects.toMatchObject({
      code: "provider_failed",
    });

    const pending = fakeTransport([
      response({ task_id: "task_123" }),
      response({ task_status: "RUNNING" }),
      response({ task_status: "PENDING" }),
    ]);
    const pendingAdapter = new ModelScopeQwenImageAdapter({
      enabled: true,
      accessToken: "test-token",
      fetcher: pending.fetcher,
      pollIntervalMs: 0,
      maxPollAttempts: 2,
    });
    await expect(pendingAdapter.generateReviewedFixture("star")).rejects.toMatchObject({
      code: "timeout",
    });
  });

  it("honors cancellation during polling without retrying submission", async () => {
    const controller = new AbortController();
    let calls = 0;
    const fetcher: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) return response({ task_id: "task_123" });
      controller.abort();
      return response({ task_status: "PENDING" });
    };
    const adapter = new ModelScopeQwenImageAdapter({
      enabled: true,
      accessToken: "test-token",
      fetcher,
      pollIntervalMs: 0,
      maxPollAttempts: 3,
    });
    await expect(adapter.generateReviewedFixture("robot", controller.signal)).rejects.toBeInstanceOf(
      ModelScopeAdapterError,
    );
    expect(calls).toBe(2);
  });
});
