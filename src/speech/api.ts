import { ASR_TIMEOUT_MS, MAX_AUDIO_BYTES } from "./limits";
import { formats, localSpeech, reviewedTranscript, SpeechError, type SpeechProvider } from "./local";

const failure = (code: string, status: number) => Response.json({
  error: { code, message: "No transcript available. Try a reviewed idea or use text input." },
}, { status });

async function readAudio(request: Request, signal: AbortSignal) {
  if (!request.body) throw new SpeechError("empty_audio", 400);
  if (Number(request.headers.get("content-length")) > MAX_AUDIO_BYTES) throw new SpeechError("audio_too_large", 413);
  const reader = request.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener("abort", cancel, { once: true });
  let length = 0;
  const data = Buffer.alloc(MAX_AUDIO_BYTES);
  try {
    while (true) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.byteLength > MAX_AUDIO_BYTES) {
        cancel(); throw new SpeechError("audio_too_large", 413);
      }
      data.set(value, length);
      length += value.byteLength;
    }
    signal.throwIfAborted();
    if (!length) throw new SpeechError("empty_audio", 400);
    return data.subarray(0, length);
  } catch (error) {
    data.fill(0); throw error;
  } finally { signal.removeEventListener("abort", cancel); reader.releaseLock(); }
}

export function speechApi(provider: SpeechProvider = localSpeech) {
  let active: { token: string; abort: () => void } | undefined;
  let recent: number[] = [];
  return {
    health() {
      const available = provider.ready();
      return { available, message: available ? "Local speech tools configured." : "Local speech tools unavailable; use text input." };
    },
    cancel(request: Request) {
      if (active && request.headers.get("x-recording-id") === active.token) active.abort();
      return new Response(null, { status: 204 });
    },
    async transcribe(request: Request) {
      if (!provider.ready()) return failure("asr_unavailable", 503);
      const token = request.headers.get("x-recording-id") ?? "";
      const locale = request.headers.get("x-recording-language");
      const format = formats.get((request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase());
      if (!format) return failure("unsupported_audio", 415);
      if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(token) || (locale !== "en" && locale !== "de")) {
        return failure("invalid_recording", 400);
      }
      const start = Date.now();
      recent = recent.filter(time => start - time < 60_000);
      if (active || recent.length >= 10) return failure("asr_busy", 429);
      recent.push(start);
      const controller = new AbortController();
      const abort = () => controller.abort(new SpeechError("asr_cancelled", 409));
      active = { token, abort };
      request.signal.addEventListener("abort", abort, { once: true });
      if (request.signal.aborted) abort();
      const timeout = setTimeout(() => controller.abort(new SpeechError("asr_timeout", 504)), ASR_TIMEOUT_MS);
      let data: Buffer | undefined;
      try {
        data = await readAudio(request, controller.signal);
        const raw = await provider.recognize(data, format, locale, controller.signal);
        controller.signal.throwIfAborted();
        return Response.json({ transcript: reviewedTranscript(raw, locale), elapsedMs: Date.now() - start });
      } catch (err) {
        const error = controller.signal.aborted ? controller.signal.reason : err;
        return error instanceof SpeechError ? failure(error.code, error.status) : failure("asr_failed", 503);
      } finally {
        data?.fill(0);
        clearTimeout(timeout);
        request.signal.removeEventListener("abort", abort);
        active = undefined;
      }
    },
  };
}
