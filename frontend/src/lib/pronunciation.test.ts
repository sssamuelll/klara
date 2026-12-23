import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { scoreAudio, startMicRecording } from "./pronunciation";

const audio = new Blob(["x"], { type: "audio/webm" });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a take that could not be scored says whose fault it was", () => {
  it.each([
    ["the proxy's 502 page", 502, "<html><h1>502 Bad Gateway</h1></html>", "scoring_failed"],
    ["an empty 504", 504, "", "scoring_failed"],
    ["the proxy's 413 page", 413, "<html><h1>413 Request Entity Too Large</h1></html>", "audio_too_large"],
    ["a plain-text 500", 500, "Internal Server Error", "unknown"],
    ["the audio gate's reason", 422, '{"detail":{"reason":"clipping","message":"…"}}', "audio_clipping"],
  ])("%s", async (_, status, body, kind) => {
    vi.stubGlobal("fetch", async () => new Response(body, { status }));
    await expect(scoreAudio(audio, "Hallo", "de")).rejects.toMatchObject({ kind });
  });

  it("only a request that never got out is the learner's connection", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(scoreAudio(audio, "Hallo", "de")).rejects.toMatchObject({ kind: "network" });
  });
});

describe("a connection that hangs does not keep the learner waiting forever", () => {
  it.each([
    ["a scored take", () => api.scorePronunciation(audio, "Hallo", "de")],
    ["a spoken answer in the exam", () => api.resolveMC("s1", audio, ["Brot", "Käse"], "de")],
    ["the exam itself", () => api.getStoryQuiz("s1")],
    ["saving that the story is finished", () => api.finishStory("s1")],
    ["an article in the exam", () => api.recordGenderAttempt("s1", { vocab_item_id: "v1", picked_article: "der" })],
    ["an article in the review", () => api.gradeGender({ vocab_item_id: "v1", picked_article: "der" })],
    ["a lesson", () => api.sesion("de")],
    ["any other request", () => api.listModules()],
    ["signing in", () => api.login("ana@example.com", "secret")],
  ])("%s", async (_, send) => {
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() =>
      AbortSignal.abort(new DOMException("too slow", "TimeoutError")),
    );
    vi.stubGlobal(
      "fetch",
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          if (init.signal?.aborted) reject(init.signal.reason);
        }),
    );
    await expect(send()).rejects.toThrow("too slow");
  });
});

describe("a spoken turn", () => {
  const turn = (signal?: AbortSignal) =>
    api.speakTurn(audio, { language: "de", focusSound: "ü", focusExamples: [], history: [], signal });
  const hangs = () =>
    vi.stubGlobal(
      "fetch",
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          if (init.signal?.aborted) reject(init.signal.reason);
          init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
  afterEach(() => void vi.useRealTimers());

  it("goes out on a phone without AbortSignal.any (iOS 16, Chrome 111)", async () => {
    vi.stubGlobal("AbortSignal", { timeout: AbortSignal.timeout });
    vi.stubGlobal("fetch", async () => Response.json({ noSpeech: true }));
    await expect(turn(new AbortController().signal)).resolves.toEqual({ noSpeech: true });
  });

  it("gives up after a minute", async () => {
    vi.useFakeTimers();
    hangs();
    const given = expect(turn()).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(60_000);
    await given;
  });

  it("stops when the learner ends the conversation", async () => {
    hangs();
    const leaving = new AbortController();
    const given = expect(turn(leaving.signal)).rejects.toMatchObject({ name: "AbortError" });
    leaving.abort();
    await given;
  });
});

describe("a microphone that does not open says why", () => {
  const rejecting = (name: string) =>
    vi.stubGlobal("navigator", {
      mediaDevices: {
        getUserMedia: async () => {
          throw new DOMException("no", name);
        },
      },
    });

  it.each([
    ["the learner said no", "NotAllowedError", "mic_denied"],
    ["the page may not use it", "SecurityError", "mic_denied"],
    ["a call is using it", "NotReadableError", "mic_failed"],
    ["there is none", "NotFoundError", "mic_failed"],
  ])("%s", async (_, name, kind) => {
    rejecting(name);
    await expect(startMicRecording()).rejects.toMatchObject({ kind });
  });

  it("lets go of the microphone when the recorder cannot start", async () => {
    const track = { stop: vi.fn() };
    const node = { connect: () => undefined, disconnect: () => undefined };
    const context = {
      state: "running",
      createMediaStreamSource: () => node,
      createAnalyser: () => node,
      close: vi.fn(async () => undefined),
    };
    vi.stubGlobal("navigator", {
      mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) },
    });
    vi.stubGlobal("window", { AudioContext: function () { return context; } });
    vi.stubGlobal("MediaRecorder", function () {
      throw new DOMException("mime type refused", "NotSupportedError");
    });
    await expect(startMicRecording()).rejects.toMatchObject({ kind: "mic_failed" });
    expect(track.stop).toHaveBeenCalled();
    expect(context.close).toHaveBeenCalled();
  });
});
