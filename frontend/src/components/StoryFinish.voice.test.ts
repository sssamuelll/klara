import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MCResolveResponse, Story } from "../api/types";
import { setLanguage } from "../i18n";
import type { PronunciationError, PronunciationErrorKind } from "../lib/pronunciation";
import type { MicScorerPhase } from "../lib/useMicScorer";
import es from "../locales/es/common.json";
import { ClozeQuestion, MCQuestion, ShadowQuestion } from "./StoryFinish";

// Node has no microphone, so each test puts the take in the phase it is about.
const mic = vi.hoisted(() => ({
  phase: "idle" as MicScorerPhase,
  result: null as unknown,
  error: null as PronunciationError | null,
}));
vi.mock("../lib/useMicScorer", () => {
  const useTake = () => ({
    ...mic,
    level: "good",
    analyser: null,
    start: async () => undefined,
    stop: async () => undefined,
    cancel: () => undefined,
    reset: () => undefined,
  });
  return { useMicTake: useTake, useMicScorer: useTake };
});

const quiz = es.story.finish.quiz;
const options = ["Brot", "Käse"];
const common = {
  story: { id: "s1", target_language: "de" } as Story,
  isLast: false,
  onAnswered: () => undefined,
  onNext: () => undefined,
};
const cards = {
  mc: () =>
    createElement(MCQuestion, {
      ...common,
      q: { type: "mc", cap: "Frage 1", prompt: "Was isst sie?", options, correct: 0 },
    }),
  cloze: () =>
    createElement(ClozeQuestion, {
      ...common,
      q: { type: "cloze", cap: "Frage 2", sentence_pre: "Sie isst ", sentence_post: ".", answer: "Brot" },
    }),
  shadow: () =>
    createElement(ShadowQuestion, {
      ...common,
      q: { type: "shadow", cap: "Frage 3", sentence: "Sie isst Brot." },
    }),
};
type Card = keyof typeof cards;

function render(card: Card) {
  const html = renderToStaticMarkup(cards[card]());
  const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return {
    text: text(html),
    alert: text(html.match(/<p[^>]*role="alert"[^>]*>.*?<\/p>/s)?.[0] ?? ""),
    /** What the learner can tap, by its label. */
    taps: [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)]
      .filter(([, attrs]) => !/\sdisabled(=|\s|$)/.test(attrs))
      .map(([, , inner]) => text(inner)),
  };
}

beforeAll(() => setLanguage("es"));
beforeEach(() => Object.assign(mic, { phase: "idle", result: null, error: null }));

const kinds = Object.keys(es.pron.error) as PronunciationErrorKind[];
const wayOn: Record<Card, string> = { mc: quiz.reveal, cloze: quiz.reveal, shadow: quiz.next };

describe.each(Object.keys(cards) as Card[])("%s card when the voice fails", (card) => {
  it.each(kinds)("%s: says so, and lets the learner retry or go on", (kind) => {
    Object.assign(mic, { phase: "error", error: { kind } });
    const shown = render(card);
    expect(shown.alert).toBe(es.pron.error[kind]);
    expect(shown.taps).toContain(quiz.mc.tryAgain);
    expect(shown.taps.some((tap) => tap.startsWith(wayOn[card]))).toBe(true);
  });

  it("shows no message while the microphone reopens for the retry", () => {
    Object.assign(mic, { phase: "error", error: null });
    expect(render(card).alert).toBe("");
  });
});

describe("mc card answered by voice", () => {
  const heard = (result: Partial<MCResolveResponse>) => Object.assign(mic, { phase: "scored", result });

  it("keeps the options open when what it heard matches none", () => {
    heard({ transcript: "Wurst", picked_index: null });
    const shown = render("mc");
    expect(shown.text).toContain("«Wurst»");
    for (const option of options) expect(shown.taps.some((tap) => tap.includes(option))).toBe(true);
  });

  it("keeps the options open when the voice fails", () => {
    Object.assign(mic, { phase: "error", error: { kind: "network" } });
    for (const option of options) expect(render("mc").taps.some((tap) => tap.includes(option))).toBe(true);
  });

  it("stops saying it is evaluating once the answer lands", () => {
    heard({ transcript: "Brot", picked_index: 0 });
    const shown = render("mc");
    expect(shown.text).not.toContain(es.story.sentence.evaluating);
    expect(shown.taps).toEqual([expect.stringContaining(quiz.next)]);
  });
});

it.each(Object.keys(cards) as Card[])("%s card while recording: the only thing to tap is stop", (card) => {
  mic.phase = "recording";
  expect(render(card).taps).toEqual([es.story.sentence.stop]);
});
