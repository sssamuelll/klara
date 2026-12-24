import { describe, expect, it } from "vitest";
import type { ActividadOut, Evidencia } from "../api/types";
import {
  AUTO_AVANCE_FRASE_MS,
  AUTO_AVANCE_MS,
  balanceTanteo,
  esperaDe,
  etiquetaItem,
  inicialSesion,
  necesita,
  porReforzar,
  quedoHecha,
  sesionReducer,
  sigueSolo,
  type AccionSesion,
  type EstadoSesion,
} from "./sesion";

const act = (id: string, over: Partial<ActividadOut> = {}): ActividadOut => ({
  id,
  dinamica: "eleccion",
  modo: "practicar",
  items: ["ja:kana:あ"],
  faceta: "reconocer",
  repaso: false,
  contenido: {},
  ...over,
});
const ev = (over: Partial<Evidencia> = {}): Evidencia => ({
  item: "ja:kana:あ",
  faceta: "reconocer",
  acierto: true,
  pistas: 0,
  ms: 900,
  ...over,
});
const correr = (acciones: AccionSesion[], e: EstadoSesion = inicialSesion) =>
  acciones.reduce(sesionReducer, e);
const cargar = (actividades: ActividadOut[]): AccionSesion => ({ tipo: "cargada", actividades });
const responde = (over: Partial<Evidencia> = {}): AccionSesion => ({ tipo: "resultado", evidencias: [ev(over)] });
/** Congela hacia abajo: en un módulo ESM (estricto), mutar algo congelado lanza. */
function congelar<T>(x: T): T {
  if (typeof x === "object" && x !== null && !Object.isFrozen(x)) {
    Object.freeze(x);
    Object.values(x).forEach(congelar);
  }
  return x;
}

