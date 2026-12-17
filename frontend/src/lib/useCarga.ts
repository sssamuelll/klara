import { useEffect, useState } from "react";

/**
 * Un pedido al servidor para una pantalla: `datos` es null mientras llega o si falló (`fallo`), y
 * `reintentar` lo pide otra vez. Con `deps` distintas (otro idioma en la ruta) empieza de cero.
 */
export function useCarga<T>(pedir: () => Promise<T>, deps: unknown[]) {
  const [datos, setDatos] = useState<T | null>(null);
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let cancelado = false;
    setDatos(null);
    setFallo(false);
    pedir().then(
      (d) => {
        if (!cancelado) setDatos(d);
      },
      () => {
        if (!cancelado) setFallo(true);
      },
    );
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `pedir` se vuelve a crear en cada render; mandan `deps`.
  }, [...deps, intento]);

  return { datos, fallo, reintentar: () => setIntento((n) => n + 1) };
}
