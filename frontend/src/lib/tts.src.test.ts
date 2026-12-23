import { afterEach, describe, expect, it, vi } from "vitest";

// El audio del catálogo (kana, pares mínimos) suena por speak() con `src`: el
// mismo elemento desbloqueado y el mismo respaldo que el TTS en vivo.
const h = vi.hoisted(() => ({ nativo: false }));
vi.mock("./native", () => ({
  isNative: () => h.nativo,
  getToken: async () => null,
  setToken: async () => undefined,
  clearToken: async () => undefined,
  authHeaders: async () => ({}),
  tap: () => undefined,
}));

class FakeAudio {
  static creados: FakeAudio[] = [];
  src = "";
  preload = "";
  preservesPitch = true;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  currentTime = 0;
  ended = false;
  duration = Number.NaN;
  oyentes: Record<string, (() => void)[]> = {};
  constructor() {
    FakeAudio.creados.push(this);
  }
  addEventListener(tipo: string, fn: () => void) {
    (this.oyentes[tipo] ??= []).push(fn);
  }
  emitir(tipo: string) {
    for (const fn of this.oyentes[tipo] ?? []) fn();
  }
  // Como el navegador (verificado en Chromium): load() devuelve playbackRate a defaultPlaybackRate.
  load() {
    this.playbackRate = this.defaultPlaybackRate;
  }
  pause() {}
  play() {
    return Promise.resolve();
  }
}
vi.stubGlobal("Audio", FakeAudio);

// Web Speech: el respaldo cuando el archivo no carga.
class FakeUtterance {
  lang = "";
  voice: unknown = null;
  rate = 1;
  onend: unknown = null;
  onerror: unknown = null;
  constructor(public text: string) {}
}
const dichas: FakeUtterance[] = [];
vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
vi.stubGlobal("window", {
  speechSynthesis: { speak: (u: FakeUtterance) => dichas.push(u), cancel: () => undefined, getVoices: () => [] },
});

const { getTTSState, setPlaybackRate, speak, stop } = await import("./tts");
const ultimo = () => FakeAudio.creados[FakeAudio.creados.length - 1];
const tic = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  stop();
  dichas.length = 0;
});

describe("speak con un archivo", () => {
  it("reproduce el archivo y no pide TTS", async () => {
    speak("あ", "ja", { src: "/api/v1/audio/ja/a.mp3" });
    await tic();
    expect(ultimo().src).toBe("/api/v1/audio/ja/a.mp3");
  });

  it("sin src sigue pidiendo TTS", async () => {
    speak("Hallo", "de");
    await tic();
    expect(ultimo().src).toContain("/tts?text=Hallo");
  });

  it("la velocidad sobrevive a load(): también va en defaultPlaybackRate", async () => {
    speak("あ", "ja", { src: "/api/v1/audio/ja/a.mp3", rate: 0.75 });
    await tic();
    expect([ultimo().defaultPlaybackRate, ultimo().playbackRate]).toEqual([0.75, 0.75]);
  });

  it("changing the speed changes the voice that is sounding, and the audio that is still loading", async () => {
    speak("Hallo", "de");
    setPlaybackRate(0.75);
    await tic();
    expect([ultimo().defaultPlaybackRate, ultimo().playbackRate]).toEqual([0.75, 0.75]);
    setPlaybackRate(1);
    expect(ultimo().playbackRate).toBe(1);
  });

  it("when the phone pauses the voice, whoever was waiting for it can go on", async () => {
    const onDone = vi.fn();
    speak("Hallo", "de", { onDone });
    await tic();
    for (const e of ["play", "playing", "pause"]) ultimo().emitir(e);
    await tic();
    expect(onDone.mock.calls).toEqual([["interrupted"]]);
  });

  it.each(["pause", "ended"])("in the shell, the «%s» of what was sounding before is not the end of what is loading", async (event) => {
    h.nativo = true;
    const download = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("502"));
    const own = window.speechSynthesis;
    (window as { speechSynthesis?: unknown }).speechSynthesis = undefined;
    try {
      const onDone = vi.fn();
      speak("Hallo", "de", { onDone });
      // Both share one element, and a browser sends its events later.
      ultimo().emitir(event);
      await tic();
      expect([getTTSState().unheard, onDone.mock.calls]).toEqual(["Hallo", [["error"]]]);
    } finally {
      (window as { speechSynthesis?: unknown }).speechSynthesis = own;
      download.mockRestore();
      h.nativo = false;
    }
  });

  it("in the shell, what was sounding before does not count as the start of what is loading", async () => {
    h.nativo = true;
    const download = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("not audio"));
    try {
      speak("Hallo", "de");
      ultimo().emitir("playing");
      await vi.waitFor(() => expect(ultimo().src).toContain("blob:"));
      ultimo().emitir("error");
      expect(dichas.map((u) => u.text)).toEqual(["Hallo"]);
    } finally {
      download.mockRestore();
      h.nativo = false;
    }
  });

  it("the pause a browser sends at the end is not an interruption", async () => {
    const onDone = vi.fn();
    speak("Hallo", "de", { onDone });
    await tic();
    ultimo().ended = true;
    ultimo().emitir("pause");
    ultimo().emitir("ended");
    await tic();
    expect(onDone.mock.calls).toEqual([["ended"]]);
  });

  it("si el archivo no carga, lo dice Web Speech una sola vez, en ja-JP", async () => {
    speak("あ", "ja", { src: "/api/v1/audio/ja/a.mp3" });
    await tic();
    ultimo().emitir("error");
    ultimo().emitir("error");
    expect(dichas.map((u) => [u.text, u.lang])).toEqual([["あ", "ja-JP"]]);
  });

  it("says which text never sounded, until something else is asked for", async () => {
    const onDone = vi.fn();
    speak("Hallo", "de", { onDone });
    await tic();
    // The order of a real browser when the download fails: `play` only says that it was asked for.
    ultimo().emitir("play");
    ultimo().emitir("error");
    await tic();
    expect([dichas.length, getTTSState().unheard, onDone.mock.calls.length]).toEqual([1, null, 0]);
    (dichas[0].onerror as () => void)();
    expect(getTTSState().unheard).toBe("Hallo");
    speak("Tschüss", "de");
    expect(getTTSState().unheard).toBe(null);
  });

  it("a voice that breaks off half way is not started again in another one", async () => {
    const onDone = vi.fn();
    speak("Hallo", "de", { onDone });
    await tic();
    for (const e of ["play", "playing", "error"]) ultimo().emitir(e);
    await tic();
    expect([dichas.length, getTTSState().unheard, onDone.mock.calls]).toEqual([0, "Hallo", [["error"]]]);
  });

  it("says it too where the browser has no voice of its own", async () => {
    const own = window.speechSynthesis;
    (window as { speechSynthesis?: unknown }).speechSynthesis = undefined;
    try {
      speak("Hallo", "de");
      await tic();
      ultimo().emitir("error");
      expect(getTTSState().unheard).toBe("Hallo");
    } finally {
      (window as { speechSynthesis?: unknown }).speechSynthesis = own;
    }
  });

  it("en el cascarón el src ya llega absoluto: no se baja con fetch", async () => {
    h.nativo = true;
    const espia = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no debía llamarse"));
    try {
      speak("あ", "ja", { src: "https://api.klara.app/api/v1/audio/ja/a.mp3" });
      await tic();
      expect(espia).not.toHaveBeenCalled();
      expect(ultimo().src).toBe("https://api.klara.app/api/v1/audio/ja/a.mp3");
    } finally {
      espia.mockRestore();
      h.nativo = false;
    }
  });
});