describe("sesionReducer", () => {
  it("sin actividades queda vacía", () => {
    expect(correr([cargar([])]).fase).toBe("vacia");
  });

  it("presentar avanza sin pasar por resultado", () => {
    const e = correr([
      cargar([act("a0", { dinamica: "trazo", modo: "presentar", faceta: "escribir" }), act("a1")]),
      { tipo: "resultado", evidencias: [] },
    ]);
    expect([e.fase, e.idx]).toEqual(["actividad", 1]);
  });

  it("si acierta, queda en resultado con todoBien y luego sigue", () => {
    let e = correr([cargar([act("a0"), act("a1")]), responde()]);
    expect([e.fase, e.todoBien]).toEqual(["resultado", true]);
    e = sesionReducer(e, { tipo: "seguir" });
    expect([e.fase, e.idx]).toEqual(["actividad", 1]);
  });

  it("un acierto con pista no es todoBien", () => {
    expect(correr([cargar([act("a0")]), responde({ pistas: 1 })]).todoBien).toBe(false);
  });

  it("acertar con pista no deja nada que corregir; fallar, sí", () => {
    const con = (over: Partial<Evidencia>) => correr([cargar([act("a0")]), responde(over)]).acertoTodo;
    expect([con({}), con({ pistas: 1 }), con({ acierto: false })]).toEqual([true, true, false]);
  });

  it("a right answer that needed too many hints is no hit, but there is nothing to correct", () => {
    const after = (over: Partial<Evidencia>) => {
      const e = correr([cargar([act("a0")]), responde({ acierto: false, ...over })]);
      return [e.acertoTodo, e.solved];
    };
    expect(after({ pistas: 3, detalle: { solved: true } })).toEqual([false, true]);
    expect(after({ detalle: { solved: false } })).toEqual([false, false]);
    expect(after({})).toEqual([false, false]);
    expect(after({ acierto: true })).toEqual([true, true]);
  });

  it("un segundo resultado en la misma actividad se ignora", () => {
    const una = correr([cargar([act("a0"), act("a1")]), responde({ acierto: false })]);
    expect(sesionReducer(una, responde())).toBe(una);
  });

  it("lo fallado en práctica vuelve una vez, tres actividades después", () => {
    const cola = ["a0", "a1", "a2", "a3", "a4", "a5"].map((id) => act(id));
    let e = correr([cargar(cola), responde({ acierto: false })]);
    expect(e.cola.map((a) => a.id)).toEqual(["a0", "a1", "a2", "a3", "a0~r", "a4", "a5"]);
    const sigueBien: AccionSesion[] = [responde(), { tipo: "seguir" }];
    e = correr([{ tipo: "seguir" }, ...sigueBien, ...sigueBien, ...sigueBien], e);
    expect(e.cola[e.idx].id).toBe("a0~r");
    e = sesionReducer(e, responde({ acierto: false }));
    expect(e.cola.filter((a) => a.id.startsWith("a0")).length).toBe(2);
  });

  it("cerca del final, el reintento va al final", () => {
    const e = correr([cargar([act("a0"), act("a1")]), responde({ acierto: false })]);
    expect(e.cola.map((a) => a.id)).toEqual(["a0", "a1", "a0~r"]);
  });

  it("en prueba no se repite y entra al resumen", () => {
    const e = correr([cargar([act("a0", { modo: "comprobar" }), act("a1")]), responde({ acierto: false })]);
    expect(e.cola).toHaveLength(2);
    expect(e.resumen).toEqual({ "ja:kana:あ": { reconocer: "mal" } });
  });

  it("el resumen se queda con lo peor de cada faceta", () => {
    const prueba = (id: string) => act(id, { modo: "comprobar" });
    const e = correr([
      cargar([prueba("a0"), prueba("a1"), prueba("a2")]),
      responde({ acierto: false }),
      { tipo: "seguir" },
      responde(),
      { tipo: "seguir" },
      responde({ pistas: 1, faceta: "oir" }),
    ]);
    expect(e.resumen).toEqual({ "ja:kana:あ": { reconocer: "mal", oir: "pista" } });
    expect(porReforzar(e)).toEqual(["ja:kana:あ"]);
  });

  it("la práctica no entra al resumen", () => {
    expect(correr([cargar([act("a0")]), responde()]).resumen).toEqual({});
  });

  it("apagar escribir salta los trazos, también el de ahora", () => {
    const trazo = (id: string) => act(id, { dinamica: "trazo", faceta: "escribir" });
    const e = correr([cargar([trazo("a0"), trazo("a1"), act("a2")]), { tipo: "apagar", capacidad: "escribir" }]);
    expect([e.fase, e.idx]).toEqual(["actividad", 2]);
    expect(e.saltadas).toEqual(["a0", "a1"]);
  });

  it("si se salta todo, termina", () => {
    const oir = (id: string) => act(id, { faceta: "oir" });
    const e = correr([cargar([oir("a0"), oir("a1")]), { tipo: "apagar", capacidad: "escuchar" }]);
    expect(e.fase).toBe("fin");
  });

  it("termina después de la última", () => {
    const e = correr([cargar([act("a0")]), responde(), { tipo: "seguir" }]);
    expect(e.fase).toBe("fin");
  });

  it("cargando vuelve a empezar", () => {
    const e = correr([cargar([act("a0")]), responde({ acierto: false }), { tipo: "cargando" }]);
    expect(e).toEqual(inicialSesion);
  });

  it("un fallo no es todoBien: la corrección espera al aprendiz", () => {
    const e = correr([cargar([act("a0"), act("a1")]), responde({ acierto: false })]);
    expect([e.fase, e.todoBien]).toEqual(["resultado", false]);
  });

  it("con varias evidencias, un solo fallo basta para reintentar y no ser todoBien", () => {
    const dos = (segunda: Partial<Evidencia>): AccionSesion => ({
      tipo: "resultado",
      evidencias: [ev(), ev({ item: "ja:kana:い", ...segunda })],
    });
    const mal = correr([cargar([act("a0"), act("a1")]), dos({ acierto: false })]);
    expect([mal.todoBien, mal.cola.map((a) => a.id)]).toEqual([false, ["a0", "a1", "a0~r"]]);
    const bien = correr([cargar([act("a0"), act("a1")]), dos({})]);
    expect([bien.todoBien, bien.cola.length]).toEqual([true, 2]);
  });

  it("seguir fuera de resultado y apagar dos veces lo mismo no hacen nada", () => {
    const e = correr([cargar([act("a0")])]);
    expect(sesionReducer(e, { tipo: "seguir" })).toBe(e);
    const sinVoz = sesionReducer(e, { tipo: "apagar", capacidad: "hablar" });
    expect(sesionReducer(sinVoz, { tipo: "apagar", capacidad: "hablar" })).toBe(sinVoz);
  });

  it("apagar en resultado no salta la actividad de ahora; salta la que sigue", () => {
    const trazo = (id: string) => act(id, { dinamica: "trazo", faceta: "escribir" });
    let e = correr([cargar([act("a0"), trazo("a1"), act("a2")]), responde({ acierto: false })]);
    e = sesionReducer(e, { tipo: "apagar", capacidad: "escribir" });
    expect([e.fase, e.idx, e.saltadas]).toEqual(["resultado", 0, []]);
    e = sesionReducer(e, { tipo: "seguir" });
    expect([e.cola[e.idx].id, e.saltadas]).toEqual(["a2", ["a1"]]);
  });

  it("apagar con el reintento ya en cola lo salta como saltado, no como fallado", () => {
    const trazo = (id: string) => act(id, { dinamica: "trazo", faceta: "escribir" });
    const cola = [trazo("a0"), act("a1"), act("a2"), act("a3"), act("a4")];
    let e = correr([cargar(cola), responde({ acierto: false })]);
    expect(e.cola.map((a) => a.id)).toEqual(["a0", "a1", "a2", "a3", "a0~r", "a4"]);
    e = correr([{ tipo: "seguir" }, { tipo: "apagar", capacidad: "escribir" }], e);
    for (let i = 0; i < 3; i++) e = correr([responde(), { tipo: "seguir" }], e);
    expect([e.cola[e.idx].id, e.saltadas, e.resumen]).toEqual(["a4", ["a0~r"], {}]);
  });

  it("fallo marca la fase y deja la cola", () => {
    const e = correr([cargar([act("a0")]), { tipo: "fallo" }]);
    expect([e.fase, e.cola.length]).toEqual(["fallo", 1]);
  });

  it("acertar con pistas no es por reforzar", () => {
    const e = correr([cargar([act("a0", { modo: "comprobar" })]), responde({ pistas: 2 })]);
    expect(e.resumen).toEqual({ "ja:kana:あ": { reconocer: "pista" } });
    expect(porReforzar(e)).toEqual([]);
  });

  it("[] solo vale al presentar: en práctica o prueba no avanza", () => {
    // Dos [] seguidos se comían la práctica que sigue al presentar (idx 0→2, sin evidencia ni saltada).
    for (const modo of ["practicar", "comprobar"] as const) {
      const e = correr([cargar([act("a0", { modo }), act("a1")])]);
      expect(sesionReducer(e, { tipo: "resultado", evidencias: [] }), modo).toBe(e);
    }
  });

  it("seguir limpia todoBien: la actividad nueva no hereda el acierto de la anterior", () => {
    let e = correr([cargar([act("a0"), act("a1")]), responde()]);
    expect(e.todoBien).toBe(true);
    e = sesionReducer(e, { tipo: "seguir" });
    expect([e.fase, e.todoBien]).toEqual(["actividad", false]);
  });

  it("no muta el estado ni las cargas: una sesión entera con todo congelado", () => {
    congelar(inicialSesion); // lo comparten `cargando` y `cargada`: si algo lo empuja, revienta
    const trazo = (id: string) => act(id, { dinamica: "trazo", faceta: "escribir" });
    const acciones: AccionSesion[] = [
      cargar([
        act("a0", { dinamica: "trazo", modo: "presentar", faceta: "escribir" }),
        trazo("a1"),
        act("a2"),
        act("a3", { modo: "comprobar" }),
        act("a4", { modo: "comprobar", faceta: "oir" }),
        act("a5"),
        act("a6", { modo: "comprobar" }),
      ]),
      { tipo: "resultado", evidencias: [] }, // a0 se presenta
      responde({ acierto: false }), // a1 falla y vuelve como a1~r
      { tipo: "apagar", capacidad: "escribir" }, // con la corrección en pantalla
      { tipo: "seguir" }, // a2
      responde(),
      { tipo: "seguir" }, // a3, de prueba
      { tipo: "resultado", evidencias: [ev({ acierto: false }), ev({ faceta: "oir", pistas: 1 })] },
      { tipo: "seguir" }, // a4, que pide escuchar
      { tipo: "apagar", capacidad: "escuchar" }, // salta a4 y a1~r (pide escribir)
      responde(), // a5
      responde({ acierto: false }), // segundo resultado de a5: se ignora
      { tipo: "seguir" }, // a6, de prueba: vuelve a tocar el resumen del mismo ítem
      responde({ faceta: "oir" }),
      { tipo: "seguir" },
    ];
    let e: EstadoSesion = inicialSesion;
    for (const a of acciones) e = congelar(sesionReducer(e, congelar(a)));
    // El recorrido hizo lo que se creía; si no, congelar no probaría nada.
    expect(e.fase).toBe("fin");
    expect(e.cola.map((a) => a.id)).toEqual(["a0", "a1", "a2", "a3", "a4", "a1~r", "a5", "a6"]);
    expect(e.saltadas).toEqual(["a4", "a1~r"]);
    expect(e.resumen).toEqual({ "ja:kana:あ": { reconocer: "mal", oir: "pista" } });
    expect(sesionReducer(e, { tipo: "fallo" }).fase).toBe("fallo");
    expect(sesionReducer(e, { tipo: "cargando" })).toEqual(inicialSesion);
  });

  it("saltar: la actividad que no se puede mostrar queda saltada, sin evidencia, y sigue la próxima", () => {
    const antes = congelar(correr([cargar([act("a0", { dinamica: "nueva" }), act("a1")])]));
    const e = sesionReducer(antes, congelar({ tipo: "saltar", id: "a0" }));
    expect([e.fase, e.idx, e.saltadas, e.resumen, e.cola.length]).toEqual(["actividad", 1, ["a0"], {}, 2]);
  });

  it("saltar es idempotente: el mismo id dos veces salta una sola actividad", () => {
    const una = correr([cargar([act("a0", { dinamica: "nueva" }), act("a1"), act("a2")]), { tipo: "saltar", id: "a0" }]);
    expect(sesionReducer(una, { tipo: "saltar", id: "a0" })).toBe(una);
  });

  it("saltar solo vale en actividad: ni en resultado ni al final", () => {
    const resultado = correr([cargar([act("a0"), act("a1")]), responde({ acierto: false })]);
    expect(sesionReducer(resultado, { tipo: "saltar", id: "a0" })).toBe(resultado);
    const fin = correr([cargar([act("a0", { dinamica: "nueva" })]), { tipo: "saltar", id: "a0" }]);
    expect([fin.fase, fin.saltadas]).toEqual(["fin", ["a0"]]);
    expect(sesionReducer(fin, { tipo: "saltar", id: "a0" })).toBe(fin);
  });

  it("si falla todo, termina y cada original vuelve una sola vez", () => {
    for (const n of [1, 2, 5, 8]) {
      let e = correr([cargar(Array.from({ length: n }, (_, i) => act(`a${i}`)))]);
      let pasos = 0;
      // Falla hasta los reintentos. El tope evita colgarse si la cola creciera sin fin.
      while (e.fase !== "fin" && pasos < 8 * n) {
        e = sesionReducer(e, e.fase === "actividad" ? responde({ acierto: false }) : { tipo: "seguir" });
        pasos++;
      }
      expect(e.fase, `n=${n}`).toBe("fin");
      expect(e.cola, `n=${n}`).toHaveLength(2 * n);
      expect(pasos, `n=${n}`).toBe(4 * n); // un resultado y un seguir por cada actividad de la cola
    }
  });
});

