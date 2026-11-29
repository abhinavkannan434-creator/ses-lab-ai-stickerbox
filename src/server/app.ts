import { randomUUID } from "node:crypto";
import { speechApi } from "../speech/api";
import { Hono } from "hono";
import { createAdminRoutes } from "./adminAuth";
import { DailyQuota } from "./dailyQuota";
import { SessionGallery } from "./sessionGallery";
import { createPrinterRoutes } from "./printerRoutes";
import type { ApiError, CreateJobRequest, Locale, PrintResult, StickerJob } from "../shared/contracts";
import { reviewedFixtures } from "../safety/fixtures";
import { renderLabel, png, sha256 } from "../imaging/raster";
import { generateSticker } from "../generation/workflow";
import { readApprovedPreview, type FixtureApproval } from "../safety/outputGate";

interface StoredJob {
  job: StickerJob;
  fixtureId: string;
  approval: FixtureApproval;
  rasterHash: string;
  printKey?: string;
  printResult?: PrintResult;
}

const jobs = new Map<string, StoredJob>();
const gallery = new SessionGallery();
const requestIds = new Map<string, { fingerprint: string; jobId: string }>();
const MAX_JOBS = 100;
const daily = new DailyQuota(process.env.NODE_ENV === "production" ? "/var/lib/ai-stickerbox" : undefined);
const MAX_BODY_BYTES = 2048;
const REQUEST_ID_PATTERN = /^[a-zA-Z0-9_-]{8,80}$/;
const demoStock = { widthMm: 50, heightMm: 50, marginMm: 3, dpi: 203, threshold: 128, dither: false };

function approvedRaster(approval: FixtureApproval, id: string) {
  const bytes = readApprovedPreview(approval, id);
  if (!bytes) return;
  try { return png(renderLabel(bytes, demoStock)); }
  catch { return; }
}

function jsonError(code: string, message: string, status: 400 | 403 | 404 | 409 | 413 | 422 | 429 | 503) {
  return Response.json({ error: { code, message } } satisfies ApiError, { status });
}

function validLocale(value: unknown): value is Locale {
  return value === "en" || value === "de";
}

async function readBoundedJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    throw new Error("content-type");
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) throw new RangeError("body-too-large");
  if (!request.body) throw new Error("empty-body");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RangeError("body-too-large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
}

function jobResponse(job: StickerJob) {
  return Response.json(job);
}

function makeRoomForJob(): boolean {
  if (jobs.size < MAX_JOBS) return true;
  for (const [jobId, stored] of jobs) {
    if (stored.job.status !== "cancelled" && stored.job.status !== "mocked") continue;
    jobs.delete(jobId);
    for (const [requestId, record] of requestIds) {
      if (record.jobId === jobId) requestIds.delete(requestId);
    }
    if (jobs.size < MAX_JOBS) return true;
  }
  return jobs.size < MAX_JOBS;
}

export const app = new Hono();

app.use("*", async (c, next) => {
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Frame-Options", "DENY");
  c.header("Cache-Control", "no-store");
  c.header("Content-Security-Policy", "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");

  const requestUrl = new URL(c.req.url);
  const host = c.req.header("host") ?? requestUrl.host;
  if (host && !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host)) {
    return jsonError("host_denied", "This local-only service does not accept this host.", 403);
  }
  if (["POST", "DELETE"].includes(c.req.method) && c.req.path.startsWith("/api/")) {
    const origin = c.req.header("origin");
    if (origin && host) {
      try {
        const originUrl = new URL(origin);
        if (originUrl.host.toLowerCase() !== host.toLowerCase() || originUrl.protocol !== requestUrl.protocol) {
          return jsonError("origin_denied", "This request was not accepted.", 403);
        }
      } catch {
        return jsonError("origin_denied", "This request was not accepted.", 400);
      }
    }
  }
  await next();
});

const speech = speechApi();
app.get("/api/health", (c) =>
  c.json({
    mode: "DEMO • PRE-GENERATED",
    imageProvider: "mock",
    liveProviders: "disabled",
    asr: speech.health(),
    moderation: { available: false, message: "Live output moderation is unavailable; live generation is disabled." },
    printing: { mode: "mock-only", physicalOutput: false },
    history: "off",
    admin: "adult PIN required",
  }),
);

