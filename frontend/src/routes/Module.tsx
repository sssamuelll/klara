import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, ApiError } from "../api/client";
import { useAlive } from "../lib/useAlive";
import { useCarga } from "../lib/useCarga";

export default function Module() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const alive = useAlive();
  // ponytail: 8 modules — fetch the list and find; a by-id endpoint can
  // come when a language ships enough modules to matter.
  const modules = useCarga(() => api.listModules(), []);
  const stories = useCarga(() => api.listModuleStories(id), [id]);
  const mod = modules.datos?.find((m) => m.id === id);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function readStory() {
    if (claiming) return;
    setClaiming(true);
    setError(null);
    try {
      const story = await api.claimModuleStory(id);
      if (alive.current) navigate(`/estudiar/${story.id}`, { state: { from: `/module/${id}` } });
    } catch (e) {
      if (!alive.current) return;
      if (e instanceof ApiError && e.detail === "library.empty") {
        navigate(`/story/new?module=${id}`);
      } else {
        setError(t("module.claimError"));
      }
    } finally {
      setClaiming(false);
    }
  }

  const back = (
    <button type="button" className="k-btn k-btn--text" onClick={() => navigate("/")}>
      {t("module.back")}
    </button>
  );

  if (!mod) {
    return (
      <main className="k-page">
        {back}
        {modules.datos || modules.fallo ? (
          <p className="k-error" role="alert">
            {t("module.loadError")}{" "}
            {modules.fallo && (
              <button type="button" className="k-btn k-btn--text" onClick={modules.reintentar}>
                {t("hoy.reintentar")}
              </button>
            )}
          </p>
        ) : (
          <span className="k-spinner" role="status" aria-label={t("common.loading")} />
        )}
      </main>
    );
  }

  const hasLibrary = mod.library_available > 0;
  return (
    <main className="k-page">
      {back}

      <header className="k-hero k-hero--quiet">
        <span className="k-level">{mod.cefr_level}</span>
        <h1 className="k-hero__title">{mod.title}</h1>
        <p className="k-hero__meta">
          <span>
            {t("module.storiesDone", {
              count: mod.stories_finished,
              total: mod.stories_to_complete,
            })}
          </span>
          <span>{t("module.mastered", { count: mod.mastered, total: mod.total })}</span>
          {mod.gender_total > 0 && (
            <span>
              {t("module.gender", { count: mod.gender_mastered, total: mod.gender_total })}
            </span>
          )}
        </p>
      </header>

      {(mod.can_dos.length > 0 || mod.grammatical_focus.length > 0) && (
        <div className="k-note">
          {mod.can_dos.length > 0 && (
            <p className="k-note__body">
              <strong className="k-note__cap">{t("module.canDo")}</strong> {mod.can_dos.join(" · ")}
            </p>
          )}
          {mod.grammatical_focus.length > 0 && (
            <p className="k-note__body">
              <strong className="k-note__cap">{t("module.grammarFocus")}</strong>{" "}
              {mod.grammatical_focus.join(" · ")}
            </p>
          )}
        </div>
      )}

      {error && <p className="k-error" role="alert">{error}</p>}

      <div className="k-wrap">
        <button
          type="button"
          className="k-btn"
          onClick={readStory}
          disabled={claiming}
          aria-busy={claiming}
        >
          {claiming ? (
            <span className="k-spinner" />
          ) : (
            <>
              {hasLibrary ? t("module.readStory") : t("module.noLibrary")}
              <span className="k-btn__arrow">→</span>
            </>
          )}
        </button>
        <button
          type="button"
          className="k-btn k-btn--ghost"
          onClick={() => navigate(`/story/new?module=${mod.id}`)}
          disabled={claiming}
        >
          {t("module.createStory")}
        </button>
      </div>

      {stories.fallo && (
        <p className="k-error" role="alert">
          {t("module.storiesError")}{" "}
          <button type="button" className="k-btn k-btn--text" onClick={stories.reintentar}>
            {t("hoy.reintentar")}
          </button>
        </p>
      )}
      {stories.datos && stories.datos.length > 0 && (
        <>
          <p className="k-cap">{t("module.yourStories")}</p>
          <ul>
            {stories.datos.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="k-row"
                  onClick={() =>
                    navigate(`/estudiar/${s.id}`, { state: { from: `/module/${id}` } })
                  }
                >
                  <span className="k-row__title">{s.title}</span>
                  <span className="k-row__arrow">→</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
