import { reviewedFixtures } from "../safety/fixtures";

const API_BASE = "https://api-inference.modelscope.ai";
export const MODELSCOPE_MODELS = ["Qwen/Qwen-Image", "Tongyi-MAI/Z-Image-Turbo"] as const;
type ModelScopeModel = typeof MODELSCOPE_MODELS[number];

const promptsByFixture: Readonly<Record<string, string>> = {
  apple: "Simple friendly apple sticker, centered monochrome line art, bold black outlines, white background, no text.",
  cat: "Simple friendly cat sticker, centered monochrome line art, bold black outlines, white background, no text.",
  flower: "Simple flower sticker, centered monochrome line art, bold black outlines, white background, no text.",
  rainbow: "Simple rainbow sticker, centered monochrome line art, bold black outlines, white background, no text.",
  robot: "Simple friendly robot sticker, centered monochrome line art, bold black outlines, white background, no text.",
  star: "Simple shining star sticker, centered monochrome line art, bold black outlines, white background, no text.",
};

export type ModelScopeErrorCode =
  | "disabled"
  | "missing_token"
  | "transport_unavailable"
  | "cancelled"
  | "quota"
  | "credentials"
  | "provider_unavailable"
  | "provider_failed"
  | "invalid_response"
  | "timeout";

export class ModelScopeAdapterError extends Error {
  constructor(readonly code: ModelScopeErrorCode) {
    super(`ModelScope Qwen Image request stopped: ${code}`);
    this.name = "ModelScopeAdapterError";
  }
}

export interface ModelScopeAdapterOptions {
  enabled?: boolean;
  model?: ModelScopeModel;
  accessToken?: string;
  /** Explicitly injected transport; this adapter never selects global fetch by default. */
  fetcher?: typeof fetch;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
  timeoutMs?: number;
}

