import type { Evidencia, Faceta } from "../../api/types";

/** El contenido que arma el backend para `hueco` (catalogo/generar.py). */
export interface ContenidoHueco {
  item: string;
  faceta: Faceta;
  antes: string;
  despues: string;
  es: string;
  opciones: string[];
  correcta: string;
  porque: string | null;
}

export const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Lo que va en el hueco, con mayúscula si abre la frase. */
export const enElHueco = (antes: string, palabra: string) => (antes.trim() === "" ? mayuscula(palabra) : palabra);

export function evaluarHueco(c: ContenidoHueco, elegida: string, ms: number): Evidencia {
  return {
    item: c.item,
    faceta: c.faceta,
    acierto: elegida === c.correcta,
    pistas: 0,
    ms,
    // La frase va en el detalle: el ítem es la regla entera, y sin ella no se sabría qué falló.
    detalle: { elegida, correcta: c.correcta, frase: `${c.antes}___${c.despues}` },
  };
}
