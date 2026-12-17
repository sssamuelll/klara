import { expect, it } from "vitest";
import { enElHueco, evaluarHueco, type ContenidoHueco } from "./hueco";

const c: ContenidoHueco = {
  item: "de:patron:sein",
  faceta: "aplicar",
  antes: "Ich ",
  despues: " müde.",
  es: "Estoy cansado.",
  opciones: ["bist", "bin"],
  correcta: "bin",
  porque: null,
};

it("acierta con la correcta y guarda la frase", () => {
  expect(evaluarHueco(c, "bin", 800)).toEqual({
    item: "de:patron:sein",
    faceta: "aplicar",
    acierto: true,
    pistas: 0,
    ms: 800,
    detalle: { elegida: "bin", correcta: "bin", frase: "Ich ___ müde." },
  });
  expect(evaluarHueco(c, "bist", 800).acierto).toBe(false);
});

it("lo que abre la frase va con mayúscula", () => {
  expect(enElHueco("", "bist")).toBe("Bist");
  expect(enElHueco("Ich ", "bin")).toBe("bin");
});