app.get("/api/fixtures", (c) =>
  c.json({
    fixtures: reviewedFixtures.map((fixture) => ({
      id: fixture.id,
      title: fixture.title,
      category: fixture.category,
      label: "DEMO • PRE-GENERATED",
    })),
  }),
);

app.post("/api/asr", (c) => speech.transcribe(c.req.raw));
app.delete("/api/asr", (c) => speech.cancel(c.req.raw));

app.post("/api/jobs", async (c) => {
  let value: unknown;
  try {
    value = await readBoundedJson(c.req.raw);
  } catch (error) {
    if (error instanceof RangeError) return jsonError("request_too_large", "This request is too large.", 413);
    return jsonError("invalid_request", "Enter a short idea from the demo library.", 400);
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return jsonError("invalid_request", "Enter a short idea from the demo library.", 400);
  }
  const body = value as Partial<CreateJobRequest>;
  if (
    Object.keys(value).some((key) => !["requestId", "prompt", "locale"].includes(key)) ||
    typeof body.requestId !== "string" ||
    !REQUEST_ID_PATTERN.test(body.requestId) ||
    typeof body.prompt !== "string" ||
    !validLocale(body.locale)
  ) {
    return jsonError("invalid_request", "Enter a short idea from the demo library.", 400);
  }

  const jobId = randomUUID();
  const result = await generateSticker(body.prompt, body.locale, jobId);
  if (result.status === "rejected") {
    return jsonError(
      result.reason === "not-in-demo-library" ? "not_in_demo_library" : "not_approved",
      body.locale === "de"
        ? "Diese Idee ist nicht in der geprüften Offline-Demo. Wähle eine Idee aus der Liste."
        : "That idea is not in the reviewed offline demo. Choose an idea from the list.",
      422,
    );
  }

  if (result.status !== "approved") return jsonError("fixture_unavailable", "This demo image could not be approved.", 503);

  const fingerprint = `${result.fixture.id}:${body.locale}`;
  const previous = requestIds.get(body.requestId);
  if (previous) {
    if (previous.fingerprint !== fingerprint) {
      return jsonError("idempotency_conflict", "This request was already used for a different idea.", 409);
    }
    const stored = jobs.get(previous.jobId);
    if (stored) return jobResponse(stored.job);
  }
  if (!makeRoomForJob()) return jsonError("busy", "Please reset this demo before starting another.", 429);
  const raster = approvedRaster(result.approval, jobId);
  if (!raster) return jsonError("fixture_unavailable", "This label could not be prepared.", 503);
  const allowance = daily.reserve("requests", process.env.MAX_DAILY_REQUESTS);
  if (allowance !== "reserved") return allowance === "limit"
    ? jsonError("daily_limit", "Daily sticker limit reached. Tageslimit erreicht.", 429)
    : jsonError("quota_unavailable", "Daily limit check unavailable.", 503);

  const fixture = result.fixture;
  const job: StickerJob = {
    id: jobId,
    status: "preview",
    locale: body.locale,
    fixture: {
      id: fixture.id,
      title: fixture.title[body.locale],
      previewUrl: `/api/jobs/${jobId}/preview`,
      label: "DEMO • PRE-GENERATED",
    },
    physicalOutput: false,
    createdAt: new Date().toISOString(),
  };
  jobs.set(jobId, { job, fixtureId: fixture.id, approval: result.approval, rasterHash: sha256(raster) });
  requestIds.set(body.requestId, { fingerprint, jobId });
  return c.json(job, 201);
});

app.get("/api/jobs/:id", (c) => {
  const stored = jobs.get(c.req.param("id"));
  return stored ? jobResponse(stored.job) : jsonError("not_found", "This demo job is no longer available.", 404);
});

