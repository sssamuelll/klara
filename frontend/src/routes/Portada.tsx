import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";
import { courseProgress } from "../lib/courseView";
import { languageLabel } from "../lib/languages";
import { useCarga } from "../lib/useCarga";
import { useUser } from "../lib/user";

export default function Portada() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Se entra desde la última fila del mapa de alemán: la flecha vuelve ahí. Sin `from`, a Biblioteca.
  const desde = (useLocation().state as { from?: string } | null)?.from;
  const alMapa = desde?.startsWith("/mapa/") ? desde : null;
  const { user } = useUser();
  const { datos: modules, fallo } = useCarga(() => api.listModules(), []);
  const titulo = user ? languageLabel(user.target_language) : "…";
  const progreso = courseProgress(modules ?? []) * 100;
  const pct = Math.round(progreso);

  return (
    <main className="k-page">
      <header className="k-topline">
        <button type="button" className="k-btn k-btn--text" onClick={() => navigate(alMapa ?? "/biblioteca")}>
          ← {alMapa ? t("sesion.alMapa") : t("biblioteca.titulo")}
        </button>
        <span className="k-topline__meta">{t("biblioteca.cursoSub", { level: user?.level ?? "" })}</span>
      </header>
      <header className="k-hero k-hero--quiet">
        <h1 className="k-hero__title">{titulo}</h1>
      </header>
      {modules?.length === 0 && <p className="k-note">{t("path.empty")}</p>}
      {/* If it cannot be read, or the course has no modules, no bar: an empty one would say 0 %. The rows work
          without it. */}
      {!fallo && modules?.length !== 0 && (
        <div className="k-bar k-bar--fill">
          <div
            className="k-bar__track"
            role="progressbar"
            aria-valuenow={modules ? pct : undefined}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={modules ? t("mapa.progressAria", { pct }) : t("common.loading")}
          >
            <i className="k-bar__fill" style={{ width: `${progreso}%` }} />
          </div>
        </div>
      )}
      <ul>
        <li>
          <button type="button" className="k-row" onClick={() => navigate("/curso/aleman/mapa")}>
            <span className="k-row__n">→</span>
            <span className="k-row__title">{t("curso.mapaFila")}</span>
            <span className="k-row__meta">{t("curso.mapaFilaEstado")}</span>
            <span className="k-row__arrow" aria-hidden="true">›</span>
          </button>
        </li>
        <li>
          <button type="button" className="k-row" onClick={() => navigate("/gender")}>
            <span className="k-row__n">→</span>
            <span className="k-row__title">{t("curso.generoFila")}</span>
            <span className="k-row__meta">{t("curso.generoFilaEstado")}</span>
            <span className="k-row__arrow" aria-hidden="true">›</span>
          </button>
        </li>
        <li>
          <button type="button" className="k-row" onClick={() => navigate("/pronunciar")}>
            <span className="k-row__n">→</span>
            <span className="k-row__title">{t("story.step.pronounce")}</span>
            <span className="k-row__arrow" aria-hidden="true">›</span>
          </button>
        </li>
        <li>
          <button type="button" className="k-row" onClick={() => navigate("/chat")}>
            <span className="k-row__n">→</span>
            <span className="k-row__title">{t("nav.chat")}</span>
            <span className="k-row__arrow" aria-hidden="true">›</span>
          </button>
        </li>
      </ul>
    </main>
  );
}
