/**
 * Las opciones de una pregunta: chips que, ya respondidos, se tiñen. Las comparten `eleccion`, `articulo` y
 * `hueco`. Aquí vive lo que no puede faltar en ninguna: una sola respuesta por actividad, la espera de la
 * entrada y las teclas de número.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { aceptaRespuesta, type Tono } from "../lib/dinamicas/eleccion";

export interface Opcion {
  id: string;
  texto: string;
  lang: string | null;
}

interface Props {
  opciones: Opcion[];
  correcta: string;
  /** Una vez por actividad: la opción y lo que tardó. */
  onElegir: (id: string, ms: number) => void;
  /** Al tantear, la equivocada no se marca como error: todavía no se había enseñado. */
  tanteo?: boolean;
  /** En tres columnas: los artículos, cada uno siempre en su sitio. */
  enTres?: boolean;
}

const claseDe = (lang: string | null) =>
  lang === "ja" ? "k-chip k-chip--glifo" : lang ? "k-chip k-chip--palabra" : "k-chip";

export default function Opciones({ opciones, correcta, onElegir, tanteo = false, enTres = false }: Props) {
  const { t } = useTranslation();
  const [elegida, setElegida] = useState<string | null>(null);
  const inicio = useRef(performance.now());
  const respondida = useRef(false);

  const elegir = useCallback(
    (id: string) => {
      // Una vez por actividad. El ref y no `elegida`: dos toques seguidos llegan
      // antes de que React repinte, y el estado todavía diría «sin responder».
      // Y no recién montada: el toque (o la tecla) sería el segundo de los de la anterior.
      if (respondida.current || !aceptaRespuesta(inicio.current, performance.now())) return;
      respondida.current = true;
      setElegida(id);
      onElegir(id, Math.round(performance.now() - inicio.current));
    },
    [onElegir],
  );

  // En escritorio, los números eligen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Ctrl/Alt/Cmd + número es del navegador (cambiar de pestaña), y una tecla
      // sostenida desde la pregunta anterior no puede contestar la que viene.
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= opciones.length) elegir(opciones[n - 1].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [opciones, elegir]);

  const tonoDe = (id: string): Tono | undefined => {
    if (elegida === null) return undefined;
    if (id === correcta) return "good";
    return id === elegida && !tanteo ? "bad" : undefined;
  };

  return (
    <div className={`k-wrap ${enTres ? "k-wrap--tres" : "k-wrap--centro"}`}>
      {opciones.map((o) => {
        const tono = tonoDe(o.id);
        return (
          <button
            key={o.id}
            type="button"
            className={claseDe(o.lang)}
            data-tone={tono}
            // «Esta» es la buena: tinta sólida (como la opción buena del quiz). El tono
            // solo no basta: punto de color + glifo + palabra, nunca solo color.
            data-selected={tono === "good" ? "true" : undefined}
            disabled={elegida !== null && tono === undefined}
            onClick={() => elegir(o.id)}
          >
            {tono && <span className="k-chip__dot" aria-hidden="true" />}
            <span lang={o.lang ?? undefined}>{o.texto}</span>
            {tono && (
              <>
                <span className="k-chip__mark" aria-hidden="true">
                  {tono === "good" ? "✓" : "✗"}
                </span>
                <span className="k-sr">
                  {" "}
                  {t(tono === "good" ? "dinamica.eleccion.correcta" : "dinamica.eleccion.tuRespuesta")}
                </span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