export interface QuarantinedImageTask {
  status: "quarantined";
  moderation: "unavailable";
  model: ModelScopeModel;
  taskId: string;
  outputCount: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseOutputCount(value: unknown): number {
  if (!Array.isArray(value) || value.length < 1 || value.length > 4) {
    throw new ModelScopeAdapterError("invalid_response");
  }
  for (const candidate of value) {
    if (typeof candidate !== "string") throw new ModelScopeAdapterError("invalid_response");
    try {
      const url = new URL(candidate);
      if (url.protocol !== "https:" || !url.hostname || url.username || url.password) {
        throw new ModelScopeAdapterError("invalid_response");
      }
    } catch (error) {
      if (error instanceof ModelScopeAdapterError) throw error;
      throw new ModelScopeAdapterError("invalid_response");
    }
  }
  return value.length;
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new ModelScopeAdapterError("cancelled"));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new ModelScopeAdapterError("cancelled"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Protocol-only Qwen adapter. It is not connected to the app. Results are
 * quarantined metadata only: this module never downloads or exposes an image.
 */
export class ModelScopeQwenImageAdapter {
  private readonly enabled: boolean;
  private readonly model: ModelScopeModel;
  private readonly accessToken?: string;
  private readonly fetcher?: typeof fetch;
  private readonly pollIntervalMs: number;
  private readonly maxPollAttempts: number;
  private readonly timeoutMs: number;

  constructor(options: ModelScopeAdapterOptions = {}) {
    this.enabled = options.enabled ?? false;
    this.model = options.model ?? MODELSCOPE_MODELS[0];
    if (!MODELSCOPE_MODELS.includes(this.model)) throw new RangeError("Unsupported ModelScope image model");
    this.accessToken = options.accessToken;
    this.fetcher = options.fetcher;
    this.pollIntervalMs = options.pollIntervalMs ?? 2000;
    this.maxPollAttempts = options.maxPollAttempts ?? 60;
    this.timeoutMs = options.timeoutMs ?? 180_000;
    if (!Number.isInteger(this.pollIntervalMs) || this.pollIntervalMs < 0 || this.pollIntervalMs > 30_000) {
      throw new RangeError("Invalid ModelScope polling interval");
    }
    if (!Number.isInteger(this.maxPollAttempts) || this.maxPollAttempts < 1 || this.maxPollAttempts > 60) {
      throw new RangeError("Invalid ModelScope polling limit");
    }
    if (!Number.isInteger(this.timeoutMs) || this.timeoutMs < 1000 || this.timeoutMs > 300_000) {
      throw new RangeError("Invalid ModelScope timeout");
    }
  }

  async generateReviewedFixture(fixtureId: string, signal?: AbortSignal): Promise<QuarantinedImageTask> {
    if (!this.enabled) throw new ModelScopeAdapterError("disabled");
    if (!this.accessToken?.trim()) throw new ModelScopeAdapterError("missing_token");
    if (!this.fetcher) throw new ModelScopeAdapterError("transport_unavailable");
    if (signal?.aborted) throw new ModelScopeAdapterError("cancelled");

    const deadline = AbortSignal.timeout(this.timeoutMs);
    const operationSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
    try {
      return await this.run(fixtureId, operationSignal);
    } catch (error) {
      if (signal?.aborted) throw new ModelScopeAdapterError("cancelled");
      if (deadline.aborted) throw new ModelScopeAdapterError("timeout");
      throw error;
    }
  }

  private async run(fixtureId: string, signal: AbortSignal): Promise<QuarantinedImageTask> {
    const fixture = reviewedFixtures.find((item) => item.id === fixtureId);
    const prompt = promptsByFixture[fixtureId];
    if (!fixture || fixture.review !== "explicit-reviewed-demo-only" || !prompt) {
      throw new ModelScopeAdapterError("invalid_response");
    }

    const headers = {
      Accept: "application/json",
      Authorization: `Bearer ${this.accessToken}`,
      "Content-Type": "application/json",
    };
    const submission = await this.request(
      `${API_BASE}/v1/images/generations`,
      {
        method: "POST",
        headers: { ...headers, "X-ModelScope-Async-Mode": "true" },
        body: JSON.stringify({ model: this.model, prompt }),
      },
      signal,
    );
    if (!isRecord(submission) || typeof submission.task_id !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(submission.task_id)) {
      throw new ModelScopeAdapterError("invalid_response");
    }

    const taskId = submission.task_id;
    for (let attempt = 0; attempt < this.maxPollAttempts; attempt += 1) {
      if (attempt > 0) await wait(this.pollIntervalMs, signal);
      const task = await this.request(
        `${API_BASE}/v1/tasks/${encodeURIComponent(taskId)}`,
        {
          method: "GET",
          headers: { ...headers, "X-ModelScope-Task-Type": "image_generation" },
        },
        signal,
      );
      if (!isRecord(task) || typeof task.task_status !== "string") {
        throw new ModelScopeAdapterError("invalid_response");
      }

      if (task.task_status === "PENDING" || task.task_status === "RUNNING") continue;
      if (task.task_status === "FAILED") throw new ModelScopeAdapterError("provider_failed");
      if (task.task_status !== "SUCCEED") throw new ModelScopeAdapterError("invalid_response");

      const outputCount = parseOutputCount(task.output_images);
      if (signal.aborted) throw new ModelScopeAdapterError("cancelled");
      return {
        status: "quarantined",
        moderation: "unavailable",
        model: this.model,
        taskId,
        outputCount,
      };
    }
    throw new ModelScopeAdapterError("timeout");
  }

  private async request(url: string, init: RequestInit, signal?: AbortSignal): Promise<unknown> {
    if (!this.fetcher) throw new ModelScopeAdapterError("transport_unavailable");
    let response: Response;
    try {
      response = await this.fetcher(url, { ...init, signal, redirect: "error" });
    } catch {
      if (signal?.aborted) throw new ModelScopeAdapterError("cancelled");
      throw new ModelScopeAdapterError("provider_unavailable");
    }

    if (response.status === 401 || response.status === 403) throw new ModelScopeAdapterError("credentials");
    if (response.status === 429) throw new ModelScopeAdapterError("quota");
    if (!response.ok) throw new ModelScopeAdapterError("provider_unavailable");
    if (!(response.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
      throw new ModelScopeAdapterError("invalid_response");
    }
    try {
      return await response.json() as unknown;
    } catch {
      throw new ModelScopeAdapterError("invalid_response");
    }
  }
}
