import { spawn } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import { isAbsolute } from "node:path";
import { normalizeIntent, resolveSafeIntent } from "../safety/fixtures";
import type { Locale } from "../shared/contracts";
import { MAX_RECORDING_MS } from "./limits";

const PCM_LIMIT = MAX_RECORDING_MS * 32; // signed 16-bit, 16 kHz, mono
export const formats = new Map([
  ["audio/webm", "matroska"], ["audio/ogg", "ogg"], ["audio/mp4", "mov"],
]);
export interface SpeechProvider {
  ready(): boolean;
  recognize(audio: Buffer, format: string, locale: Locale, signal: AbortSignal): Promise<string>;
}

export class SpeechError extends Error {
  constructor(readonly code: string, readonly status: number) { super(code); }
}

function configuration() {
  if ((process.env.ASR_PROVIDER ?? "local") !== "local") return;
  const ffmpeg = process.env.FFMPEG_BIN ?? "/usr/bin/ffmpeg";
  const whisper = process.env.WHISPER_BIN ?? "/usr/local/bin/whisper-cli";
  const model = process.env.WHISPER_MODEL ?? "/etc/ai-stickerbox/models/ggml-tiny.bin";
  try {
    for (const path of [ffmpeg, whisper, model]) {
      if (!isAbsolute(path)) return;
      const file = statSync(path);
      if (!file.isFile() || !file.size) return;
      accessSync(path, path === model ? constants.R_OK : constants.X_OK);
    }
    return { ffmpeg, whisper, model };
  } catch { return; }
}

// Keep both stages on pipes. Never pass child speech, environment secrets or a
// caller-supplied filename to a command, and never send tool diagnostics to logs.
export function runStage(bin: string, args: string[], input: Buffer, limit: number, signal: AbortSignal): Promise<Buffer> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      shell: false, windowsHide: true, stdio: ["pipe", "pipe", "ignore"],
      env: process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {},
    });
    const chunks: Buffer[] = [];
    let size = 0;
    let failed = false;
    const kill = () => { failed = true; child.kill("SIGKILL"); };
    signal.addEventListener("abort", kill, { once: true });
    child.stdin.on("error", kill);
    child.stdout.on("error", kill);
    child.stdout.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (failed || size > limit) { chunk.fill(0); kill(); return; }
      chunks.push(chunk);
    });
    child.on("error", () => { failed = true; });
    child.on("close", (code) => {
      signal.removeEventListener("abort", kill);
      if (signal.aborted) reject(signal.reason);
      else if (failed || code !== 0 || !size) reject(new SpeechError("asr_failed", 422));
      else resolve(Buffer.concat(chunks, size));
      for (const chunk of chunks) chunk.fill(0);
    });
    child.stdin.end(input);
  });
}

function wave(pcm: Buffer) {
  if (!pcm.length || pcm.length % 2 !== 0) throw new SpeechError("invalid_audio", 422);
  const data = Buffer.alloc(44 + pcm.length);
  data.write("RIFF"); data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8); data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(16000, 24); data.writeUInt32LE(32000, 28);
  data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write("data", 36); data.writeUInt32LE(pcm.length, 40);
  pcm.copy(data, 44);
  return data;
}

// At pinned whisper.cpp 4979e04, input "-" defaults the output basename
// to "-" too, disabling the stdout segment callback. A constant non-"-"
// basename restores the callback. No file-output flags are supplied, so
// neither the basename nor the audio creates a file. Keep this CLI contract
// covered by the real synthetic-audio acceptance suite.
export function whisperArguments(model: string, locale: Locale): string[] {
  return ["-m", model, "-l", locale, "-t", "2", "-ng", "-np", "-nt",
    "-f", "-", "-of", "unused-memory-only"];
}

export const localSpeech: SpeechProvider = {
  ready: () => Boolean(configuration()),
  async recognize(audio, format, locale, signal) {
    const config = configuration();
    if (!config) throw new SpeechError("asr_unavailable", 503);
    const pcm = await runStage(config.ffmpeg, [
      "-nostdin", "-v", "error", "-xerror", "-max_alloc", "33554432",
      "-protocol_whitelist", "pipe", "-codec_whitelist", "opus,vorbis,aac",
      "-probesize", "1048576", "-analyzeduration", "2000000", "-threads", "1", "-f", format, "-i", "pipe:0",
      "-map", "0:a:0", "-vn", "-sn", "-dn", "-ac", "1", "-ar", "16000",
      "-threads", "1", "-c:a", "pcm_s16le", "-f", "s16le", "pipe:1",
    ], audio, PCM_LIMIT, signal);
    let wav: Buffer | undefined;
    let result: Buffer | undefined;
    try {
      wav = wave(pcm);
      result = await runStage(config.whisper, whisperArguments(config.model, locale), wav, 2048, signal);
      return result.toString("utf8").trim();
    } finally { pcm.fill(0); wav?.fill(0); result?.fill(0); }
  },
};

export function reviewedTranscript(raw: string, locale: Locale): string {
  const review = resolveSafeIntent(raw, locale);
  const phrase = review.ok && review.fixture.phrases[locale].find(p => normalizeIntent(p) === normalizeIntent(raw));
  if (!phrase) throw new SpeechError("asr_not_reviewed", 422);
  return phrase;
}
