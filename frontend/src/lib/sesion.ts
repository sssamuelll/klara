import type { ActividadOut, Evidencia, Faceta } from "../api/types";

/**
 * El reproductor de lecciones como máquina de estados pura (spec 2026-10-09
 * §5.4). La ruta (routes/Sesion.tsx) pone los efectos: pedir la sesión, abrir y
 * cerrar la corrida, mandar las evidencias y el avance automático. Aquí solo
 * hay transiciones, para poder probarlas sin DOM.
 */
export type Capacidad = "escuchar" | "hablar" | "escribir";
export type Fase = "cargando" | "fallo" | "vacia" | "actividad" | "resultado" | "fin";
export type Marca = "bien" | "pista" | "mal";

export interface EstadoSesion {
  fase: Fase;
  cola: ActividadOut[];
  idx: number;
  apagadas: Capacidad[];
  saltadas: string[];
  /** Ids originales que ya volvieron una vez: no vuelven dos. */
  reintentadas: string[];
  /** Acertó todo y sin pistas: la sesión sigue sola. */
  todoBien: boolean;
  /** Acertó todo, aunque fuera con pistas: no hay nada que corregir. */
  acertoTodo: boolean;
  /** Every answer ended up right, even with too many hints to count as a hit: nothing to correct either. */
  solved: boolean;
  /** Lo que pasó en las pruebas, por ítem y faceta; se queda con lo peor. */
  resumen: Record<string, Partial<Record<Faceta, Marca>>>;
  /** Lo que se adivinó antes de enseñarse, por ítem: con la prueba, dice cuánto enseñó la lección. */
  tanteo: Record<string, boolean>;
}

export type AccionSesion =
  | { tipo: "cargando" }
  | { tipo: "cargada"; actividades: ActividadOut[] }
  | { tipo: "fallo" }
  | { tipo: "resultado"; evidencias: Evidencia[] }
  | { tipo: "seguir" }
  | { tipo: "apagar"; capacidad: Capacidad }
  /** Una dinámica que este frontend no conoce (uno viejo en caché con un catálogo nuevo): se salta. */
  | { tipo: "saltar"; id: string };

/** Si acertó todo, el reproductor sigue solo después de esto. */
export const AUTO_AVANCE_MS = 700;
/** Lo mismo cuando la respuesta completa una frase: leerla entera y empezar a oírla toma más que un kana. */
export const AUTO_AVANCE_FRASE_MS = 1600;
// Y `sombra`: el puntaje del sonido hay que alcanzar a leerlo.
const CON_FRASE = new Set(["articulo", "hueco", "ordenar", "sombra"]);

export const esperaDe = (a: ActividadOut) => (CON_FRASE.has(a.dinamica) ? AUTO_AVANCE_FRASE_MS : AUTO_AVANCE_MS);
/**
 * Lo que una actividad recién entrada no responde a toques ni teclas. Un doble toque (o un doble Enter)
 * son dos eventos aparte: React ya repintó entre uno y otro, y el segundo cae sobre lo que la actividad
 * nueva puso bajo el dedo («Ahora tú →» de una presentación, las opciones de una elección).
 */
export const ENTRADA_MIN_MS = 350;
/** Una actividad de práctica fallada vuelve una vez, después de estas otras. */
export const REINTENTO_TRAS = 3;

export const inicialSesion: EstadoSesion = {
  fase: "cargando",
  cola: [],
  idx: 0,
  apagadas: [],
  saltadas: [],
  reintentadas: [],
  todoBien: false,
  acertoTodo: false,
  solved: false,
  resumen: {},
  tanteo: {},
};

/** La capacidad sin la que una actividad no se puede hacer. */
export function necesita(a: ActividadOut): Capacidad | null {
  switch (a.dinamica) {
    case "trazo":
      return a.modo === "presentar" ? null : "escribir";
    case "eleccion":
    case "ordenar":
      return a.faceta === "oir" ? "escuchar" : null;
    case "par-minimo":
      // La presentación también se lee: sin ella, `sombra` probaría un sonido que nadie explicó.
      return a.modo === "presentar" ? null : "escuchar";
    case "sombra":
      return "hablar";
    default:
      return null;
  }
}

const GRAVEDAD: Record<Marca, number> = { bien: 0, pista: 1, mal: 2 };

function marcaDe(e: Evidencia): Marca {
  if (!e.acierto) return "mal";
  return e.pistas > 0 ? "pista" : "bien";
}

/**
 * Avanza a `desde` y salta lo que pide una capacidad apagada. Limpia `todoBien`,
 * `acertoTodo` y `solved`, que eran de la actividad que se deja.
 */
function avanzar(e: EstadoSesion, desde: number): EstadoSesion {
  let i = desde;
  const saltadas = [...e.saltadas];
  while (i < e.cola.length) {
    const c = necesita(e.cola[i]);
    if (c === null || !e.apagadas.includes(c)) break;
    saltadas.push(e.cola[i].id);
    i++;
  }
  const limpio = { todoBien: false, acertoTodo: false, solved: false };
  return { ...e, ...limpio, idx: i, saltadas, fase: i >= e.cola.length ? "fin" : "actividad" };
}

