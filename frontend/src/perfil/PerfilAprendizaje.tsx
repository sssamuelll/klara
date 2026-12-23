/* Flujo del Perfil de Aprendizaje (F1.5).
 *
 * Guardar y sintetizar son dos cosas distintas y la pantalla lo refleja: el
 * PUT devuelve el perfil guardado de una, y la síntesis llega después (el
 * servidor la regenera en background). Salir no cancela nada.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { LearnerProfileOut } from "../api/types";
import { errorText } from "../lib/errorText";
import { answersToSave } from "./answers";
import { OB_PREGUNTAS } from "./catalog";
import { acumular, iniciarReloj, type Reloj } from "./timings";
import { Entrada, Opening, Pregunta, Sintesis, type Answers, type Phase, type Respuesta } from "./views";

type Pantalla = "entrada" | "pregunta" | "sintesis";

/** Cuántas veces se pregunta por la síntesis antes de rendirse. La fila de
 *  Perfil queda en «pendiente» si no llegó; se reintenta al próximo guardado. */
const ESPERAS = 6;
const ESPERA_MS = 1500;

/** The reading and the facts belong to these answers, not to the ones before the last save. */
const isFresh = (p: LearnerProfileOut) => p.derived_for_version === p.version;

export default function PerfilAprendizaje() {
  const navigate = useNavigate();
  const [pantalla, setPantalla] = useState<Pantalla>("entrada");
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  // undefined: not known yet. null: never filled in.
  const [perfil, setPerfil] = useState<LearnerProfileOut | null | undefined>();
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>("ready");
  const [error, setError] = useState<string | null>(null);

  const timings = useRef<Record<string, number>>({});
  const reloj = useRef<Reloj | null>(null);
  const lastSave = useRef(0);
  // Recién salido del onboarding se vuelve a la app; entrando desde Perfil a
  // corregir, se vuelve a Perfil. Se decide al montar, no al salir.
  const volverA = useRef("/");

  // Precarga: reabrir desde Perfil enseña la lectura, si la hay, y trae las
  // respuestas puestas para corregirlas.
  useEffect(() => {
    let vivo = true;
    setError(null);
    api
      .getLearningProfile()
      .then((p) => {
        if (!vivo) return;
        setPerfil(p);
        if (!p) return;
        setAnswers(p.answers as Answers);
        timings.current = { ...p.timings };
        volverA.current = "/perfil";
        if (p.synthesis && isFresh(p)) setPantalla("sintesis");
      })
      .catch((e) => vivo && setError(errorText(e)));
    return () => {
      vivo = false;
    };
  }, [attempt]);

  /* --- timings: arranca al renderizar la pregunta, para al salir de ella --- */
  useEffect(() => {
    if (pantalla !== "pregunta") {
      reloj.current = null;
      return;
    }
    reloj.current = iniciarReloj();
    const onVis = () => {
      if (document.hidden) reloj.current?.pausar();
      else reloj.current?.reanudar();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [pantalla, idx]);

  const cerrarReloj = useCallback(() => {
    const r = reloj.current;
    if (!r) return;
    timings.current = acumular(timings.current, OB_PREGUNTAS[idx].id, r.cerrar());
    reloj.current = null;
  }, [idx]);

  const set = (id: string, v: Respuesta | ((prev: Respuesta | undefined) => Respuesta)) =>
    setAnswers((a) => ({ ...a, [id]: typeof v === "function" ? v(a[id]) : v }));

  const save = async (final: Answers, again = false) => {
    const mine = ++lastSave.current;
    setPantalla("sintesis");
    setPhase("saving");
    setError(null);
    try {
      // A save that failed may have arrived with only its answer lost, so trying again asks for the version first.
      const stored = again ? await api.getLearningProfile() : perfil;
      setPerfil(
        await api.putLearningProfile({ answers: answersToSave(final), timings: timings.current }, stored?.version)
      );
    } catch (e) {
      // Las respuestas siguen en memoria: se reintenta o se corrige sin volver a empezar.
      setError(errorText(e));
      return;
    }
    setPhase("reading");
    // La síntesis llega después: se consulta hasta que sea la de esta versión.
    for (let i = 0; i < ESPERAS; i++) {
      await new Promise((r) => setTimeout(r, ESPERA_MS));
      const now = await api.getLearningProfile().catch(() => null);
      if (mine !== lastSave.current) return; // saved again meanwhile: that one is waiting now
      if (now && isFresh(now)) {
        setPerfil(now);
        break;
      }
    }
    setPhase("ready");
  };

  const avanzar = (saltar: boolean) => {
    cerrarReloj();
    const q = OB_PREGUNTAS[idx];
    const proximas: Answers = saltar ? { ...answers, [q.id]: null } : answers;
    if (saltar) setAnswers(proximas);
    if (idx + 1 < OB_PREGUNTAS.length) {
      setIdx(idx + 1);
      return;
    }
    void save(proximas);
  };

  const atras = () => {
    cerrarReloj();
    if (idx === 0) setPantalla("entrada");
    else setIdx(idx - 1);
  };

  if (perfil === undefined) return <Opening error={error} onRetry={() => setAttempt((n) => n + 1)} />;

  if (pantalla === "entrada") {
    return (
      <Entrada
        primerArranque={perfil === null}
        onEmpezar={() => {
          setIdx(0);
          setPantalla("pregunta");
        }}
        onLuego={() => navigate(volverA.current, { replace: true })}
      />
    );
  }

  if (pantalla === "pregunta") {
    return (
      <Pregunta
        q={OB_PREGUNTAS[idx]}
        idx={idx}
        answers={answers}
        onSet={set}
        onNext={() => avanzar(false)}
        onSkip={() => avanzar(true)}
        onBack={atras}
        ultima={idx === OB_PREGUNTAS.length - 1}
      />
    );
  }

  const fresh = perfil && isFresh(perfil) ? perfil : null;
  return (
    <Sintesis
      prosa={fresh?.synthesis ?? null}
      facts={fresh?.facts ?? null}
      phase={phase}
      error={error}
      onRetry={() => void save(answers, true)}
      onListo={() => navigate(volverA.current, { replace: true })}
      onCorregir={() => {
        setIdx(0);
        setPantalla("pregunta");
      }}
    />
  );
}
