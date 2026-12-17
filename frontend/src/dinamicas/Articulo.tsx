/**
 * `articulo` (spec 2026-10-09 §3.3): el artículo en su frase. Una respuesta dice dos cosas, el género del
 * sustantivo y la regla del caso, y la corrección las separa. Al tantear se pregunta por un sustantivo que
 * todavía no se enseñó, y la respuesta es su presentación.
 */
import { useCallback, useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import type { Evidencia } from "../api/types";
import { ARTICULOS, evaluarArticulo, type ContenidoArticulo } from "../lib/dinamicas/articulo";
import { enElHueco } from "../lib/dinamicas/hueco";
import Opciones from "./Opciones";
import { Correccion, FraseHueco, Prosa } from "./piezas";
import type { PropsDinamica } from "./tipos";

export default function Articulo({ contenido: c, modo, capacidades, onResultado }: PropsDinamica<ContenidoArticulo>) {
  const { t } = useTranslation();
  const tanteo = modo === "tantear";
  const [hecho, setHecho] = useState<{ elegido: string; evidencias: Evidencia[] } | null>(null);
  const opciones = useMemo(() => c.opciones.map((a) => ({ id: a, texto: a, lang: "de" })), [c]);
  // Al tantear no hay frase, solo la palabra: ahí nada abre con mayúscula.
  const puesto = (a: string) => (tanteo ? a : enElHueco(c.antes, a));
  const correcto = puesto(c.correcta);
  const base = ARTICULOS.nominativo[c.genero];

  const elegir = useCallback(
    (elegido: string, ms: number) => {
      const evidencias = evaluarArticulo(c, elegido, ms);
      setHecho({ elegido, evidencias });
      capacidades.reproducir({ src: null, texto: `${c.antes}${correcto}${c.despues}`, idioma: "de" });
      onResultado(evidencias);
    },
    [c, capacidades, correcto, onResultado],
  );

  const corregir = hecho !== null && !tanteo && hecho.elegido !== c.correcta ? hecho.evidencias : [];
  const falloElGenero = corregir.some((e) => e.faceta === "genero" && !e.acierto);
  return (
    <div className="k-frase">
      <FraseHueco
        antes={c.antes}
        despues={c.despues}
        // Al tantear no se tacha lo que se adivinó: no era un error, todavía no se había enseñado.
        puesto={hecho === null ? null : tanteo ? correcto : puesto(hecho.elegido)}
        correcto={correcto}
        es={c.es}
        genero={base}
      />
      <p className="k-cap k-cap--center">{t(tanteo ? "dinamica.articulo.adivina" : "dinamica.articulo.falta")}</p>
      <Opciones opciones={opciones} correcta={c.correcta} onElegir={elegir} tanteo={tanteo} enTres />
      <Correccion>
        {corregir.length > 0 && (
          <div className="k-note" data-state="fix">
            {corregir.map((e) => (
              <p key={e.item} className="k-note__body">
                <span aria-hidden="true">{e.acierto ? "✓" : "✗"}</span>{" "}
                {e.faceta === "genero" ? (
                  <Trans
                    i18nKey={`dinamica.articulo.genero.${c.genero}`}
                    values={{ palabra: c.palabra, base: `${base} ${c.palabra}` }}
                    components={{ 1: <em lang="de" />, 3: <em lang="de" /> }}
                  />
                ) : (
                  <Trans
                    i18nKey={`dinamica.articulo.caso.${c.caso}`}
                    values={{ rige: c.rige, frase: `${c.correcta} ${c.palabra}` }}
                    components={{ 1: <em lang="de" />, 3: <em lang="de" /> }}
                  />
                )}
              </p>
            ))}
            {falloElGenero && c.nota && (
              <p className="k-note__body">
                <Prosa texto={c.nota} />
              </p>
            )}
          </div>
        )}
        {hecho !== null && tanteo && c.nota && (
          <p className="k-note">
            <Prosa texto={c.nota} />
          </p>
        )}
      </Correccion>
    </div>
  );
}
