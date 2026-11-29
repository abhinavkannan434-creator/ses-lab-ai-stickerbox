import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/server/app";
import type { StickerJob } from "../src/shared/contracts";

const requestId = () => `test-${randomUUID()}`;
const postJson = (path: string, value: unknown, headers: HeadersInit = {}) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(value),
  });

async function createJob(prompt = "a cat", locale: "en" | "de" = "en"): Promise<StickerJob> {
  const response = await postJson("/api/jobs", { requestId: requestId(), prompt, locale });
  expect(response.status).toBe(201);
  return (await response.json()) as StickerJob;
}

describe("offline demo API", () => {
  beforeEach(() => { vi.stubEnv("ASR_PROVIDER", "unavailable"); });
  afterEach(() => vi.unstubAllEnvs());
  it("reports mock-only mode and unavailable ASR/moderation", async () => {
    const response = await app.request("/api/health");
    const body = await response.json();
    expect(body).toMatchObject({
      imageProvider: "mock",
      liveProviders: "disabled",
      asr: { available: false },
      moderation: { available: false },
      printing: { mode: "mock-only", physicalOutput: false },
      history: "off",
    });
  });

  it("creates a preview from a reviewed fixture without echoing or persisting the prompt", async () => {
    const marker = "a cat";
    const response = await postJson("/api/jobs", { requestId: requestId(), prompt: marker, locale: "en" });
    expect(response.status).toBe(201);
    const job = (await response.json()) as StickerJob;
    expect(job.fixture).toMatchObject({ id: "cat", label: "DEMO • PRE-GENERATED" });
    expect(job.physicalOutput).toBe(false);
    expect(JSON.stringify(job)).not.toContain(marker);

    const preview = await app.request(job.fixture.previewUrl);
    expect(preview.status).toBe(200);
    expect(preview.headers.get("content-type")).toBe("image/png");
    const raster = Buffer.from(await preview.arrayBuffer());
    expect(raster.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect([raster.readUInt32BE(16), raster.readUInt32BE(20)]).toEqual([400, 400]);
    const print = await postJson(`/api/jobs/${job.id}/print`, { idempotencyKey: requestId() });
    expect((await print.json()).rasterHash).toBe((await import("node:crypto")).createHash("sha256").update(raster).digest("hex"));
  });

  it("reuses the same request ID and rejects reuse for another idea", async () => {
    const id = requestId();
    const first = await postJson("/api/jobs", { requestId: id, prompt: "a flower", locale: "en" });
    const original = (await first.json()) as StickerJob;
    const duplicate = await postJson("/api/jobs", { requestId: id, prompt: "a flower", locale: "en" });
    expect(duplicate.status).toBe(200);
    expect((await duplicate.json()).id).toBe(original.id);

    const conflict = await postJson("/api/jobs", { requestId: id, prompt: "a cat", locale: "en" });
    expect(conflict.status).toBe(409);
  });

  it("refuses unknown, unsafe, and malformed payloads", async () => {
    for (const prompt of ["draw a unicorn", "a cat with a weapon", "a cat child@example.test"]) {
      const response = await postJson("/api/jobs", { requestId: requestId(), prompt, locale: "en" });
      expect(response.status).toBe(422);
    }
    const extra = await postJson("/api/jobs", {
      requestId: requestId(),
      prompt: "a cat",
      locale: "en",
      provider: "cloud",
    });
    expect(extra.status).toBe(400);
  });

  it("cancels a job, removes its preview, and blocks printing", async () => {
    const job = await createJob();
    const cancelled = await postJson(`/api/jobs/${job.id}/cancel`, {});
    expect(cancelled.status).toBe(200);
    expect((await cancelled.json()).status).toBe("cancelled");
    expect((await app.request(job.fixture.previewUrl)).status).toBe(404);
    const print = await postJson(`/api/jobs/${job.id}/print`, { idempotencyKey: requestId() });
    expect(print.status).toBe(409);
  });

  it("simulates at most one print and never claims physical output", async () => {
    const job = await createJob("eine Blume", "de");
    const key = requestId();
    const first = await postJson(`/api/jobs/${job.id}/print`, { idempotencyKey: key });
    expect(first.status).toBe(201);
    const result = await first.json();
    expect(result).toMatchObject({ status: "mocked", physicalOutput: false });
    expect(result.message).toContain("No printer was contacted");

    const retry = await postJson(`/api/jobs/${job.id}/print`, { idempotencyKey: key });
    expect(retry.status).toBe(200);
    expect((await retry.json()).mockPrintId).toBe(result.mockPrintId);
    const duplicate = await postJson(`/api/jobs/${job.id}/print`, { idempotencyKey: requestId() });
    expect(duplicate.status).toBe(409);
  });

  it("does not claim local speech recognition or expose privileged routes", async () => {
    const asr = await app.request("/api/asr", { method: "POST" });
    expect(asr.status).toBe(503);
    expect(await asr.json()).toMatchObject({ error: { code: "asr_unavailable" } });
    expect((await app.request("/api/admin/settings")).status).toBe(401);
  });

  it("rejects cross-origin state changes", async () => {
    const response = await postJson(
      "/api/jobs",
      { requestId: requestId(), prompt: "a cat", locale: "en" },
      { origin: "https://not-local.example" },
    );
    expect(response.status).toBe(403);
  });
});
