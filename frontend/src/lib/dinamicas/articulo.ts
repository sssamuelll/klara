import type { Evidencia, Faceta } from "../../api/types";

export type Genero = "m" | "f" | "n";
export type CasoGramatical = "nominativo" | "acusativo" | "dativo";

/** Los artículos definidos en singular (spec 2026-10-09 §3.3). */
export const ARTICULOS: Record<CasoGramatical, Record<Genero, string>> = {
  nominativo: { m: "der", f: "die", n: "das" },
  acusativo: { m: "den", f: "die", n: "das" },
  dativo: { m: "dem", f: "der", n: "dem" },
};
const GENEROS: Genero[] = ["m", "f", "n"];

/** El contenido que arma el backend para `articulo` (catalogo/generar.py). */
export interface ContenidoArticulo {
  /** El sustantivo de la frase, aunque la actividad pregunte por un caso. */
  item: string;
  faceta: Faceta;
  palabra: string;
  significado: string;
  genero: Genero;
  caso: CasoGramatical;
  /** Los casos en juego: de ellos salen las opciones y las lecturas de un error. */
  casos: CasoGramatical[];
  /** La palabra que pide el caso; null en nominativo. */
  rige: string | null;
  antes: string;
  despues: string;
  es: string;
  opciones: string[];
  correcta: string;
  nota: string | null;
}

/** true o false si todas las lecturas coinciden en eso; null si no se puede saber. */
function coinciden<T>(lecturas: T[], correcto: T): boolean | null {
  if (lecturas.every((x) => x === correcto)) return true;
  return lecturas.includes(correcto) ? null : false;
}

/**
 * El género y el caso por separado (spec §3.3): un artículo equivocado puede ser el bueno en otro caso, o
 * el de otro género en el mismo. Cada dimensión se registra solo si todas las lecturas de lo que elegiste
 * coinciden en ella. Una respuesta mala deja siempre algún fallo: si ninguna lectura lo da, falla la regla
 * que se aplicó donde no iba, o lo que la actividad preguntaba.
 */
export function evaluarArticulo(c: ContenidoArticulo, elegido: string, ms: number): Evidencia[] {
  const detalle = { elegido, correcto: c.correcta, caso: c.caso };
  const genero = (acierto: boolean): Evidencia => ({ item: c.item, faceta: "genero", acierto, pistas: 0, ms, detalle });
  const regla = (acierto: boolean, caso: CasoGramatical = c.caso): Evidencia => ({
    item: `de:caso:${caso}`,
    faceta: "aplicar",
    acierto,
    pistas: 0,
    ms,
    detalle,
  });
  const hayRegla = c.caso !== "nominativo";
  if (elegido === c.correcta) return hayRegla ? [genero(true), regla(true)] : [genero(true)];

  const lecturas = c.casos.flatMap((caso) =>
    GENEROS.filter((g) => ARTICULOS[caso][g] === elegido).map((g) => ({ genero: g, caso })),
  );
  const out: Evidencia[] = [];
  const g = coinciden(lecturas.map((l) => l.genero), c.genero);
  if (g !== null) out.push(genero(g));
  const k = coinciden(lecturas.map((l) => l.caso), c.caso);
  if (hayRegla && k !== null) out.push(regla(k));
  if (out.some((e) => !e.acierto)) return out;

  const casos = [...new Set(lecturas.map((l) => l.caso))];
  if (!hayRegla && casos.length === 1 && casos[0] !== "nominativo") out.push(regla(false, casos[0]));
  else out.push(c.faceta === "aplicar" ? regla(false) : genero(false));
  return out;
}
