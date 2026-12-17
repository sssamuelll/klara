/**
 * `eleccion` (spec 2026-10-09 §3.2): ves un kana y eliges su sonido, oyes un sonido y eliges el kana, o lees
 * una palabra y eliges lo que significa. La pregunta va en `.k-glifo` o detrás de un `.k-rbtn`.
 */
import { useCallback, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { evaluarEleccion, textoCorrecto, type ContenidoEleccion } from "../lib/dinamicas/eleccion";
import Opciones from "./Opciones";
import { IcOir } from "./piezas";
import type { PropsDinamica } from "./tipos";

export default function Eleccion({ contenido, capacidades, onResultado }: PropsDinamica<ContenidoEleccion>) {
  const { t } = useTranslation();
  const { pregunta } = contenido;
  // Un carácter suelto se pregunta por su sonido; una palabra, por su significado.
  const esPalabra = pregunta.texto !== null && pregunta.lang !== "ja";

  const oir = useCallback(() => {
    if (!pregunta.audio || !capacidades.puede("escuchar")) return;
    capacidades.reproducir({ src: pregunta.audio, texto: textoCorrecto(contenido), idioma: pregunta.lang ?? "ja" });
  }, [capacidades, contenido, pregunta]);

  // La pregunta de oír suena sola al aparecer, una vez.
  useEffect(() => {
    oir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const opciones = useMemo(
    () => contenido.opciones.map((o) => ({ id: o.item, texto: o.texto, lang: o.lang })),
    [contenido],
  );

  const elegir = useCallback(
    (item: string, ms: number) => {
      // Sola, sin su artículo: decirlo aquí regalaría la pregunta del género.
      if (esPalabra) capacidades.reproducir({ src: null, texto: pregunta.texto!, idioma: pregunta.lang! });
      onResultado([evaluarEleccion(contenido, item, ms)]);
    },
    [capacidades, contenido, esPalabra, onResultado, pregunta],
  );

  return (
    <>
      {pregunta.texto !== null ? (
        <p className={esPalabra ? "k-glifo k-glifo--palabra" : "k-glifo"} lang={pregunta.lang ?? undefined}>
          {pregunta.texto}
        </p>
      ) : (
        <button
          type="button"
          className="k-rbtn k-rbtn--lg k-rbtn--ink"
          onClick={oir}
          disabled={!capacidades.puede("escuchar")}
          aria-label={t("dinamica.oirOtraVez")}
        >
          <IcOir />
        </button>
      )}
      <p className="k-cap k-cap--center">
        {t(
          pregunta.texto === null
            ? "dinamica.eleccion.cualOyes"
            : esPalabra
              ? "dinamica.eleccion.queSignifica"
              : "dinamica.eleccion.comoSuena",
        )}
      </p>
      <Opciones opciones={opciones} correcta={contenido.correcta} onElegir={elegir} />
    </>
  );
}
