import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTTSState, speak, stop } from "./tts";
import { useMicTake } from "./useMicScorer";

// Node has neither a microphone nor speakers: this one opens when the test says so.
const mic = vi.hoisted(() => ({ asked: () => {}, open: () => {} }));
vi.mock("./pronunciation", () => ({
  startMicRecording: () => {
    mic.asked();
    return new Promise((resolve) => {
      mic.open = () => resolve({ analyser: null, stop: async () => null, cancel: () => undefined });
    });
  },
}));
vi.mock("./silenceDetector", () => ({ startSilenceDetector: () => () => undefined }));
vi.stubGlobal("window", { setTimeout: () => 0 });
vi.stubGlobal(
  "Audio",
  class {
    addEventListener() {}
    load() {}
    pause() {}
    play = async () => undefined;
  },
);

function startTake(): Promise<void> {
  let start = async () => {};
  renderToStaticMarkup(
    createElement(() => {
      start = useMicTake(async () => "scored").start;
      return null;
    }),
  );
  return start();
}
const speaking = () => getTTSState().text !== null;

afterEach(stop);

describe("Klara's voice never ends up in the take", () => {
  it("she is quiet before the microphone opens", () => {
    speak("Sie isst Brot.", "de");
    let heard: boolean | null = null;
    mic.asked = () => (heard = speaking());
    void startTake();
    expect(heard).toBe(false);
  });

  it("she is quiet when it is open, even if asked to speak in between", async () => {
    const take = startTake();
    speak("Sie isst Brot.", "de");
    mic.open();
    await take;
    expect(speaking()).toBe(false);
  });
});
