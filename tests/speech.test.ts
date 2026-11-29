import { randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { speechApi } from "../src/speech/api";
import { ASR_TIMEOUT_MS, MAX_AUDIO_BYTES } from "../src/speech/limits";
import { localSpeech, runStage, whisperArguments, type SpeechProvider } from "../src/speech/local";

const request = (body: BodyInit = "audio", extra: Record<string, string> = {}, signal?: AbortSignal) =>
  new Request("http://localhost/api/asr", { method: "POST", body, duplex: "half", signal, headers: {
    "content-type": "audio/webm;codecs=opus", "x-recording-id": randomUUID(),
    "x-recording-language": "en", ...extra,
  } } as RequestInit);
const api = (recognize: SpeechProvider["recognize"]) => speechApi({ ready: () => true, recognize });

describe("bounded local transcription", () => {
  it("returns only a reviewed editable phrase; wipes its input", async () => {
    let captured: Buffer | undefined;
    const service = api(async (input, format, language) => {
      captured = input;
      expect(input.toString()).toBe("audio");
      expect([format, language]).toEqual(["matroska", "de"]);
      return "Eine Katze!";
    });
    const res = await service.transcribe(request("audio", { "x-recording-language": "de" }));
    expect(await res.json()).toEqual({ transcript: "eine katze", elapsedMs: expect.any(Number) });
    expect(captured).toEqual(Buffer.alloc(5));
  });

  it.each(["", "a cat at private@example.test", "a rocket", "eine katze"])("withholds unreviewed output (case %#)", async raw => {
    const res = await api(async () => raw).transcribe(request());
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe("asr_not_reviewed");
  });

  it("rejects empty/oversize uploads, wrong language/type and missing capability before inference", async () => {
    const recognize = vi.fn(async () => "cat");
    const service = api(recognize);
    for (const [req, status] of [
      [request(""), 400], [request("x", { "content-length": String(MAX_AUDIO_BYTES + 1) }), 413],
      [request(new Uint8Array(MAX_AUDIO_BYTES + 1)), 413],
      [request("x", { "x-recording-language": "fr" }), 400], [request("x", { "content-type": "text/plain" }), 415],
      [request("x", { "x-recording-id": "" }), 400],
    ] as const) expect((await service.transcribe(req)).status).toBe(status);
    expect(recognize).not.toHaveBeenCalled();
  });

  it("bounds concurrency, allows only matching cancellation and releases its slot", async () => {
    const token = randomUUID();
    let started!: () => void;
    const running = new Promise<void>(resolve => { started = resolve; });
    const service = api(async (_audio, _format, _locale, signal) => {
      started();
      return new Promise<string>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    });
    const pending = service.transcribe(request("x", { "x-recording-id": token }));
    await running;
    service.cancel(request());
    expect((await service.transcribe(request())).status).toBe(429);
    service.cancel(request("x", { "x-recording-id": token }));
    expect((await pending).status).toBe(409);
    expect((await service.transcribe(request(""))).status).toBe(400);
  });

  it("times out even a stalled upload and cancels its reader", async () => {
    vi.useFakeTimers();
    try {
      const cancel = vi.fn();
      const pending = api(async () => "cat").transcribe(request(new ReadableStream({ cancel })));
      await vi.advanceTimersByTimeAsync(ASR_TIMEOUT_MS);
      expect((await pending).status).toBe(504);
      expect(cancel).toHaveBeenCalledOnce();
    } finally { vi.useRealTimers(); }
  });

  it("limits request rate without a queue", async () => {
    const service = api(async () => "cat");
    for (let i = 0; i < 10; i++) expect((await service.transcribe(request())).status).toBe(200);
    expect((await service.transcribe(request())).status).toBe(429);
  });

  it("aborts a disconnected request before recognition", async () => {
    const cancel = vi.fn();
    const controller = new AbortController();
    const pending = api(async () => "cat").transcribe(request(new ReadableStream({ cancel }), {}, controller.signal));
    controller.abort();
    expect((await pending).status).toBe(409);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("runs a real bounded pipe, kills overflow and kills stalled children on abort", async () => {
    const controller = new AbortController();
    const echo = (input: string) => runStage(process.execPath, ["-e", "process.stdin.pipe(process.stdout)"],
      Buffer.from(input), 4, controller.signal);
    expect(await echo("test")).toEqual(Buffer.from("test"));
    await expect(echo("oversize")).rejects.toMatchObject({ code: "asr_failed" });
    const pending = runStage(process.execPath, ["-e", "setInterval(()=>{},1000)"], Buffer.alloc(0), 4, controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });

  it("keeps stdin input and the pinned CLI stdout segment callback enabled without file output", () => {
    for (const locale of ["en", "de"] as const) {
      const args = whisperArguments("/verified/model.bin", locale);
      expect(args.slice(args.indexOf("-f"), args.indexOf("-f") + 2)).toEqual(["-f", "-"]);
      expect(args[args.indexOf("-of") + 1]).toBe("unused-memory-only");
      expect(args[args.indexOf("-l") + 1]).toBe(locale);
      expect(args).not.toContain("-otxt");
      expect(args).not.toContain("-oj");
    }
  });

  // Explicit local-only smoke test; supply a synthetic WebM/Opus recording of “a cat”.
  it.skipIf(!process.env.ASR_TEST_WEBM)("recognizes a real local fixture", async () => {
    const path = process.env.ASR_TEST_WEBM!;
    expect((await stat(path)).size).toBeLessThanOrEqual(MAX_AUDIO_BYTES);
    expect(localSpeech.ready()).toBe(true);
    const res = await speechApi().transcribe(request(new Uint8Array(await readFile(path))));
    expect(res.status).toBe(200);
    expect((await res.json()).transcript).toBe("a cat");
  }, ASR_TIMEOUT_MS + 5000);
});
