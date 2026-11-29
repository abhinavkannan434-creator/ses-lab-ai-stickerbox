import { createHash } from "node:crypto";

const API_ORIGIN = "https://api.cloudflare.com";
const MODEL_ID = "@cf/black-forest-labs/flux-1-schnell";
const MAX_PROMPT_CHARS = 2048;
export const MAX_CLOUDFLARE_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_ENCODED_IMAGE_CHARS = Math.ceil(MAX_CLOUDFLARE_IMAGE_BYTES / 3) * 4;
const MAX_RESPONSE_BYTES = MAX_ENCODED_IMAGE_CHARS + 16_384;

export type CloudflareFluxErrorCode =
  | "disabled"
  | "invalid_configuration"
  | "missing_credentials"
  | "invalid_input"
  | "transport_unavailable"
  | "cancelled"
  | "timeout"
  | "quota"
  | "credentials"
  | "provider_unavailable"
  | "provider_failed"
  | "invalid_response"
  | "output_too_large";

export class CloudflareFluxError extends Error {
  constructor(readonly code: CloudflareFluxErrorCode) {
    super(`Cloudflare FLUX request stopped: ${code}`);
    this.name = "CloudflareFluxError";
  }
}

export interface CloudflareFluxOptions {
  enabled?: boolean;
  accountId?: string;
  apiToken?: string;
  /** Explicitly injected transport; this adapter never selects global fetch by default. */
  fetcher?: typeof fetch;
  timeoutMs?: number;
}

export interface QuarantinedCloudflareImage {
  status: "quarantined";
  moderation: "unavailable";
  provider: "cloudflare-workers-ai";
  model: typeof MODEL_ID;
  imageBytes: Uint8Array;
  byteLength: number;
  sha256: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function classifyHttpFailure(status: number): CloudflareFluxErrorCode {
  if (status === 401 || status === 403) return "credentials";
  if (status === 402 || status === 429) return "quota";
  if (status >= 500) return "provider_unavailable";
  return "provider_failed";
}

function isQuotaFailure(errors: unknown): boolean {
  if (!Array.isArray(errors)) return false;
  return errors.some((entry) => {
    if (!isRecord(entry)) return false;
    const code = entry.code;
    const message = typeof entry.message === "string" ? entry.message : "";
    return code === 402 || code === 429 || code === "402" || code === "429" ||
      /\b(?:quota|rate.?limit|too many requests)\b/i.test(message);
  });
}

function decodeBoundedBase64(image: unknown): Uint8Array {
  if (
    typeof image !== "string" ||
    image.length === 0 ||
    image.length > MAX_ENCODED_IMAGE_CHARS ||
    image.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(image)
  ) {
    throw new CloudflareFluxError(image && typeof image === "string" && image.length > MAX_ENCODED_IMAGE_CHARS
      ? "output_too_large"
      : "invalid_response");
  }
  const decoded = Buffer.from(image, "base64");
  if (
    decoded.length === 0 ||
    decoded.length > MAX_CLOUDFLARE_IMAGE_BYTES ||
    decoded.toString("base64") !== image
  ) {
    throw new CloudflareFluxError(decoded.length > MAX_CLOUDFLARE_IMAGE_BYTES ? "output_too_large" : "invalid_response");
  }
  return Uint8Array.from(decoded);
}

async function readBoundedJson(response: Response, signal: AbortSignal): Promise<unknown> {
  const contentType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") throw new CloudflareFluxError("invalid_response");
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) {
    throw new CloudflareFluxError("output_too_large");
  }
  if (!response.body) throw new CloudflareFluxError("invalid_response");

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const cancelRead = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", cancelRead, { once: true });
  try {
    while (true) {
      if (signal.aborted) throw new CloudflareFluxError("cancelled");
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new CloudflareFluxError("output_too_large");
      }
      chunks.push(value);
    }
  } finally {
    signal.removeEventListener("abort", cancelRead);
    reader.releaseLock();
  }

  try {
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  } catch (error) {
    if (error instanceof CloudflareFluxError) throw error;
    throw new CloudflareFluxError("invalid_response");
  }
}

