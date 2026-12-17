import { describe, expect, it } from "vitest";
import { ARTICULOS, evaluarArticulo, type CasoGramatical, type ContenidoArticulo, type Genero } from "./articulo";

const CASOS: CasoGramatical[] = ["nominativo", "acusativo", "dativo"];
const c = (genero: Genero, caso: CasoGramatical, over: Partial<ContenidoArticulo> = {}): ContenidoArticulo => ({
  item: "de:sustantivo:Frau",
  faceta: "genero",
  palabra: "Frau",
  significado: "la mujer",
  genero,
  caso,
  casos: CASOS,
  rige: caso === "nominativo" ? null : "helfen",
  antes: "Ich helfe ",
  despues: " Frau.",
  es: "Ayudo a la mujer.",
  opciones: ["der", "die", "das", "den", "dem"],
  correcta: ARTICULOS[caso][genero],
  nota: null,
  ...over,
});
const resumen = (x: ContenidoArticulo, elegido: string) =>
  evaluarArticulo(x, elegido, 900).map((e) => `${e.item.split(":").slice(1).join(":")} ${e.acierto ? "bien" : "mal"}`);

describe("evaluarArticulo: lo correcto", () => {
  it("en nominativo solo dice del género: el nominativo no es un ítem", () => {
    expect(resumen(c("f", "nominativo"), "die")).toEqual(["sustantivo:Frau bien"]);
  });

  it("en un caso, del género y de la regla", () => {
    expect(resumen(c("f", "dativo"), "der")).toEqual(["sustantivo:Frau bien", "caso:dativo bien"]);
  });
});

// La tabla de la spec §3.3: «Ich helfe ___ Frau».
describe("evaluarArticulo: cada dimensión por separado", () => {
  it.each([
    ["die", ["sustantivo:Frau bien", "caso:dativo mal"]],
    ["dem", ["sustantivo:Frau mal", "caso:dativo bien"]],
    ["das", ["sustantivo:Frau mal", "caso:dativo mal"]],
  ])("der Frau, y eliges %s", (elegido, esperado) => {
    expect(resumen(c("f", "dativo"), elegido)).toEqual(esperado);
  });

  it("si las lecturas no coinciden, esa dimensión no se registra", () => {
    // «der» por «den»: (m, nominativo) o (f, dativo). El género no se sabe; el caso, sí.
    expect(resumen(c("m", "acusativo"), "der")).toEqual(["caso:acusativo mal"]);
  });

  it("con menos casos en juego hay menos dudas", () => {
    const x = c("m", "acusativo", { casos: ["nominativo", "acusativo"] });
    expect(resumen(x, "der")).toEqual(["sustantivo:Frau bien", "caso:acusativo mal"]);
  });
});

describe("evaluarArticulo: una respuesta mala siempre deja un fallo", () => {
  it("«den» donde iba «der»: el género está bien y sobra el acusativo", () => {
    expect(resumen(c("m", "nominativo"), "den")).toEqual(["sustantivo:Frau bien", "caso:acusativo mal"]);
  });

  it("si nada se puede saber, falla lo que se preguntaba", () => {
    // «der» por «dem» (m, dativo): (m, nominativo) o (f, dativo).
    expect(resumen(c("m", "dativo"), "der")).toEqual(["sustantivo:Frau mal"]);
    expect(resumen(c("m", "dativo", { faceta: "aplicar" }), "der")).toEqual(["caso:dativo mal"]);
  });

  it("en toda la tabla: acierta todo o falla algo, y nunca dice dos cosas de lo mismo", () => {
    for (const genero of ["m", "f", "n"] as Genero[]) {
      for (const caso of CASOS) {
        for (const faceta of ["genero", "aplicar"] as const) {
          const x = c(genero, caso, { faceta });
          for (const elegido of x.opciones) {
            const evs = evaluarArticulo(x, elegido, 1);
            expect(evs.every((e) => e.acierto)).toBe(elegido === x.correcta);
            expect(new Set(evs.map((e) => e.item)).size).toBe(evs.length);
          }
        }
      }
    }
  });
});

it("la evidencia guarda qué elegiste", () => {
  const [ev] = evaluarArticulo(c("f", "nominativo"), "das", 1234);
  expect(ev).toMatchObject({ pistas: 0, ms: 1234, detalle: { elegido: "das", correcto: "die", caso: "nominativo" } });
});
