import { MAX_AUDIO_BYTES, MAX_RECORDING_MS } from "../speech/limits";
export { MAX_RECORDING_MS };

export type RecordingState = "idle" | "requesting" | "recording" | "completed" | "cancelled" | "error";
export type RecordingFailure =
  | "permission-denied"
  | "microphone-missing"
  | "microphone-busy"
  | "recorder-unsupported"
  | "recording-error";

export interface RecordingHooks {
  captureAudio?: boolean;
  onState?: (state: RecordingState, failure?: RecordingFailure, audio?: Blob) => void;
  onElapsed?: (elapsedMs: number) => void;
  onLimitReached?: () => void;
  onStreamReady?: (stream: MediaStream) => void;
  onStreamEnd?: () => void;
}

export interface RecordingDependencies {
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  createRecorder?: (stream: MediaStream) => MediaRecorder;
  now?: () => number;
}

function mediaFailure(error: unknown): RecordingFailure {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "permission-denied";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
    return "microphone-missing";
  }
  if (name === "NotReadableError" || name === "AbortError") return "microphone-busy";
  if (name === "NotSupportedError") return "recorder-unsupported";
  return "recording-error";
}

function browserGetUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    return Promise.reject(new DOMException("Microphone access is unavailable.", "NotFoundError"));
  }
  return navigator.mediaDevices.getUserMedia(constraints);
}

function browserCreateRecorder(stream: MediaStream): MediaRecorder {
  if (typeof MediaRecorder === "undefined") {
    throw new DOMException("MediaRecorder is unavailable.", "NotSupportedError");
  }
  const supportedTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  const mimeType = typeof MediaRecorder.isTypeSupported === "function"
    ? supportedTypes.find((type) => MediaRecorder.isTypeSupported(type))
    : undefined;
  return mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
}

export class RecordingController {
  private readonly getUserMedia: NonNullable<RecordingDependencies["getUserMedia"]>;
  private readonly createRecorder: NonNullable<RecordingDependencies["createRecorder"]>;
  private readonly now: () => number;
  private stream?: MediaStream;
  private recorder?: MediaRecorder;
  private tickTimer?: ReturnType<typeof setInterval>;
  private limitTimer?: ReturnType<typeof setTimeout>;
  private startedAt = 0;
  private stopping = false;
  private parts: Blob[] = [];
  private bytes = 0;
  private cancelRequested = false;
  private finalized = false;
  private state: RecordingState = "idle";

  constructor(
    private readonly hooks: RecordingHooks = {},
    dependencies: RecordingDependencies = {},
  ) {
    this.getUserMedia = dependencies.getUserMedia ?? browserGetUserMedia;
    this.createRecorder = dependencies.createRecorder ?? browserCreateRecorder;
    this.now = dependencies.now ?? (() => performance.now());
  }

  get currentState(): RecordingState {
    return this.state;
  }

  async start(deviceId?: string): Promise<void> {
    if (
      this.state === "requesting" ||
      this.state === "recording" ||
      (this.cancelRequested && !this.finalized)
    ) return;
    this.cancelRequested = false;
    this.finalized = false;
    this.stopping = false;
    this.setState("requesting");

    let stream: MediaStream;
    try {
      stream = await this.getUserMedia({
        audio: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
          echoCancellation: { ideal: true },
          noiseSuppression: { ideal: true },
          autoGainControl: { ideal: true },
        },
        video: false,
      });
    } catch (error) {
      if (this.cancelRequested) {
        this.finalized = true;
        return;
      }
      this.finalize("error", mediaFailure(error));
      return;
    }

    if (this.cancelRequested) {
      this.stopTracks(stream);
      this.finalized = true;
      return;
    }
    this.stream = stream;

    try {
      this.recorder = this.createRecorder(stream);
      this.recorder.ondataavailable = ({ data }) => {
        if (this.hooks.captureAudio && data.size && !this.cancelRequested) {
          this.bytes += data.size;
          if (this.bytes > MAX_AUDIO_BYTES || this.parts.length >= 256) {
            this.finalize("error", "recording-error");
            return;
          }
          this.parts.push(data);
        }
        if (this.state === "recording" && this.now() - this.startedAt >= MAX_RECORDING_MS) {
          this.stopAtLimit();
        }
      };
      this.recorder.onstop = () => this.finalize(this.cancelRequested ? "cancelled" : "completed");
      this.recorder.onerror = () => this.finalize("error", "recording-error");
      this.recorder.start(250);
    } catch (error) {
      this.finalize("error", mediaFailure(error));
      return;
    }

    this.startedAt = this.now();
    this.setState("recording");
    try {
      this.hooks.onStreamReady?.(stream);
    } catch {
      this.hooks.onStreamEnd?.();
    }
    this.tickTimer = setInterval(() => {
      this.hooks.onElapsed?.(Math.min(MAX_RECORDING_MS, Math.max(0, this.now() - this.startedAt)));
    }, 100);
    this.limitTimer = setTimeout(() => {
      this.stopAtLimit();
    }, MAX_RECORDING_MS);
  }

  private stopAtLimit(): void {
    if (this.state !== "recording" || this.stopping) return;
    this.hooks.onLimitReached?.();
    this.stop();
  }

  stop(): void {
    if (this.state === "requesting") {
      this.cancel();
      return;
    }
    if (this.state !== "recording" || this.stopping) return;
    this.stopping = true;
    this.clearTimers();
    this.limitTimer = setTimeout(() => this.finalize("error", "recording-error"), 2000);
    try {
      this.recorder?.stop();
    } catch {
      this.finalize("error", "recording-error");
      return;
    }
    // The final dataavailable precedes the asynchronous stop event.
    this.releaseStream();
  }

  cancel(): void {
    if (this.state === "requesting") {
      this.cancelRequested = true;
      this.setState("cancelled");
      return;
    }
    if (this.state === "recording") {
      this.cancelRequested = true;
      this.clearTimers();
      try {
        this.recorder?.stop();
      } catch {
        this.finalize("cancelled");
        return;
      }
      this.finalize("cancelled");
      return;
    }
    this.setState("cancelled");
  }

  private setState(state: RecordingState, failure?: RecordingFailure): void {
    this.state = state;
    this.hooks.onState?.(state, failure);
  }

  private clearTimers(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.limitTimer) clearTimeout(this.limitTimer);
    this.tickTimer = undefined;
    this.limitTimer = undefined;
  }

  private stopTracks(stream: MediaStream): void {
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Continue stopping any remaining tracks.
      }
    }
  }

  private releaseStream(): void {
    if (!this.stream) return;
    const stream = this.stream;
    this.stream = undefined;
    this.stopTracks(stream);
  }

  private finalize(state: "completed" | "cancelled" | "error", failure?: RecordingFailure): void {
    if (this.finalized) return;
    this.finalized = true;
    this.clearTimers();
    const recorder = this.recorder;
    const audio = state === "completed" && this.bytes
      ? new Blob(this.parts, { type: recorder?.mimeType || this.parts[0].type })
      : undefined;
    this.parts = [];
    this.bytes = 0;
    this.recorder = undefined;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state === "recording") {
        try {
          recorder.stop();
        } catch {
          // The stream tracks below are the final stop boundary.
        }
      }
    }
    this.releaseStream();
    try {
      this.hooks.onStreamEnd?.();
    } catch {
      // Recording state must still settle if a browser cleanup hook fails.
    }
    if (audio) {
      this.state = state;
      this.hooks.onState?.(state, failure, audio);
    } else {
      this.setState(state, failure);
    }
  }
}