describe("quedoHecha", () => {
  const repaso = act("a0", { modo: "comprobar", repaso: true });
  const leccion = [
    act("a1", { dinamica: "par-minimo", modo: "presentar", faceta: "oir" }),
    act("a2", { dinamica: "par-minimo", faceta: "oir" }),
    act("a3", { dinamica: "sombra", faceta: "pronunciar" }),
  ];
  const seguir: AccionSesion = { tipo: "seguir" };
  const leida: AccionSesion = { tipo: "resultado", evidencias: [] };
  const nada: AccionSesion[] = [
    { tipo: "apagar", capacidad: "escuchar" },
    { tipo: "apagar", capacidad: "hablar" },
  ];
  const alFinal = (acciones: AccionSesion[]) => {
    const e = correr(acciones);
    return [e.fase, quedoHecha(e)];
  };

  it("leer la presentación y saltar lo demás no la deja hecha", () => {
    expect(alFinal([cargar(leccion), leida, ...nada])).toEqual(["fin", false]);
  });

  it("contestar solo los repasos tampoco: falta algo de la lección", () => {
    expect(alFinal([cargar([repaso, ...leccion]), responde(), seguir, leida, ...nada])).toEqual(["fin", false]);
  });

  it("una respuesta de la lección basta, aunque sea mala", () => {
    expect(alFinal([cargar(leccion), leida, responde({ acierto: false }), seguir, ...nada])).toEqual(["fin", true]);
  });

  it("si solo había repasos, basta con uno", () => {
    const oido = act("a1", { modo: "comprobar", repaso: true, faceta: "oir" });
    expect(alFinal([cargar([repaso, oido]), responde(), seguir, ...nada])).toEqual(["fin", true]);
    expect(alFinal([cargar([oido]), ...nada])).toEqual(["fin", false]);
  });
});

