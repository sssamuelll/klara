import type { CSSProperties } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { api } from "../api/client";
import type { ItemSabido, MapaDetalle, UnidadEnMapa } from "../api/types";
import ConKana from "../components/ConKana";
import { languageLabel } from "../lib/languages";
import {
  celda,
  columnas,
  escalaDe,
  filaDeLeccion,
  leyenda,
  NIVEL,
  partirEtiqueta,
  tipoDe,
  unidadAbierta,
} from "../lib/mapaView";
import { unlockAudio } from "../lib/tts";
import { useCarga } from "../lib/useCarga";

/**
 * El mapa de un idioma (spec 2026-10-09 §5.3): la escala con el «estás aquí», y por unidad sus «puedo…», sus
 * lecciones y «Lo que sabes». Lo que cada fila abre y qué panel va abierto lo decide `lib/mapaView`.
 */
export default function Mapa() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { idioma = "" } = useParams();
  const { datos: m, fallo, reintentar } = useCarga(() => api.mapa(idioma), [idioma]);

  return (
    <main className="k-page">
      <header className="k-topline">
        <button type="button" className="k-btn k-btn--text" onClick={() => navigate("/biblioteca")}>
          ← {t("tabbar.biblioteca")}
        </button>
        <span className="k-topline__meta">
          <span lang={idioma}>{languageLabel(idioma)}</span> · {t("mapa.meta")}
        </span>
      </header>
      <div className="k-live">
        {m === null ? (
          fallo ? (
            <p className="k-error" role="alert">
              {t("mapa.error")}{" "}
              <button type="button" className="k-btn k-btn--text" onClick={reintentar}>
                {t("hoy.reintentar")}
              </button>
            </p>
          ) : (
            <span className="k-spinner" role="status" aria-label={t("common.loading")} />
          )
        ) : (
          <Contenido m={m} />
        )}
      </div>
    </main>
  );
}