app.get("/api/jobs/:id/preview", (c) => {
  const stored = jobs.get(c.req.param("id"));
  if (!stored || stored.job.status !== "preview") {
    return jsonError("not_approved", "This preview is no longer available.", 404);
  }
  const bytes = approvedRaster(stored.approval, c.req.param("id"));
  if (!bytes || sha256(bytes) !== stored.rasterHash) return jsonError("fixture_unavailable", "This demo image could not be approved.", 503);
  return new Response(Uint8Array.from(bytes), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": 'inline; filename="demo-label.png"',
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
});

app.post("/api/jobs/:id/cancel", (c) => {
  const stored = jobs.get(c.req.param("id"));
  if (!stored) return jsonError("not_found", "This demo job is no longer available.", 404);
  if (stored.job.status === "mocked") {
    return jsonError("already_printed", "This simulated print has already completed.", 409);
  }
  stored.job.status = "cancelled";
  stored.job.fixture = { ...stored.job.fixture, previewUrl: "" };
  return jobResponse(stored.job);
});

app.post("/api/jobs/:id/print", async (c) => {
  const stored = jobs.get(c.req.param("id"));
  if (!stored) return jsonError("not_found", "This demo job is no longer available.", 404);
  if (stored.job.status === "cancelled") return jsonError("cancelled", "This demo job was cancelled.", 409);

  let value: unknown;
  try {
    value = await readBoundedJson(c.req.raw);
  } catch {
    return jsonError("invalid_request", "A demo print confirmation is required.", 400);
  }
  const record = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
  const key = record?.idempotencyKey;
  if (record && Object.keys(record).some((field) => field !== "idempotencyKey")) {
    return jsonError("invalid_request", "A demo print confirmation is required.", 400);
  }
  if (typeof key !== "string" || !REQUEST_ID_PATTERN.test(key)) {
    return jsonError("invalid_request", "A demo print confirmation is required.", 400);
  }
  if (stored.printResult) {
    return stored.printKey === key
      ? c.json(stored.printResult)
      : jsonError("already_printed", "This job already has a simulated print.", 409);
  }
  const raster = approvedRaster(stored.approval, stored.job.id);
  if (stored.job.status !== "preview" || !raster || sha256(raster) !== stored.rasterHash) {
    return jsonError("not_approved", "Only an approved reviewed demo can be simulated.", 422);
  }

  const allowance = daily.reserve("prints", process.env.MAX_DAILY_PRINTS);
  if (allowance !== "reserved") return allowance === "limit"
    ? jsonError("daily_limit", "Daily print limit reached. Tageslimit erreicht.", 429)
    : jsonError("quota_unavailable", "Daily limit check unavailable.", 503);
  const result: PrintResult = {
    jobId: stored.job.id,
    status: "mocked",
    mockPrintId: `MOCK-${randomUUID()}`,
    rasterHash: stored.rasterHash,
    physicalOutput: false,
    message: "Mock only. No printer was contacted and no label was produced.",
  };
  stored.printKey = key;
  stored.printResult = result;
  stored.job.status = "mocked";
  gallery.add(stored.fixtureId, stored.job.locale, stored.job.fixture.title);
  stored.job.fixture = { ...stored.job.fixture, previewUrl: "" };
  return c.json(result, 201);
});

const admin = createAdminRoutes(undefined, undefined, () => gallery.disable());
admin.get("/history", (c) => c.json(gallery.status()));
admin.post("/history/enable", (c) => { gallery.enable(); return c.json(gallery.status()); });
admin.post("/history/disable", (c) => { gallery.disable(); return c.json(gallery.status()); });
admin.post("/history/clear", (c) => { gallery.clear(); return c.json(gallery.status()); });
admin.post("/history/:id/delete", (c) => { gallery.remove(c.req.param("id")); return c.json(gallery.status()); });
admin.post("/history/:id/reprint", async (c) => {
  const entry = gallery.get(c.req.param("id"));
  const fixture = reviewedFixtures.find(item => item.id === entry?.fixtureId);
  if (!entry || !fixture) return jsonError("not_found", "This session item expired.", 404);
  // A reprint gets a new quota reservation, content approval and preview.
  return app.request("/api/jobs", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ requestId: randomUUID(), prompt: fixture.phrases[entry.locale][0], locale: entry.locale }) });
});
admin.get("/diagnostics", (c) => c.json({
  platform: process.platform, architecture: process.arch, asr: speech.health().message,
  printer: process.env.PRINT_ENABLED === "true" ? "Physical queue requires adult verification" : "Mock only",
  cloud: "Disabled", history: "Off by default",
}));
admin.route("/printer", createPrinterRoutes((id) => {
  const stored = jobs.get(id);
  return stored?.job.status === "preview" ? stored.approval : undefined;
}));
app.route("/api/admin", admin);