describe("necesita", () => {
  it("el trazo pide escribir salvo al presentar; oír pide escuchar", () => {
    expect(necesita(act("x", { dinamica: "trazo", faceta: "escribir" }))).toBe("escribir");
    expect(necesita(act("x", { dinamica: "trazo", modo: "presentar", faceta: "escribir" }))).toBeNull();
    expect(necesita(act("x", { faceta: "oir" }))).toBe("escuchar");
    expect(necesita(act("x"))).toBeNull();
    expect(necesita(act("x", { dinamica: "emparejar" }))).toBeNull();
  });

  it("par-minimo pide escuchar y sombra pide hablar", () => {
    expect(necesita(act("x", { dinamica: "par-minimo", faceta: "oir" }))).toBe("escuchar");
    expect(necesita(act("x", { dinamica: "par-minimo", faceta: "oir", modo: "presentar" }))).toBeNull();
    expect(necesita(act("x", { dinamica: "sombra", faceta: "pronunciar" }))).toBe("hablar");
  });
});

describe("etiquetaItem", () => {
  it("se queda con lo que va después del tipo", () => {
    expect(etiquetaItem("ja:kana:か")).toBe("か");
    expect(etiquetaItem("de:sustantivo:Frau")).toBe("Frau");
  });
});

describe("tantear: se pregunta antes de enseñar", () => {
  const tanteo = act("a0", { dinamica: "articulo", modo: "tantear", items: ["de:sustantivo:Tisch"], faceta: "genero" });
  const prueba = act("a1", { dinamica: "articulo", modo: "comprobar", items: ["de:sustantivo:Tisch"], faceta: "genero" });
  const de = (acierto: boolean): AccionSesion => ({
    tipo: "resultado",
    evidencias: [ev({ item: "de:sustantivo:Tisch", faceta: "genero", acierto })],
  });

  it("fallarlo no lo repite ni cuenta en el resumen", () => {
    const e = correr([cargar([tanteo, prueba]), de(false)]);
    expect(e.cola).toHaveLength(2);
    expect(e.resumen).toEqual({});
    expect(e.fase).toBe("resultado");
  });

  it("ni acertándolo sigue solo: hay algo que leer", () => {
    expect(sigueSolo(correr([cargar([tanteo, prueba]), de(true)]))).toBe(false);
    expect(sigueSolo(correr([cargar([prueba]), de(true)]))).toBe(true);
    expect(sigueSolo(correr([cargar([prueba]), de(false)]))).toBe(false);
  });

  it("con la prueba dice cuánto enseñó la lección", () => {
    const e = correr([cargar([tanteo, prueba]), de(false), { tipo: "seguir" }, de(true)]);
    expect(balanceTanteo(e)).toEqual({ antes: 0, despues: 1, total: 1 });
  });

  it("sin prueba no dice nada", () => {
    expect(balanceTanteo(correr([cargar([tanteo, prueba]), de(true)]))).toBeNull();
    expect(balanceTanteo(correr([cargar([prueba]), de(true)]))).toBeNull();
  });
});

describe("lo que cambia con las frases", () => {
  it("una frase completa se queda más rato que un kana", () => {
    expect(esperaDe(act("a0"))).toBe(AUTO_AVANCE_MS);
    expect(esperaDe(act("a0", { dinamica: "ordenar" }))).toBe(AUTO_AVANCE_FRASE_MS);
    expect(esperaDe(act("a0", { dinamica: "sombra" }))).toBe(AUTO_AVANCE_FRASE_MS);
  });

  it("armar una frase de oído necesita escuchar; desde el español, no", () => {
    expect(necesita(act("a0", { dinamica: "ordenar", faceta: "oir" }))).toBe("escuchar");
    expect(necesita(act("a0", { dinamica: "ordenar", faceta: "armar" }))).toBeNull();
  });

  it("el nombre de un ítem lo pone la sesión", () => {
    expect(etiquetaItem("de:patron:sein", { "de:patron:sein": "sein: ser y estar" })).toBe("sein: ser y estar");
    expect(etiquetaItem("de:sustantivo:Frau", {})).toBe("Frau");
  });
});
