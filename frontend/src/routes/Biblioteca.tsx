import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";
import KlaraMark from "../components/KlaraMark";
import { useMastheadDate } from "../lib/dateLabel";
import { languageLabel } from "../lib/languages";
import { useCarga } from "../lib/useCarga";

/**
 * Biblioteca (spec 2026-10-09 §5.2): una tapa por idioma de estudio, que abre su mapa, y debajo «Tus temas».
 * El curso viejo de alemán ya no tiene tapa: se llega a él desde el mapa de alemán.
 */
export default function Biblioteca() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const fecha = useMastheadDate();
  const { datos, fallo, reintentar } = useCarga(() => api.mapas(), []);
  const idiomas = datos?.filter((m) => m.estudias);

  return (
    <main className="k-page">
      <header className="k-topline">
        <span className="k-topline__mark">
          <KlaraMark size={14} />
          <span className="wordmark">Klara</span>
        </span>
        <span className="k-topline__meta">{fecha}</span>
      </header>
      <div className="k-live">
        <header className="k-hero k-hero--quiet">
          <h1 className="k-hero__title">{t("biblioteca.titulo")}</h1>
        </header>
        <h2 className="k-cap k-cap--rule">{t("biblioteca.idiomas")}</h2>
        {idiomas === undefined ? (
          fallo ? (
            <p className="k-error" role="alert">
              {t("biblioteca.error")}{" "}
              <button type="button" className="k-btn k-btn--text" onClick={reintentar}>
                {t("hoy.reintentar")}
              </button>
            </p>
          ) : (
            <span className="k-spinner" role="status" aria-label={t("common.loading")} />
          )
        ) : idiomas.length === 0 ? (
          <div className="k-note">
            <p className="k-note__body">{t("hoy.sinIdiomas")}</p>
            <div className="k-note__actions">
              <button type="button" className="k-btn k-btn--ghost" onClick={() => navigate("/settings")}>
                {t("hoy.irAjustes")}
              </button>
            </div>
          </div>
        ) : (
          <ul className="k-shelf" role="list">
            {idiomas.map((m) => {
              const pct = Math.round(m.progreso * 100);
              return (
                <li key={m.idioma}>
                  <button type="button" className="k-cover" onClick={() => navigate(`/mapa/${m.idioma}`)}>
                    <span className="k-cover__band" lang={m.idioma}>{languageLabel(m.idioma)}</span>
                    <span className="k-cover__sub" lang={m.idioma}>{m.nivel}</span>
                  </button>
                  <div className="k-bar k-bar--fill">
                    <div
                      className="k-bar__track"
                      role="progressbar"
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={t("mapa.progressAria", { pct })}
                    >
                      <i className="k-bar__fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <span className="k-shelf__caption" data-accent={m.vencen > 0 ? "true" : undefined}>
                    {m.vencen > 0 ? t("biblioteca.estadoDue", { count: m.vencen }) : t("hoy.alDia")}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <h2 className="k-cap k-cap--rule">{t("biblioteca.temas")}</h2>
        <ul className="k-shelf" role="list">
          <li>
            <button type="button" className="k-cover k-cover--new" onClick={() => navigate("/nuevo")}>
              <span className="k-cover__plus" aria-hidden="true">+</span>
              <span className="k-cover__name">{t("biblioteca.nuevoTitulo")}</span>
            </button>
            <span className="k-shelf__caption">{t("biblioteca.nuevoPie")}</span>
          </li>
        </ul>
      </div>
    </main>
  );
}