function Contenido({ m }: { m: MapaDetalle }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { idioma } = m;
  const { x, hitos } = escalaDe(m);
  const abierta = unidadAbierta(m);

  // La primera cosa que suena es un kana: el toque que abre la lección desbloquea el audio.
  const abrir = (ruta: string) => {
    unlockAudio();
    navigate(ruta, { state: { from: `/mapa/${idioma}` } });
  };

  return (
    <>
      <header className="k-hero k-hero--quiet">
        <h1 className="k-hero__title">
          {t("mapa.h1pre")} <em lang={idioma}>{m.nivel}</em>.
        </h1>
      </header>
      {/* Cinta, punto e hitos son hermanos de la pista: dentro de role="progressbar" no se anuncian. */}
      <div className="k-bar k-bar--milestones">
        <span className="k-cap" style={{ left: `${x}%`, "--x": x } as CSSProperties}>
          {t("mapa.aqui")}
        </span>
        <div
          className="k-bar__track"
          role="progressbar"
          aria-label={t("mapa.progressAria", { pct: Math.round(x) })}
          aria-valuenow={Math.round(x)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i className="k-bar__fill" style={{ width: `${x}%` }} />
        </div>
        <span className="k-bar__dot" style={{ left: `${x}%` }} />
        {hitos.map((h) => (
          <span key={h.rotulo} className="k-bar__stop" data-past={h.pasado ? "true" : "false"} style={{ left: `${h.left}%` }} lang={idioma}>
            {h.rotulo}
          </span>
        ))}
      </div>

      {m.unidades.map((u, i) => (
        <section key={u.id}>
          <h2 className="k-cap k-cap--rule">
            <span>
              <Trans i18nKey="mapa.unidad" values={{ n: i + 1, titulo: u.titulo }} components={{ titulo: <span lang={idioma} /> }} />
            </span>
            <span className="k-level k-level--bare" lang={idioma}>{u.nivel}</span>
          </h2>
          <div className="k-note">
            {u.puedo.map((p) => (
              <p key={p} className="k-note__body">{p}</p>
            ))}
          </div>
          <ul>
            {u.lecciones.map((l, k) => {
              const f = filaDeLeccion(l, idioma);
              const dentro = (
                <>
                  <span className="k-row__n">{String(k + 1).padStart(2, "0")}</span>
                  <span className="k-row__title" lang={idioma}>{l.titulo}</span>
                  <span className="k-row__sub">
                    <ConKana texto={f.bajada} />
                  </span>
                  <span className="k-row__meta">
                    {f.meta === "hecha" ? (
                      <>
                        <span aria-hidden="true">✓</span>
                        <span className="k-sr">{t("mapa.hecha")}</span>
                      </>
                    ) : f.meta === "hoy" ? (
                      t("mapa.hoy")
                    ) : (
                      <>
                        <span aria-hidden="true">—</span>
                        <span className="k-sr">{t(`mapa.${f.meta}`)}</span>
                      </>
                    )}
                  </span>
                </>
              );
              const ruta = f.ruta;
              return (
                <li key={l.id}>
                  {ruta ? (
                    <button type="button" className="k-row" data-state={f.estado} onClick={() => abrir(ruta)}>
                      {dentro}
                    </button>
                  ) : (
                    <div className="k-row k-row--quiet" data-state={f.estado}>
                      {dentro}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <Sabes unidad={u} idioma={idioma} abierta={u.id === abierta} />
        </section>
      ))}

      {idioma === "de" && (
        <>
          <h2 className="k-cap k-cap--rule">{t("mapa.tambienDe")}</h2>
          <ul>
            <li>
              <button type="button" className="k-row" onClick={() => navigate("/curso/aleman", { state: { from: "/mapa/de" } })}>
                <span className="k-row__title">{t("mapa.tambienDeFila")}</span>
                <span className="k-row__meta" aria-hidden="true">→</span>
              </button>
            </li>
          </ul>
        </>
      )}
      {idioma === "ja" && (
        <p className="k-note">
          <Trans
            i18nKey="mapa.kanjivg"
            components={{
              kanjivg: <a className="k-link" href="https://kanjivg.tagaini.net" target="_blank" rel="noopener noreferrer" />,
              licencia: <a className="k-link" href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer" />,
            }}
          />
        </p>
      )}
    </>
  );
}

/** «Lo que sabes» de una unidad: la tabla de kana o una fila por ítem, cada uno con su rayita por faceta. */
function Sabes({ unidad, idioma, abierta }: { unidad: UnidadEnMapa; idioma: string; abierta: boolean }) {
  const { t } = useTranslation();
  const { filas } = unidad;
  const porItem = new Map(unidad.sabes.map((s) => [s.item, s]));

  return (
    <details className="k-sabes" open={abierta}>
      <summary className="k-cap k-cap--rule k-sabes__resumen">
        {t("mapa.sabes")}
        <span className="k-sr">
          {", "}
          <span lang={idioma}>{unidad.titulo}</span>
        </span>
      </summary>
      {unidad.vista === "tabla" && filas ? (
        <div className="k-sabes__tabla" style={{ "--cols": columnas(filas) } as CSSProperties}>
          {filas.flat().map((clave, i) => {
            const { estado, item } = celda(clave, porItem);
            return item ? (
              <div key={i} className="k-sabes__c" data-state={estado}>
                <span className="k-sabes__g" lang={idioma}>{item.etiqueta}</span>
                <Rayitas item={item} />
              </div>
            ) : (
              <div key={i} className="k-sabes__c" data-state="hueco" aria-hidden="true" />
            );
          })}
        </div>
      ) : (
        <ul>
          {unidad.sabes.map((it) => {
            const { art, resto } = partirEtiqueta(it);
            const tipo = tipoDe(it.item);
            // Las reglas se titulan en español; lo demás está en el idioma de estudio.
            const lang = tipo === "regla" ? undefined : idioma;
            return (
              <li key={it.item}>
                <div className="k-row k-row--quiet">
                  {art ? (
                    <span className="k-row__n" data-gender={art} lang={idioma}>{art}</span>
                  ) : tipo === "frase" || tipo === "regla" ? (
                    <span className="k-row__n">{t(`mapa.tipo.${tipo}`)}</span>
                  ) : null}
                  <span className="k-row__title" lang={lang}>{resto}</span>
                  <Rayitas item={it} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="k-note">
        <p className="k-note__body">{t("mapa.leyendaNiveles")}</p>
        {leyenda(unidad.sabes).map(({ tipo, facetas }) => (
          <p key={tipo} className="k-note__body">
            {t(`mapa.leyenda.${tipo}`, { facetas: facetas.map((f) => t(`sesion.faceta.${f}`)).join(" · ") })}
          </p>
        ))}
      </div>
    </details>
  );
}

/** Una rayita por faceta: 0 sin ver, 1 aprendiendo, 2 sabida. El lector de pantalla oye el nombre de cada una. */
function Rayitas({ item }: { item: ItemSabido }) {
  const { t } = useTranslation();
  const dicho = item.facetas.map((f) => `${t(`sesion.faceta.${f.faceta}`)}: ${t(NIVEL[f.nivel])}`).join(", ");
  return (
    <span className="k-sabes__f" role="img" aria-label={dicho}>
      {item.facetas.map((f) => (
        <i key={f.faceta} data-state={f.nivel} />
      ))}
    </span>
  );
}
