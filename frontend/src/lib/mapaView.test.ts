import { describe, expect, it } from "vitest";
import type { Faceta, ItemSabido, LeccionEnMapa, MapaDetalle, UnidadEnMapa } from "../api/types";
import { celda, columnas, escalaDe, filaDeLeccion, leyenda, partirEtiqueta, tipoDe, unidadAbierta } from "./mapaView";

const leccion = (estado: LeccionEnMapa["estado"], over: Partial<LeccionEnMapa> = {}): LeccionEnMapa => ({
  id: "ja/hiragana/ka",
  unidad: "hiragana",
  leccion: "ka",
  titulo: "か き く け こ",
  bajada: "la fila de か",
  estado,
  ...over,
});

const unidad = (id: string, estados: LeccionEnMapa["estado"][]): UnidadEnMapa => ({
  id,
  titulo: id,
  nivel: "A1",
  puedo: [],
  vista: "lista",
  filas: null,
  lecciones: estados.map((e, i) => leccion(e, { id: `de/${id}/l${i}`, unidad: id, leccion: `l${i}` })),
  sabes: [],
});

const sabido = (item: string, niveles: (0 | 1 | 2)[], over: Partial<ItemSabido> = {}): ItemSabido => ({
  item,
  etiqueta: item,
  genero: null,
  facetas: niveles.map((nivel, i) => ({ faceta: (["reconocer", "oir", "escribir"] as const)[i], nivel })),
  ...over,
});

describe("filaDeLeccion", () => {
  it("hecha: se repite en práctica", () => {
    expect(filaDeLeccion(leccion("hecha", { id: "ja/hiragana/a" }), "ja")).toEqual({
      estado: "mastered",
      meta: "hecha",
      ruta: "/leccion/ja/hiragana/a",
      bajada: "La fila de か",
    });
  });

  it("actual: «Hoy», y abre la línea del idioma", () => {
    expect(filaDeLeccion(leccion("actual"), "ja")).toEqual({ estado: "now", meta: "hoy", ruta: "/sesion/ja", bajada: "La fila de か" });
  });

  it("siguiente: pendiente, y no abre nada", () => {
    expect(filaDeLeccion(leccion("siguiente"), "ja")).toEqual({
      estado: "pending",
      meta: "siguiente",
      ruta: null,
      bajada: "La fila de か",
    });
  });

  it("bloqueada: bloqueada, y no abre nada", () => {
    expect(filaDeLeccion(leccion("bloqueada"), "ja")).toEqual({
      estado: "locked",
      meta: "bloqueada",
      ruta: null,
      bajada: "La fila de か",
    });
  });

  it("la bajada empieza con mayúscula; si abre con comillas, queda igual", () => {
    expect(filaDeLeccion(leccion("siguiente", { bajada: "el objeto directo: «der» cambia a «den»" }), "de").bajada).toBe(
      "El objeto directo: «der» cambia a «den»",
    );
    expect(filaDeLeccion(leccion("siguiente", { bajada: "«sein»: ser y estar" }), "de").bajada).toBe("«sein»: ser y estar");
  });
});

describe("unidadAbierta", () => {
  const mapa = (unidades: UnidadEnMapa[]) => ({ unidades }) as Pick<MapaDetalle, "unidades">;

  it("la unidad de la lección actual", () => {
    const m = mapa([unidad("u1", ["hecha", "hecha"]), unidad("u2", ["hecha", "actual", "siguiente"]), unidad("u3", ["bloqueada"])]);
    expect(unidadAbierta(m)).toBe("u2");
  });

  it("sin lección actual (mapa terminado) no se abre ninguna", () => {
    expect(unidadAbierta(mapa([unidad("u1", ["hecha"])]))).toBeNull();
  });
});

describe("escalaDe", () => {
  it("el punto y los hitos de la escala de japonés", () => {
    const { x, hitos } = escalaDe({ escala: ["かな", "N5", "N4", "N3"], posicion: 0.11 });
    expect(x).toBe(11);
    expect(hitos.map((h) => h.rotulo)).toEqual(["かな", "N5", "N4", "N3"]);
    expect(hitos.map((h) => h.left)).toEqual([0, 33.3, 66.7, 100]);
    expect(hitos.map((h) => h.pasado)).toEqual([true, false, false, false]);
  });

  it("justo en un hito (la posición ya viene redondeada a tres decimales): ese hito cuenta como alcanzado", () => {
    const { hitos } = escalaDe({ escala: ["A1", "A2", "B1"], posicion: 0.5 });
    expect(hitos.map((h) => h.pasado)).toEqual([true, true, false]);
    const jp = escalaDe({ escala: ["かな", "N5", "N4", "N3"], posicion: 0.333 });
    expect(jp.hitos.map((h) => h.pasado)).toEqual([true, true, false, false]);
  });

  it("una escala de un solo nivel no divide por cero", () => {
    const { hitos } = escalaDe({ escala: ["A1"], posicion: 0 });
    expect(hitos).toEqual([{ rotulo: "A1", left: 0, pasado: true }]);
  });
});