export class CloudflareFluxAdapter {
  private readonly enabled: boolean;
  private readonly accountId?: string;
  private readonly apiToken?: string;
  private readonly fetcher?: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: CloudflareFluxOptions = {}) {
    this.enabled = options.enabled ?? false;
    this.accountId = options.accountId;
    this.apiToken = options.apiToken;
    this.fetcher = options.fetcher;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    if (!Number.isInteger(this.timeoutMs) || this.timeoutMs < 1 || this.timeoutMs > 120_000) {
      throw new RangeError("Invalid Cloudflare request timeout");
    }
  }

  async generate(prompt: string, steps?: number, signal?: AbortSignal): Promise<QuarantinedCloudflareImage> {
    if (!this.enabled) throw new CloudflareFluxError("disabled");
    const accountId = this.accountId;
    const apiToken = this.apiToken;
    if (!accountId || !apiToken?.trim()) throw new CloudflareFluxError("missing_credentials");
    if (!/^[a-f0-9]{32}$/i.test(accountId) || apiToken.length > 4096 ||
      /[\r\n]/.test(apiToken)) {
      throw new CloudflareFluxError("invalid_configuration");
    }
    if (!this.fetcher) throw new CloudflareFluxError("transport_unavailable");
    if (signal?.aborted) throw new CloudflareFluxError("cancelled");
    if (typeof prompt !== "string" || prompt.trim().length < 1 || prompt.length > MAX_PROMPT_CHARS) {
      throw new CloudflareFluxError("invalid_input");
    }
    if (steps !== undefined && (!Number.isInteger(steps) || steps < 1 || steps > 8)) {
      throw new CloudflareFluxError("invalid_input");
    }

    const deadline = AbortSignal.timeout(this.timeoutMs);
    const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
    const url = `${API_ORIGIN}/client/v4/accounts/${accountId}/ai/run/${MODEL_ID}`;
    const body = steps === undefined ? { prompt } : { prompt, steps };

    try {
      const response = await this.fetcher(url, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        redirect: "error",
        signal: requestSignal,
      });
      if (!response.ok) throw new CloudflareFluxError(classifyHttpFailure(response.status));

      const payload = await readBoundedJson(response, requestSignal);
      if (!isRecord(payload) || payload.success !== true || !isRecord(payload.result)) {
        if (isRecord(payload) && payload.success === false) {
          throw new CloudflareFluxError(isQuotaFailure(payload.errors) ? "quota" : "provider_failed");
        }
        throw new CloudflareFluxError("invalid_response");
      }
      if (
        (payload.account_id !== undefined && payload.account_id !== accountId) ||
        (payload.provider !== undefined && payload.provider !== "cloudflare") ||
        (payload.model !== undefined && payload.model !== MODEL_ID) ||
        (payload.result.model !== undefined && payload.result.model !== MODEL_ID)
      ) {
        throw new CloudflareFluxError("invalid_response");
      }

      const imageBytes = decodeBoundedBase64(payload.result.image);
      if (requestSignal.aborted) {
        throw new CloudflareFluxError(signal?.aborted ? "cancelled" : "timeout");
      }
      return {
        status: "quarantined",
        moderation: "unavailable",
        provider: "cloudflare-workers-ai",
        model: MODEL_ID,
        imageBytes,
        byteLength: imageBytes.byteLength,
        sha256: createHash("sha256").update(imageBytes).digest("hex"),
      };
    } catch (error) {
      if (signal?.aborted) throw new CloudflareFluxError("cancelled");
      if (deadline.aborted) throw new CloudflareFluxError("timeout");
      if (error instanceof CloudflareFluxError) throw error;
      throw new CloudflareFluxError("provider_unavailable");
    }
  }
}
