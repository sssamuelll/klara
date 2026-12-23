/**
 * `ordenar` (plan 2026-12-17): armar una frase alemana con fichas, desde el español o de oído. Es la única
 * dinámica de frases que produce: no hay opciones que reconocer, hay que saber qué va primero.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { aceptaRespuesta } from "../lib/dinamicas/eleccion";
import {
  completa,
  estaBien,
  evaluarOrden,
  inicialOrden,
  pista,
  poner,
  quitar,
  resuelta,
  type ContenidoOrdenar,
} from "../lib/dinamicas/ordenar";
import { Correccion, IcOir, Prosa } from "./piezas";
import type { PropsDinamica } from "./tipos";

export default function Ordenar({ contenido: c, modo, capacidades, onResultado }: PropsDinamica<ContenidoOrdenar>) {
  const { t } = useTranslation();
  const [orden, setOrden] = useState(inicialOrden);
  const [comprobada, setComprobada] = useState<boolean | null>(null);
  // The order that was already right when a hint was asked for: saying so is the hint, until a word moves.
  const [alreadyRight, setAlreadyRight] = useState<typeof orden | null>(null);
  const inicio = useRef(performance.now());
  const respondida = useRef(false);
  const presenta = modo === "presentar";
  const deOido = c.faceta === "oir";
  const lista = comprobada !== null;
  const puede = capacidades.puede("escuchar");

  const oir = useCallback(
    (lento = false, texto = c.de) => capacidades.reproducir({ src: null, texto, idioma: "de" }, { lento }),
    [c, capacidades],
  );

  // Suena sola al presentarla y cuando la pregunta es el audio. Desde el español, solo al responder.
  useEffect(() => {
    if (presenta || deOido) oir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const masLento = (
    <button type="button" className="k-btn k-btn--text" disabled={!puede} onClick={() => oir(true)}>
      {t("story.step.listenSlow")}
    </button>
  );
  const redondo = (clase: string) => (
    <button type="button" className={clase} disabled={!puede} onClick={() => oir()} aria-label={t("dinamica.oirOtraVez")}>
      <IcOir />
    </button>
  );

  if (presenta) {
    return (
      <div className="k-frase">
        {redondo("k-rbtn")}
        <p className="k-frase__de" lang="de">
          {c.de}
        </p>
        <p className="k-frase__es">{c.es}</p>
        <div className="k-wrap k-wrap--centro">{masLento}</div>
        {c.nota && (
          <p className="k-note">
            <Prosa texto={c.nota} />
          </p>
        )}
      </div>
    );
  }

  const comprobar = () => {
    if (respondida.current || !completa(c, orden)) return;
    respondida.current = true;
    setComprobada(estaBien(c, orden));
    oir(false, resuelta(c, orden));
    onResultado([evaluarOrden(c, orden, Math.round(performance.now() - inicio.current))]);
  };
  // Lo primero que se toca no puede ser el segundo toque de la actividad anterior.
  const tocar = (i: number) => {
    if (lista || !aceptaRespuesta(inicio.current, performance.now())) return;
    setOrden((e) => (e.puestas.includes(i) ? quitar(e, i) : poner(e, i)));
  };
  const ficha = (i: number) => (
    <button
      key={i}
      type="button"
      className="k-chip k-chip--palabra"
      onClick={() => tocar(i)}
      aria-label={orden.puestas.includes(i) ? t("dinamica.ordenar.quitar", { palabra: c.banco[i] }) : undefined}
    >
      <span lang="de">{c.banco[i]}</span>
    </button>
  );

  return (
    <div className="k-frase">
      {deOido ? redondo("k-rbtn k-rbtn--ink") : <p className="k-frase__pide">{c.es}</p>}
      <p className="k-cap k-cap--center" role="status">
        {t(
          alreadyRight === orden && !lista
            ? "dinamica.ordenar.alreadyRight"
            : deOido
              ? "dinamica.ordenar.oido"
              : "dinamica.ordenar.arma",
        )}
      </p>
      {lista ? (
        // La frase entera, con su puntuación; si falló, encima lo que se armó.
        <p className="k-frase__linea" data-state={comprobada ? "bien" : "mal"} role="status">
          {!comprobada && (
            <>
              <s lang="de">{orden.puestas.map((i) => c.banco[i]).join(" ")}</s>
              <span className="k-sr">{t("dinamica.ordenar.asi")}</span>
            </>
          )}
          <span lang="de">{resuelta(c, orden)}</span>
        </p>
      ) : (
        <div className="k-frase__linea" role="group" aria-label={t("dinamica.ordenar.tuFrase")}>
          {orden.puestas.map(ficha)}
        </div>
      )}
      <div className="k-frase__pie">
        <div data-ida={lista || undefined}>
          <div className="k-wrap k-wrap--centro" role="group" aria-label={t("dinamica.ordenar.fichas")}>
            {c.banco.map((palabra, i) =>
              orden.puestas.includes(i) ? (
                <span key={i} className="k-chip k-chip--palabra k-chip--ida" aria-hidden="true">
                  <span lang="de">{palabra}</span>
                </span>
              ) : (
                ficha(i)
              ),
            )}
          </div>
          <div className="k-wrap k-frase__acciones">
            <button
              type="button"
              className="k-btn k-btn--text"
              onClick={() => (estaBien(c, orden) ? setAlreadyRight(orden) : setOrden((e) => pista(c, e)))}
            >
              {t("dinamica.ordenar.pista")}
            </button>
            {deOido && masLento}
            <button type="button" className="k-btn" disabled={!completa(c, orden)} onClick={comprobar}>
              {t("dinamica.ordenar.comprobar")}
            </button>
          </div>
        </div>
        {lista && (
          <Correccion>
            {/* De oído, el significado llega con la respuesta. */}
            {deOido && <p className="k-frase__es">{c.es}</p>}
            {!comprobada && c.nota && (
              <p className="k-note" data-state="fix">
                <Prosa texto={c.nota} />
              </p>
            )}
          </Correccion>
        )}
      </div>
    </div>
  );
}
