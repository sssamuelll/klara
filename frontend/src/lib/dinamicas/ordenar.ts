import type { Evidencia, Faceta } from "../../api/types";

/** El contenido que arma el backend para `ordenar` (catalogo/generar.py). */
export interface ContenidoOrdenar {
  item: string;
  faceta: Faceta;
  /** La frase entera, con su puntuación: lo que suena y lo que se enseña al corregir. */
  de: string;
  es: string;
  /** Todas las fichas, barajadas; alguna puede sobrar. */
  banco: string[];
  ordenes: string[][];
  nota: string | null;
}

export interface EstadoOrden {
  /** Posiciones del banco, en el orden en que se pusieron: la misma palabra puede estar en dos fichas. */
  puestas: number[];
  pistas: number;
}

/** Con más pistas que estas, la frase la armó la app. */
export const PISTAS_MAX = 2;

export const inicialOrden: EstadoOrden = { puestas: [], pistas: 0 };

export const palabras = (c: ContenidoOrdenar, e: EstadoOrden) => e.puestas.map((i) => c.banco[i]);

export function poner(e: EstadoOrden, i: number): EstadoOrden {
  return e.puestas.includes(i) ? e : { ...e, puestas: [...e.puestas, i] };
}

export function quitar(e: EstadoOrden, i: number): EstadoOrden {
  return { ...e, puestas: e.puestas.filter((x) => x !== i) };
}

export const completa = (c: ContenidoOrdenar, e: EstadoOrden) => e.puestas.length >= c.ordenes[0].length;

const igual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Cuántas palabras del principio van igual que en ese orden. */
function prefijo(puestas: string[], orden: string[]): number {
  const n = puestas.findIndex((p, i) => i >= orden.length || !igual(p, orden[i]));
  return n === -1 ? puestas.length : n;
}

export function estaBien(c: ContenidoOrdenar, e: EstadoOrden): boolean {
  const p = palabras(c, e);
  return c.ordenes.some((o) => o.length === p.length && prefijo(p, o) === o.length);
}

/** La frase que se enseña y suena al responder: la modelo o, si se armó otro orden que también vale, ese. */
export function resuelta(c: ContenidoOrdenar, e: EstadoOrden): string {
  const p = palabras(c, e);
  if (!estaBien(c, e) || prefijo(p, c.ordenes[0]) === p.length) return c.de;
  const texto = p.join(" ");
  return texto[0].toUpperCase() + texto.slice(1) + (/[.?!]$/.exec(c.de)?.[0] ?? "");
}

/** Deja el principio que va bien, en el orden que más se le parezca, y pone la ficha que sigue. */
export function pista(c: ContenidoOrdenar, e: EstadoOrden): EstadoOrden {
  if (estaBien(c, e)) return e;
  const p = palabras(c, e);
  const orden = c.ordenes.reduce((mejor, o) => (prefijo(p, o) > prefijo(p, mejor) ? o : mejor));
  const buenas = e.puestas.slice(0, prefijo(p, orden));
  const sigue = c.banco.findIndex((b, i) => !buenas.includes(i) && buenas.length < orden.length && igual(b, orden[buenas.length]));
  return { puestas: sigue === -1 ? buenas : [...buenas, sigue], pistas: e.pistas + 1 };
}

export function evaluarOrden(c: ContenidoOrdenar, e: EstadoOrden, ms: number): Evidencia {
  const solved = estaBien(c, e);
  return {
    item: c.item,
    faceta: c.faceta,
    acierto: solved && e.pistas <= PISTAS_MAX,
    pistas: e.pistas,
    ms,
    detalle: { armada: palabras(c, e).join(" "), solved },
  };
}
