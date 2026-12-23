import type { Evidencia, Faceta, WordScore } from "../../api/types";

/** El contenido que arma el backend para `sombra` (catalogo/generar.py). */
export interface ContenidoSombra {
  item: string;
  faceta: Faceta;
  palabra: string;
  audio: string;
  /** IPA, letra por letra como lo devuelve Azure. */
  fonema: string;
  como: string;
}

/** Solo cuenta el fonema objetivo; el promedio de la palabra no. */
export const UMBRAL_FONEMA = 60;

/** El puntaje del fonema objetivo, o null si Azure no lo devolvió. Repetido, gana el peor. */
export function puntajeFonema(words: WordScore[], fonema: string): number | null {
  const puntos = words.flatMap((w) => w.phonemes.filter((p) => p.phoneme === fonema).map((p) => p.accuracy_score));
  return puntos.length === 0 ? null : Math.min(...puntos);
}

/** null: no hay evidencia (se puede grabar otra vez), nunca un fallo. */
export function evaluarSombra(c: ContenidoSombra, words: WordScore[], ms: number): Evidencia | null {
  const puntos = puntajeFonema(words, c.fonema);
  if (puntos === null) return null;
  return {
    item: c.item,
    faceta: c.faceta,
    acierto: puntos >= UMBRAL_FONEMA,
    pistas: 0,
    ms,
    detalle: { palabra: c.palabra, fonema: c.fonema, puntos },
  };
}