describe("partirEtiqueta", () => {
  it("un sustantivo: el artículo aparte, para pintarlo con el color de su género", () => {
    expect(partirEtiqueta(sabido("de:sustantivo:Tisch", [], { etiqueta: "der Tisch", genero: "m" }))).toEqual({ art: "der", resto: "Tisch" });
    expect(partirEtiqueta(sabido("de:sustantivo:Küche", [], { etiqueta: "die Küche", genero: "f" }))).toEqual({ art: "die", resto: "Küche" });
    expect(partirEtiqueta(sabido("de:sustantivo:Kind", [], { etiqueta: "das Kind", genero: "n" }))).toEqual({ art: "das", resto: "Kind" });
  });

  it("lo que no es un sustantivo va entero", () => {
    expect(partirEtiqueta(sabido("de:frase:x", [], { etiqueta: "Ich hätte gern einen Kaffee." }))).toEqual({
      art: null,
      resto: "Ich hätte gern einen Kaffee.",
    });
  });

  it("si la etiqueta no empieza por el artículo de su género, no se inventa uno", () => {
    expect(partirEtiqueta(sabido("de:sustantivo:Tisch", [], { etiqueta: "Tisch", genero: "m" }))).toEqual({ art: null, resto: "Tisch" });
  });
});

describe("tipoDe", () => {
  it.each([
    ["ja:kana:あ", "kana"],
    ["de:sustantivo:Tisch", "sustantivo"],
    ["de:frase:wie-heisst-du", "frase"],
    ["de:caso:acusativo", "regla"],
    ["de:patron:endungen", "regla"],
    ["en:contraste:ɪ-iː", "contraste"],
    ["roto", null],
  ])("%s → %s", (item, tipo) => {
    expect(tipoDe(item)).toBe(tipo);
  });
});

describe("leyenda", () => {
  const con = (item: string, ...facetas: Faceta[]) => ({ ...sabido(item, []), facetas: facetas.map((faceta) => ({ faceta, nivel: 0 as const })) });

  it("un tipo por línea, en el orden en que aparece, con las facetas que tiene", () => {
    const sabes = [
      con("de:sustantivo:Tisch", "reconocer", "genero"),
      con("de:frase:a", "armar", "oir"),
      con("de:sustantivo:Kind", "reconocer", "genero"),
      con("de:patron:endungen", "aplicar"),
      con("de:caso:dativo", "aplicar"),
    ];
    expect(leyenda(sabes)).toEqual([
      { tipo: "sustantivo", facetas: ["reconocer", "genero"] },
      { tipo: "frase", facetas: ["armar", "oir"] },
      { tipo: "regla", facetas: ["aplicar"] },
    ]);
  });

  it("sin ítems, sin leyenda", () => {
    expect(leyenda([])).toEqual([]);
  });
});

describe("celda y columnas", () => {
  const porItem = new Map([
    ["ja:kana:あ", sabido("ja:kana:あ", [2, 2, 1], { etiqueta: "あ" })],
    ["ja:kana:か", sabido("ja:kana:か", [0, 0, 0], { etiqueta: "か" })],
  ]);

  it("un hueco de la tabla (null) o una clave que el mapa no trae", () => {
    expect(celda(null, porItem)).toEqual({ estado: "hueco", item: null });
    expect(celda("ja:kana:zz", porItem)).toEqual({ estado: "hueco", item: null });
  });

  it("un kana sin ninguna faceta vista va apagado; con alguna, normal", () => {
    expect(celda("ja:kana:か", porItem).estado).toBe("nuevo");
    const c = celda("ja:kana:あ", porItem);
    expect(c.estado).toBe("visto");
    expect(c.item?.etiqueta).toBe("あ");
  });

  it("las columnas son las de la fila más larga, y nunca cero", () => {
    expect(columnas([["a", "b", "c", "d", "e"], ["f", null, "g"]])).toBe(5);
    expect(columnas([])).toBe(1);
  });
});
