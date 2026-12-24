import { describe, expect, it } from "vitest";
import { completa, estaBien, evaluarOrden, inicialOrden, palabras, pista, poner, quitar, resuelta, type ContenidoOrdenar } from "./ordenar";

const c: ContenidoOrdenar = {
  item: "de:frase:heute",
  faceta: "armar",
  de: "Heute arbeite ich nicht.",
  es: "Hoy no trabajo.",
  banco: ["nicht", "ich", "arbeitet", "heute", "arbeite"],
  ordenes: [
    ["heute", "arbeite", "ich", "nicht"],
    ["ich", "arbeite", "heute", "nicht"],
  ],
  nota: null,
};
const armar = (...fichas: string[]) => fichas.reduce((e, f) => poner(e, c.banco.indexOf(f)), inicialOrden);

describe("armar la frase", () => {
  it("las fichas van en el orden en que se tocan, y una se quita tocándola", () => {
    const e = armar("heute", "ich", "arbeite");
    expect(palabras(c, e)).toEqual(["heute", "ich", "arbeite"]);
    expect(palabras(c, quitar(e, c.banco.indexOf("ich")))).toEqual(["heute", "arbeite"]);
  });

  it("la misma ficha no se pone dos veces", () => {
    const e = armar("heute");
    expect(poner(e, c.banco.indexOf("heute"))).toBe(e);
  });

  it("no se puede comprobar hasta tener tantas palabras como la frase", () => {
    expect(completa(c, armar("heute", "arbeite", "ich"))).toBe(false);
    expect(completa(c, armar("heute", "arbeite", "ich", "nicht"))).toBe(true);
  });
});

describe("estaBien", () => {
  it("vale cualquiera de los órdenes, sin mirar mayúsculas", () => {
    expect(estaBien(c, armar("heute", "arbeite", "ich", "nicht"))).toBe(true);
    expect(estaBien(c, armar("ich", "arbeite", "heute", "nicht"))).toBe(true);
    expect(estaBien({ ...c, ordenes: [["Heute", "arbeite", "ich", "nicht"]] }, armar("heute", "arbeite", "ich", "nicht"))).toBe(true);
    expect(estaBien(c, armar("heute", "ich", "arbeite", "nicht"))).toBe(false);
    expect(estaBien(c, armar("heute", "arbeite", "ich", "nicht", "arbeitet"))).toBe(false);
  });
});

describe("pista", () => {
  it("pone la ficha que sigue y quita lo que iba mal", () => {
    let e = pista(c, inicialOrden);
    expect([palabras(c, e), e.pistas]).toEqual([["heute"], 1]);
    e = pista(c, poner(e, c.banco.indexOf("nicht")));
    expect([palabras(c, e), e.pistas]).toEqual([["heute", "arbeite"], 2]);
  });

  it("sigue el orden que llevabas, no siempre el primero", () => {
    expect(palabras(c, pista(c, armar("ich")))).toEqual(["ich", "arbeite"]);
  });

  it("con una palabra repetida usa la ficha que queda libre", () => {
    const doble = { ...c, banco: ["die", "und", "die"], ordenes: [["die", "und", "die"]] };
    const e = pista(doble, pista(doble, pista(doble, inicialOrden)));
    expect(palabras(doble, e)).toEqual(["die", "und", "die"]);
    expect(new Set(e.puestas).size).toBe(3);
  });

  it("con la frase ya hecha no cambia nada", () => {
    const e = armar("heute", "arbeite", "ich", "nicht");
    expect(pista(c, e)).toBe(e);
  });
});

describe("evaluarOrden", () => {
  const bien = armar("heute", "arbeite", "ich", "nicht");
  it("acierta con la frase bien armada y guarda lo que armaste", () => {
    expect(evaluarOrden(c, bien, 5000)).toEqual({
      item: "de:frase:heute",
      faceta: "armar",
      acierto: true,
      pistas: 0,
      ms: 5000,
      detalle: { armada: "heute arbeite ich nicht", solved: true },
    });
  });

  it("con dos pistas todavía es un acierto; con tres, la armó la app", () => {
    expect(evaluarOrden(c, { ...bien, pistas: 2 }, 1).acierto).toBe(true);
    expect(evaluarOrden(c, { ...bien, pistas: 3 }, 1).acierto).toBe(false);
  });

  it("and it says whether the sentence ended up right, whatever the hints", () => {
    expect(evaluarOrden(c, { ...bien, pistas: 3 }, 1).detalle?.solved).toBe(true);
    expect(evaluarOrden(c, armar("nicht", "arbeite", "ich", "heute"), 1).detalle?.solved).toBe(false);
  });
});

describe("resuelta", () => {
  it("enseña la frase modelo, también si se falló", () => {
    expect(resuelta(c, armar("heute", "arbeite", "ich", "nicht"))).toBe("Heute arbeite ich nicht.");
    expect(resuelta(c, armar("nicht", "arbeite", "ich", "heute"))).toBe("Heute arbeite ich nicht.");
  });

  it("y si se armó otro orden que también vale, ese", () => {
    expect(resuelta(c, armar("ich", "arbeite", "heute", "nicht"))).toBe("Ich arbeite heute nicht.");
  });
});
