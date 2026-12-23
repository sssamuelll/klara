/**
 * `sombra` (spec 2026-10-09 §3.3): oyes una palabra, la dices y Azure puntúa el sonido del contraste. Sin
 * voz, sin el fonema o sin red no hay evidencia: se avisa y se puede grabar otra vez.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Evidencia } from "../api/types";
import { aceptaRespuesta } from "../lib/dinamicas/eleccion";
import { evaluarSombra, type ContenidoSombra } from "../lib/dinamicas/sombra";
import { micLevelKey } from "../lib/silenceDetector";
import { stop as callar } from "../lib/tts";
import { useMicScorer } from "../lib/useMicScorer";
import { Correccion, IcDetener, IcMic, IcOir, Prosa } from "./piezas";
import type { PropsDinamica } from "./tipos";

export default function Sombra({ contenido: c, capacidades, onResultado }: PropsDinamica<ContenidoSombra>) {
  const { t } = useTranslation();
  const { phase, level, result, error, start, stop } = useMicScorer(c.palabra, "en");
  const [evidencia, setEvidencia] = useState<Evidencia | null>(null);
  const inicio = useRef(performance.now());
  /** Lo que tardó en empezar a grabar la primera vez: repetir por el ruido no es tardar en acordarse. */
  const ms = useRef<number | null>(null);
  const respondida = useRef(false);
  const grabando = phase === "recording";
  const ocupado = grabando || phase === "scoring";

  const oir = () => capacidades.reproducir({ src: c.audio, texto: c.palabra, idioma: "en" });

  useEffect(() => {
    oir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // El modelo no puede sonar dentro del micrófono, ni el que se pidió mientras se abría.
  const grabandoDesde = useRef(0);
  useEffect(() => {
    if (!grabando) return;
    grabandoDesde.current = performance.now();
    callar();
  }, [grabando]);

  const sinFonema = phase === "scored" && result !== null && evaluarSombra(c, result.words, 0) === null;

  useEffect(() => {
    if (phase !== "scored" || !result || respondida.current) return;
    const e = evaluarSombra(c, result.words, ms.current ?? 0);
    if (!e) return;
    respondida.current = true;
    setEvidencia(e);
    onResultado([e]);
  }, [c, phase, result, onResultado]);

  const grabar = () => {
    if (phase === "scoring") return;
    const ahora = performance.now();
    if (grabando) {
      // El segundo de un doble toque cortaría la grabación recién abierta.
      if (aceptaRespuesta(grabandoDesde.current, ahora)) void stop();
      return;
    }
    if (respondida.current || !aceptaRespuesta(inicio.current, ahora)) return;
    ms.current ??= Math.round(ahora - inicio.current);
    callar();
    void start();
  };

  const puntos = evidencia ? Math.floor(evidencia.detalle?.puntos as number) : null;
  const aviso = sinFonema ? "no_speech" : phase === "error" ? error?.kind : undefined;

  return (
    <div className="k-frase">
      <p className="k-frase__de" lang="en">
        {c.palabra}
      </p>
      <p className="k-frase__es">/{c.fonema}/</p>
      <div className="k-dock__row">
        <button
          type="button"
          className="k-rbtn"
          onClick={oir}
          disabled={ocupado || !capacidades.puede("escuchar")}
          aria-label={t("dinamica.oirOtraVez")}
        >
          <IcOir />
        </button>
        <button
          type="button"
          className="k-rbtn k-rbtn--lg k-rbtn--ink k-rbtn--rec"
          data-on={grabando || undefined}
          onClick={grabar}
          // Evaluando no se deshabilita: soltaría el foco, y el siguiente Tab caería en «Ahora no puedo hablar».
          aria-disabled={phase === "scoring" || undefined}
          disabled={evidencia !== null}
          aria-label={t(grabando ? "story.sentence.micAriaRecording" : "story.sentence.micAria")}
        >
          <span className="k-rbtn__ring" aria-hidden="true" />
          {grabando ? <IcDetener /> : <IcMic />}
        </button>
      </div>
      <p className="k-cap k-cap--center" role="status">
        {grabando
          ? t(micLevelKey(level))
          : phase === "scoring"
            ? t("story.sentence.evaluating")
            : evidencia
              ? ""
              : t("dinamica.sombra.di")}
      </p>
      {aviso && (
        <p className="k-error" role="alert">
          {t(`pron.error.${aviso}`)}
        </p>
      )}
      <Correccion>
        {evidencia && (
          <p className="k-note" data-state={evidencia.acierto ? undefined : "fix"}>
            {t("dinamica.sombra.puntos", { fonema: c.fonema, puntos })}
            {!evidencia.acierto && (
              <>
                {" "}
                <Prosa texto={c.como} lang="en" />
              </>
            )}
          </p>
        )}
      </Correccion>
    </div>
  );
}