export function sesionReducer(e: EstadoSesion, a: AccionSesion): EstadoSesion {
  switch (a.tipo) {
    case "cargando":
      return inicialSesion;
    case "cargada":
      return a.actividades.length === 0
        ? { ...inicialSesion, fase: "vacia" }
        : avanzar({ ...inicialSesion, cola: a.actividades }, 0);
    case "fallo":
      return { ...e, fase: "fallo" };
    case "resultado": {
      if (e.fase !== "actividad") return e;
      const act = e.cola[e.idx];
      // `[]` es el «listo, sigue» de presentar (spec §3.1); en práctica o prueba no cuenta.
      if (a.evidencias.length === 0) return act.modo === "presentar" ? avanzar(e, e.idx + 1) : e;
      const original = act.id.replace(/~r$/, "");
      let { cola, reintentadas, resumen, tanteo } = e;
      if (act.modo === "practicar" && a.evidencias.some((ev) => !ev.acierto) && !reintentadas.includes(original)) {
        const en = Math.min(e.idx + 1 + REINTENTO_TRAS, cola.length);
        cola = [...cola.slice(0, en), { ...act, id: `${original}~r` }, ...cola.slice(en)];
        reintentadas = [...reintentadas, original];
      }
      if (act.modo === "comprobar") {
        resumen = { ...resumen };
        for (const ev of a.evidencias) {
          const previa = resumen[ev.item]?.[ev.faceta];
          const nueva = marcaDe(ev);
          const queda = previa !== undefined && GRAVEDAD[previa] > GRAVEDAD[nueva] ? previa : nueva;
          resumen[ev.item] = { ...resumen[ev.item], [ev.faceta]: queda };
        }
      }
      if (act.modo === "tantear") {
        tanteo = { ...tanteo, ...Object.fromEntries(a.evidencias.map((ev) => [ev.item, ev.acierto])) };
      }
      return {
        ...e,
        cola,
        reintentadas,
        resumen,
        tanteo,
        todoBien: a.evidencias.every((ev) => ev.acierto && ev.pistas === 0),
        acertoTodo: a.evidencias.every((ev) => ev.acierto),
        solved: a.evidencias.every((ev) => ev.acierto || ev.detalle?.solved === true),
        fase: "resultado",
      };
    }
    case "seguir":
      return e.fase === "resultado" ? avanzar(e, e.idx + 1) : e;
    case "apagar": {
      if (e.apagadas.includes(a.capacidad)) return e;
      const s = { ...e, apagadas: [...e.apagadas, a.capacidad] };
      return s.fase === "actividad" ? avanzar(s, s.idx) : s;
    }
    case "saltar":
      // Por id: un segundo «Seguir» de la misma actividad no salta también la siguiente.
      if (e.fase !== "actividad" || e.cola[e.idx].id !== a.id) return e;
      return avanzar({ ...e, saltadas: [...e.saltadas, a.id] }, e.idx + 1);
  }
}

/** Acertó todo y sigue solo. Tras un tanteo no: lo que importa es leer lo que viene con la respuesta. */
export function sigueSolo(e: EstadoSesion): boolean {
  return e.fase === "resultado" && e.todoBien && e.cola[e.idx].modo !== "tantear";
}

/**
 * Si al llegar al final la sesión cuenta como hecha, con la misma regla con la que el servidor cierra la
 * corrida: contestó algo de la lección o, si solo traía repasos, alguno.
 */
export function quedoHecha(e: EstadoSesion): boolean {
  const contestadas = e.cola.filter((a) => a.modo !== "presentar" && !e.saltadas.includes(a.id));
  const soloRepasos = e.cola.every((a) => a.repaso);
  return contestadas.some((a) => soloRepasos || !a.repaso);
}

/** Cuántos acertó adivinando y cuántos de esos mismos en la prueba; null si no hubo las dos cosas. */
export function balanceTanteo(e: EstadoSesion): { antes: number; despues: number; total: number } | null {
  const probados = Object.keys(e.tanteo).filter((item) => e.resumen[item]?.genero !== undefined);
  if (probados.length === 0) return null;
  return {
    antes: probados.filter((item) => e.tanteo[item]).length,
    despues: probados.filter((item) => e.resumen[item]?.genero !== "mal").length,
    total: probados.length,
  };
}

/** Los ítems con alguna faceta fallada en la prueba. */
export function porReforzar(e: EstadoSesion): string[] {
  return Object.entries(e.resumen)
    .filter(([, facetas]) => Object.values(facetas).includes("mal"))
    .map(([item]) => item);
}

/** Cómo se nombra un ítem: como diga la sesión y, si no dice nada, el final de su clave (`ja:kana:か` → `か`). */
export function etiquetaItem(item: string, etiquetas: Record<string, string> = {}): string {
  return etiquetas[item] ?? item.split(":").slice(2).join(":");
}
