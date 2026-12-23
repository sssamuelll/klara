/**
 * `par-minimo` (spec 2026-10-09 §3.3): dos palabras que solo cambian en un sonido. Al presentar se oyen y se
 * explica cómo se articula cada lado; al preguntar suena una y se toca cuál fue.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { evaluarPar, type ContenidoPar, type ContenidoPresentarPar } from "../lib/dinamicas/parMinimo";
import Opciones from "./Opciones";
import { Correccion, IcOir, Prosa } from "./piezas";
import type { Capacidades, PropsDinamica } from "./tipos";

export default function ParMinimo(props: PropsDinamica<ContenidoPar | ContenidoPresentarPar>) {
  const { contenido, modo } = props;
  return modo === "presentar" ? (
    <Presentacion c={contenido as ContenidoPresentarPar} capacidades={props.capacidades} />
  ) : (
    <Pregunta {...props} contenido={contenido as ContenidoPar} />
  );
}

/** Nada suena solo: cada lado tiene su botón. */
function Presentacion({ c, capacidades }: { c: ContenidoPresentarPar; capacidades: Capacidades }) {
  const { t } = useTranslation();
  return (
    <div className="k-frase">
      <h2 className="k-regla__titulo" lang="en">
        {c.titulo}
      </h2>
      <p className="k-regla__explica">
        <Prosa texto={c.explica} lang="en" />
      </p>
      {/* `list-style: none` le quita a Safari la semántica de lista. */}
      <ul className="k-regla__ejemplos" role="list">
        {c.lados.map((l) => (
          <li key={l.palabra} className="k-regla__ejemplo">
            <button
              type="button"
              className="k-rbtn k-rbtn--sm"
              disabled={!capacidades.puede("escuchar")}
              onClick={() => capacidades.reproducir({ src: l.audio, texto: l.palabra, idioma: "en" })}
              aria-label={t("dinamica.oir", { texto: l.palabra })}
            >
              <IcOir />
            </button>
            <span>
              <span className="k-regla__de">
                <span lang="en">{l.palabra}</span> /{l.fonema}/
              </span>
              <span className="k-regla__es">
                <Prosa texto={l.como} lang="en" />
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Pregunta({ contenido: c, capacidades, onResultado }: PropsDinamica<ContenidoPar>) {
  const { t } = useTranslation();
  const [elegida, setElegida] = useState<0 | 1 | null>(null);
  const pistas = useRef(0);
  const sonada = c.par[c.correcta];
  const puede = capacidades.puede("escuchar");

  // Repetir no es pista; oírla más lento, sí.
  const oir = (lento = false) =>
    capacidades.reproducir({ src: sonada.audio, texto: sonada.palabra, idioma: "en" }, { lento });

  useEffect(() => {
    oir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const elegir = useCallback(
    (id: string, ms: number) => {
      const i = id === "1" ? 1 : 0;
      setElegida(i);
      onResultado([evaluarPar(c, i, pistas.current, ms)]);
    },
    [c, onResultado],
  );

  return (
    <div className="k-frase">
      <button
        type="button"
        className="k-rbtn k-rbtn--lg k-rbtn--ink"
        onClick={() => oir()}
        disabled={!puede}
        aria-label={t("dinamica.oirOtraVez")}
      >
        <IcOir />
      </button>
      <div className="k-wrap k-wrap--centro">
        <button
          type="button"
          className="k-btn k-btn--text"
          disabled={!puede}
          onClick={() => {
            pistas.current += 1;
            oir(true);
          }}
        >
          {t("story.step.listenSlow")}
        </button>
      </div>
      <p className="k-cap k-cap--center">{t("dinamica.eleccion.cualOyes")}</p>
      <Opciones
        opciones={c.par.map((p, i) => ({ id: String(i), texto: p.palabra, lang: "en" }))}
        correcta={String(c.correcta)}
        onElegir={elegir}
      />
      <Correccion>
        {elegida !== null && elegida !== c.correcta && (
          <p className="k-note" data-state="fix">
            <Trans
              i18nKey="dinamica.parMinimo.sono"
              values={{ palabra: sonada.palabra, fonema: sonada.fonema }}
              components={{ en: <em lang="en" /> }}
            />
          </p>
        )}
      </Correccion>
    </div>
  );
}
