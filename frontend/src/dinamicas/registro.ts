import type { ComponentType } from "react";
import Articulo from "./Articulo";
import Eleccion from "./Eleccion";
import Emparejar from "./Emparejar";
import Hueco from "./Hueco";
import Ordenar from "./Ordenar";
import ParMinimo from "./ParMinimo";
import Regla from "./Regla";
import Sombra from "./Sombra";
import Trazo from "./Trazo";
import type { PropsDinamica } from "./tipos";

/** Nombre de la dinámica (el mismo del backend) → componente. Cada dinámica trae
 *  su propio tipo de contenido; el reproductor las trata igual. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const DINAMICAS: Record<string, ComponentType<PropsDinamica<any>>> = {
  eleccion: Eleccion,
  trazo: Trazo,
  emparejar: Emparejar,
  articulo: Articulo,
  regla: Regla,
  hueco: Hueco,
  ordenar: Ordenar,
  "par-minimo": ParMinimo,
  sombra: Sombra,
};
