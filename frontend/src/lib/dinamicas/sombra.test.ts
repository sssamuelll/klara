import { describe, expect, it } from "vitest";
import type { WordScore } from "../../api/types";
import { evaluarSombra, puntajeFonema, type ContenidoSombra } from "./sombra";

const c: ContenidoSombra = {
  item: "en:contraste:ɪ-iː",
  faceta: "pronunciar",
  palabra: "ship",
  audio: "/audio/en/ship.mp3",
  fonema: "ɪ",
  como: "corta",
};

const words = (...puntos: [string, number][]): WordScore[] => [
  {
    word: "ship",
    accuracy_score: 95,
    error_type: "None",
    phonemes: puntos.map(([phoneme, accuracy_score]) => ({ phoneme, accuracy_score })),
  },
];

describe("puntajeFonema", () => {
  it("da el del fonema objetivo, no el de la palabra", () => {
    expect(puntajeFonema(words(["ʃ", 100], ["ɪ", 40], ["p", 100]), "ɪ")).toBe(40);
  });

  it("sin el fonema (o sin palabras), null", () => {
    expect(puntajeFonema(words(["ʃ", 100], ["iː", 90]), "ɪ")).toBeNull();
    expect(puntajeFonema([], "ɪ")).toBeNull();
  });

  it("repetido, gana el peor", () => {
    expect(puntajeFonema(words(["ɪ", 80], ["ɪ", 30], ["ɪ", 99]), "ɪ")).toBe(30);
  });
});

describe("evaluarSombra", () => {
  it("en 59 falla y en 60 pasa", () => {
    expect(evaluarSombra(c, words(["ɪ", 59]), 1200)).toEqual({
      item: "en:contraste:ɪ-iː",
      faceta: "pronunciar",
      acierto: false,
      pistas: 0,
      ms: 1200,
      detalle: { palabra: "ship", fonema: "ɪ", puntos: 59 },
    });
    expect(evaluarSombra(c, words(["ɪ", 60]), 1200)?.acierto).toBe(true);
  });

  it("sin el fonema no hay evidencia", () => {
    expect(evaluarSombra(c, words(["iː", 100]), 1200)).toBeNull();
  });
});
