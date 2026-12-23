import type { Evidencia, Faceta } from "../../api/types";

/** El contenido que arma el backend para `par-minimo` (catalogo/generar.py): al presentar… */
export interface ContenidoPresentarPar {
  item: string;
  titulo: string;
  explica: string;
  lados: { fonema: string; como: string; palabra: string; audio: string }[];
}

/** …y al practicar o comprobar. El orden de `par` es el del catálogo: cada sonido en su sitio. */
export interface ContenidoPar {
  item: string;
  faceta: Faceta;
  par: { palabra: string; fonema: string; audio: string }[];
  correcta: 0 | 1;
}

export function evaluarPar(c: ContenidoPar, elegida: 0 | 1, pistas: number, ms: number): Evidencia {
  return {
    item: c.item,
    faceta: c.faceta,
    acierto: elegida === c.correcta,
    pistas,
    ms,
    detalle: { sono: c.par[c.correcta].palabra, elegida: c.par[elegida].palabra },
  };
}
