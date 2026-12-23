import { describe, expect, it } from "vitest";
import { evaluarPar, type ContenidoPar } from "./parMinimo";

const c: ContenidoPar = {
  item: "en:contraste:ɪ-iː",
  faceta: "oir",
  par: [
    { palabra: "ship", fonema: "ɪ", audio: "/audio/en/ship.mp3" },
    { palabra: "sheep", fonema: "iː", audio: "/audio/en/sheep.mp3" },
  ],
  correcta: 1,
};

describe("evaluarPar", () => {
  it("acierta y guarda en palabras lo que sonó y lo elegido", () => {
    expect(evaluarPar(c, 1, 0, 900)).toEqual({
      item: "en:contraste:ɪ-iː",
      faceta: "oir",
      acierto: true,
      pistas: 0,
      ms: 900,
      detalle: { sono: "sheep", elegida: "sheep" },
    });
  });

  it("falla con la otra", () => {
    expect(evaluarPar(c, 0, 0, 900)).toMatchObject({ acierto: false, detalle: { sono: "sheep", elegida: "ship" } });
  });

  it("escuchar más lento cuenta como pista", () => {
    expect(evaluarPar(c, 1, 1, 900)).toMatchObject({ acierto: true, pistas: 1 });
  });
});
