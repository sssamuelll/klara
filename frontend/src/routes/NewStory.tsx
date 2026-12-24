import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, ApiError } from "../api/client";
import KlaraMark from "../components/KlaraMark";
import { errorText } from "../lib/errorText";
import { useAlive } from "../lib/useAlive";

const SUGGESTION_KEYS = [
  "newstory.chip.supermarket",
  "newstory.chip.doctorCall",
  "newstory.chip.publicTransport",
  "newstory.chip.streetEncounter",
  "newstory.chip.orderCoffee",
  "newstory.chip.officeErrand",
] as const;

/** The form is longer than a small phone: the error may appear above what is on screen. */
const intoView = (el: HTMLElement | null) => el?.scrollIntoView({ block: "center" });

export default function NewStory() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const moduleId = params.get("module") ?? undefined;
  const [topic, setTopic] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const alive = useAlive();
  /** "write": Klara writes one now, which takes a while. "open": one from the module's library. */
  const [busy, setBusy] = useState<"write" | "open" | null>(null);
  const [error, setError] = useState<{ text: string; offerReady: boolean } | null>(null);
  const loading = busy !== null;

  async function generate(text: string, origin: "chip" | "free" | "none") {
    if (loading) return;
    setBusy("write");
    setError(null);
    try {
      const story = await api.createStory(text.trim() || undefined, {
        moduleId,
        topicOrigin: text.trim() ? origin : "none",
      });
      if (alive.current) navigate(`/estudiar/${story.id}`);
    } catch (e) {
      // Bidirectional fallback (spec §10): live generation failing must
      // offer the instant library story when one exists, instead of
      // dead-ending the module flow. It is offered and not opened: it is not
      // the story that was asked for.
      setError({ text: errorText(e), offerReady: moduleId !== undefined });
    } finally {
      setBusy(null);
    }
  }

  async function readReady() {
    if (loading || !moduleId) return;
    setBusy("open");
    try {
      const ready = await api.claimModuleStory(moduleId);
      if (alive.current) navigate(`/estudiar/${ready.id}`);
    } catch (e) {
      const none = e instanceof ApiError && e.detail === "library.empty";
      setError({ text: t(none ? "module.noLibrary" : "module.claimError"), offerReady: !none });
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="k-page">
      <button type="button" className="k-btn k-btn--text" onClick={() => navigate("/")}>
        {t("common.back")}
      </button>

      <header className="k-hero k-hero--quiet">
        <span className="k-hero__tag">{t("newstory.kicker")}</span>
        <h1 className="k-hero__title">{t("newstory.title")}</h1>
        <p className="k-hero__dek">{t("newstory.sub")}</p>
      </header>

      {error && (
        <p className="k-error" role="alert" ref={intoView}>
          {error.text}{" "}
          {error.offerReady && (
            <button
              type="button"
              className="k-btn k-btn--text"
              onClick={readReady}
              disabled={loading}
              aria-busy={busy === "open"}
            >
              {t("newstory.ready")}
            </button>
          )}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          generate(topic, selected === topic ? "chip" : "free");
        }}
      >
        {/* Manuscrito y no caja: lo que se escribe aquí es la respuesta a
            «¿de qué quieres que vaya?», no un dato de formulario (átomo 17). */}
        <label className="k-field k-field--rule">
          <input
            className="k-field__input"
            placeholder={t("newstory.input.placeholder")}
            aria-label={t("newstory.input.placeholder")}
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              setSelected(null);
            }}
            disabled={loading}
            autoFocus
          />
          <span className="k-field__rule" />
        </label>

        <p className="k-cap">{t("newstory.chips.label")}</p>
        <div className="k-wrap">
          {SUGGESTION_KEYS.map((k) => {
            const label = t(k);
            return (
              <button
                key={k}
                type="button"
                className="k-chip"
                data-selected={selected === label}
                onClick={() => {
                  setSelected(label);
                  setTopic(label);
                }}
                disabled={loading}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="k-wrap">
          <button
            type="submit"
            className="k-btn"
            disabled={loading}
            aria-busy={busy === "write"}
          >
            {busy === "write" ? (
              <>
                <span className="k-spinner" /> {t("newstory.generating")}
              </>
            ) : (
              <>
                {t("newstory.generate")} <span className="k-btn__arrow">→</span>
              </>
            )}
          </button>
          <button
            type="button"
            className="k-btn k-btn--ghost"
            onClick={() => generate("", "none")}
            disabled={loading}
          >
            {t("newstory.surprise")}
          </button>
        </div>
      </form>

      <p className="k-note k-note--bare">
        <KlaraMark size={14} /> {t("newstory.klaraAdapts")}
      </p>
    </main>
  );
}
