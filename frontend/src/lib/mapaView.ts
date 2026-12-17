import type { Faceta, ItemSabido, LeccionEnMapa, MapaDetalle } from "../api/types";
import type { TKey } from "../i18n/keys";

/** Lo que pinta una fila de lección del mapa (spec 2026-10-09 §5.3). `ruta` null: no abre nada. */
export interface FilaLeccion {
  /** El `data-state` de `.k-row`. */
  estado: "mastered" | "now" | "pending" | "locked";
  /** `hecha` va con ✓, `hoy` con «Hoy»; sin meta, un guion. */
  meta: "hecha" | "hoy" | null;
  ruta: string | null;
}

export function filaDeLeccion(l: LeccionEnMapa, idioma: string): FilaLeccion {
  switch (l.estado) {
    case "hecha":
      return { estado: "mastered", meta: "hecha", ruta: `/leccion/${l.id}` };
    case "actual":
      return { estado: "now", meta: "hoy", ruta: `/sesion/${idioma}` };
    case "siguiente":
      return { estado: "pending", meta: null, ruta: null };
    case "bloqueada":
      return { estado: "locked", meta: null, ruta: null };
  }
}

/** La unidad de la lección actual: la única cuyo «Lo que sabes» se abre. Con el mapa terminado, ninguna. */
export function unidadAbierta(m: Pick<MapaDetalle, "unidades">): string | null {
  return m.unidades.find((u) => u.lecciones.some((l) => l.estado === "actual"))?.id ?? null;
}

export interface Hito {
  rotulo: string;
  /** Porcentaje del ancho de la escala. */
  left: number;
  pasado: boolean;
}

/** El punto del «estás aquí» (`x`, en %) y los hitos de la escala, repartidos parejo de 0 a 100. */
export function escalaDe(m: Pick<MapaDetalle, "escala" | "posicion">): { x: number; hitos: Hito[] } {
  const paso = Math.max(1, m.escala.length - 1);
  return {
    x: Math.round(m.posicion * 1000) / 10,
    hitos: m.escala.map((rotulo, i) => ({
      rotulo,
      left: Math.round((i / paso) * 1000) / 10,
      // La posición llega redondeada a tres decimales: se compara a ese redondeo, o el hito exacto (1/3) no contaría.
      pasado: Math.round((i / paso) * 1000) <= Math.round(m.posicion * 1000),
    })),
  };
}

const ARTICULO = { m: "der", f: "die", n: "das" } as const;

/** «der Tisch» → el artículo aparte (va en el color de su género) y la palabra. Lo que no es un sustantivo va entero. */
export function partirEtiqueta(it: ItemSabido): { art: "der" | "die" | "das" | null; resto: string } {
  const art = it.genero ? ARTICULO[it.genero] : null;
  return art && it.etiqueta.startsWith(`${art} `)
    ? { art, resto: it.etiqueta.slice(art.length + 1) }
    : { art: null, resto: it.etiqueta };
}

export type TipoItem = "kana" | "sustantivo" | "frase" | "regla";

/** `de:patron:endungen` → «regla»: los casos y los patrones se enseñan igual y se aprenden con la misma faceta. */
export function tipoDe(item: string): TipoItem | null {
  const tipo = item.split(":")[1];
  switch (tipo) {
    case "kana":
    case "sustantivo":
    case "frase":
      return tipo;
    case "caso":
    case "patron":
      return "regla";
    default:
      return null;
  }
}

/** Qué rayita es cuál: un tipo por línea, en el orden en que aparece, con las facetas que tiene. */
export function leyenda(sabes: ItemSabido[]): { tipo: TipoItem; facetas: Faceta[] }[] {
  const vistos = new Set<TipoItem>();
  const fuera: { tipo: TipoItem; facetas: Faceta[] }[] = [];
  for (const it of sabes) {
    const tipo = tipoDe(it.item);
    if (tipo === null || vistos.has(tipo)) continue;
    vistos.add(tipo);
    fuera.push({ tipo, facetas: it.facetas.map((f) => f.faceta) });
  }
  return fuera;
}

/** Una casilla de la tabla: `hueco` (no hay kana ahí), `nuevo` (ninguna faceta vista) o `visto`. */
export function celda(
  clave: string | null,
  porItem: Map<string, ItemSabido>,
): { estado: "hueco" | "nuevo" | "visto"; item: ItemSabido | null } {
  const item = clave === null ? undefined : porItem.get(clave);
  if (!item) return { estado: "hueco", item: null };
  return { estado: item.facetas.every((f) => f.nivel === 0) ? "nuevo" : "visto", item };
}

export function columnas(filas: (string | null)[][]): number {
  return Math.max(1, ...filas.map((f) => f.length));
}

/** El nombre de cada nivel de una rayita, para el lector de pantalla. */
export const NIVEL: readonly [TKey, TKey, TKey] = ["mapa.nivel.sinVer", "mapa.nivel.aprendiendo", "mapa.nivel.sabida"];
