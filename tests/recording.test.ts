import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_RECORDING_MS, RecordingController } from "../src/client/recording";

class FakeMediaRecorder {
  static isTypeSupported = vi.fn(() => true);
  state: RecordingState = "inactive";
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  start = vi.fn(() => {
    this.state = "recording";
  });
  stop = vi.fn(() => {
    this.state = "inactive";
    this.onstop?.(new Event("stop"));
  });
}

type RecordingState = "inactive" | "recording" | "paused";

function fakeStream() {
  const tracks = [{ stop: vi.fn() }];
  const stream = { getTracks: () => tracks } as unknown as MediaStream;
  return { stream, tracks };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("browser recording safety controller", () => {
  it("uses a 15-second hard stop and discards data when recognition is unavailable", async () => {
    vi.useFakeTimers();
    const { stream, tracks } = fakeStream();
    const recorder = new FakeMediaRecorder();
    const onState = vi.fn();
    const onLimitReached = vi.fn();
    const controller = new RecordingController(
      { onState, onLimitReached },
      {
        getUserMedia: async () => stream,
        createRecorder: vi.fn(() => recorder as unknown as MediaRecorder),
        now: () => 0,
      },
    );

    await controller.start();
    expect(controller.currentState).toBe("recording");
    expect(recorder.start).toHaveBeenCalledWith(250);
    expect(MAX_RECORDING_MS).toBe(15_000);
    recorder.ondataavailable?.({ data: new Blob(["synthetic audio"]) } as BlobEvent);

    await vi.advanceTimersByTimeAsync(MAX_RECORDING_MS);
    expect(onLimitReached).toHaveBeenCalledOnce();
    expect(recorder.stop).toHaveBeenCalledOnce();
    expect(controller.currentState).toBe("completed");
    expect(onState).toHaveBeenLastCalledWith("completed", undefined);
    expect(tracks[0].stop).toHaveBeenCalledOnce();
  });

  it("delivers the final browser chunk only after stop, while releasing the mic immediately", async () => {
    const { stream, tracks } = fakeStream();
    const recorder = new FakeMediaRecorder();
    recorder.stop.mockImplementation(() => { recorder.state = "inactive"; });
    const onState = vi.fn();
    const controller = new RecordingController({ captureAudio: true, onState }, {
      getUserMedia: async () => stream, createRecorder: () => recorder as unknown as MediaRecorder,
    });
    await controller.start();
    const chunk = (s: string) => recorder.ondataavailable?.({ data: new Blob([s], { type: "audio/webm" }) } as BlobEvent);
    chunk("first"); controller.stop();
    expect(tracks[0].stop).toHaveBeenCalledOnce();
    expect(onState.mock.lastCall?.[0]).toBe("recording");
    chunk("-last"); recorder.onstop?.(new Event("stop"));
    const [state, , audio] = onState.mock.lastCall!;
    expect(state).toBe("completed");
    expect(audio.type).toBe("audio/webm");
    expect(await audio.text()).toBe("first-last");
  });

  it("cancels while browser permission is pending and stops a late stream without creating a recorder", async () => {
    let resolveStream!: (stream: MediaStream) => void;
    const pending = new Promise<MediaStream>((resolve) => {
      resolveStream = resolve;
    });
    const { stream, tracks } = fakeStream();
    const createRecorder = vi.fn((_stream: MediaStream) => {
      throw new Error("Recorder must not be constructed after cancellation.");
    });
    const controller = new RecordingController({}, {
      getUserMedia: () => pending,
      createRecorder,
    });

    const starting = controller.start();
    expect(controller.currentState).toBe("requesting");
    controller.cancel();
    expect(controller.currentState).toBe("cancelled");
    resolveStream(stream);
    await starting;
    expect(createRecorder).not.toHaveBeenCalled();
    expect(tracks[0].stop).toHaveBeenCalledOnce();
  });

  it("discards an active recording on cancel and never exposes a transcript", async () => {
    const { stream, tracks } = fakeStream();
    const recorder = new FakeMediaRecorder();
    const states: string[] = [];
    const controller = new RecordingController(
      { captureAudio: true, onState: (state, _, audio) => {
        expect(audio).toBeUndefined();
        states.push(state);
      } },
      {
        getUserMedia: async () => stream,
        createRecorder: () => recorder as unknown as MediaRecorder,
      },
    );

    await controller.start();
    recorder.ondataavailable?.({ data: new Blob(["discard me"]) } as BlobEvent);
    controller.cancel();
    expect(controller.currentState).toBe("cancelled");
    expect(states).toContain("cancelled");
    expect(tracks[0].stop).toHaveBeenCalledOnce();
    expect("transcript" in controller).toBe(false);
  });

  it.each([
    ["NotAllowedError", "permission-denied"],
    ["NotFoundError", "microphone-missing"],
    ["NotReadableError", "microphone-busy"],
    ["NotSupportedError", "recorder-unsupported"],
  ] as const)("reports %s accurately and does not fabricate a transcript", async (name, failure) => {
    const onState = vi.fn();
    const controller = new RecordingController(
      { onState },
      {
        getUserMedia: async () => {
          throw new DOMException("synthetic test error", name);
        },
      },
    );
    await controller.start();
    expect(controller.currentState).toBe("error");
    expect(onState).toHaveBeenLastCalledWith("error", failure);
    expect("transcript" in controller).toBe(false);
  });
});
