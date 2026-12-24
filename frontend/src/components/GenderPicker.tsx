/**
 * La pregunta de artículo (der/die/das), compartida por el quiz de fin de
 * historia y por la sesión de género. Vocabulario k-*: es una ficha plana
 * (átomo 3) con el hueco del pasaje puntuado (átomo 14) y sus acciones en el
 * pie de la ficha, porque sus dos consumidores viven en cascarones distintos.
 */

import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { GenderAttemptOut } from "../api/types";
import { genderRuleNote } from "../lib/genderRuleNote";

const GENDER_OPTIONS = ["der", "die", "das"] as const;
type Article = (typeof GENDER_OPTIONS)[number];

interface GenderPickerProps {
  lemma: string;
  en?: string | null;
  onGrade: (article: Article) => Promise<GenderAttemptOut>;
  /** Only for an answer that was checked: one that could not be is neither right nor wrong. */
  onResult: (correct: boolean) => void;
  onNext: () => void;
  isLast: boolean;
}

export default function GenderPicker({
  lemma,
  en,
  onGrade,
  onResult,
  onNext,
  isLast,
}: GenderPickerProps): JSX.Element {
  const { t } = useTranslation();
  const lockRef = useRef(false);
  const [picked, setPicked] = useState<Article | null>(null);
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<GenderAttemptOut | null>(null);

  const grade = (article: Article) => {
    if (lockRef.current) return;
    lockRef.current = true;
    setPicked(article);
    setFailed(false);
    void onGrade(article)
      .then((r) => {
        setResult(r);
        onResult(r.was_correct);
      })
      .catch(() => {
        lockRef.current = false;
        setFailed(true);
      });
  };

  const ruleNote = result
    ? genderRuleNote(t, result.rule ?? null, result.correct_gender, lemma)
    : null;
  const nextLabel = isLast ? t("story.finish.quiz.toSummary") : t("story.finish.quiz.next");

  return (
    <article className="k-card k-card--flat" data-type="gender_cloze">
      <header className="k-card__head">
        <span className="k-cap">{t("story.finish.quiz.genderCloze.cap")}</span>
      </header>
      <div className="k-card__body">
        {/* La línea de respuesta del átomo 3, no el pasaje: este componente se
            usa también fuera de `.k-app` (la sesión de género) y `.k-stage` va
            acotado al cascarón. El artículo trae su color por `data-gender`. */}
        <p className="k-card__answer">
          <span className="k-card__article" data-gender={result?.correct_gender}>
            {result?.correct_gender ?? "___"}
          </span>
          <span className="k-card__word">{lemma}</span>
        </p>
        {en && <p className="k-note">{en}</p>}
        {/* La prosa en el cuerpo y los controles en el pie: el pie reparte a los
            extremos y estrangula cualquier nota que se meta ahí. */}
        {!picked && (
          <p className="k-note k-note--bare">{t("story.finish.quiz.genderCloze.prompt")}</p>
        )}
        {result && (
          <>
            <p className="k-note k-note--bare">
              {result.was_correct
                ? t("story.finish.quiz.genderCloze.correct")
                : t("story.finish.quiz.genderCloze.wrong", { correct: result.correct_gender })}
            </p>
            {ruleNote && <p className="k-note">{ruleNote}</p>}
          </>
        )}
        {failed && (
          <p className="k-error" role="alert">{t("story.finish.quiz.genderCloze.failed")}</p>
        )}
      </div>
      <hr className="k-card__rule" />
      <footer className="k-card__foot">
        {!picked ? (
          // Hijos directos del pie: `--block` los reparte en tercios. Dentro de
          // un `.k-wrap` la base sería del 50 % y tres no cuadran.
          GENDER_OPTIONS.map((a) => (
            <button
              key={a}
              type="button"
              className="k-btn k-btn--ghost k-btn--block"
              onClick={() => grade(a)}
            >
              {a}
            </button>
          ))
        ) : result ? (
          <button type="button" className="k-btn k-btn--block" onClick={onNext}>
            {nextLabel} <span className="k-btn__arrow" aria-hidden="true">→</span>
          </button>
        ) : failed ? (
          <div className="k-wrap">
            <button type="button" className="k-btn k-btn--text" onClick={onNext}>
              {nextLabel}
            </button>
            <button type="button" className="k-btn" onClick={() => grade(picked)}>
              {t("story.finish.quiz.mc.tryAgain")}
            </button>
          </div>
        ) : (
          <p className="k-cap" role="status">
            <span className="k-cap__count" data-tone="live">{t("story.sentence.evaluating")}</span>
          </p>
        )}
      </footer>
    </article>
  );
}
