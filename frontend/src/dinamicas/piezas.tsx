/** Las piezas que comparten las dinámicas de frases (plan 2026-12-17, átomo 23 del sistema). */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

export function IcOir() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4Z" />
      <path d="M15.5 9.5a3.5 3.5 0 0 1 0 5" />
      <path d="M18 7a7 7 0 0 1 0 10" />
    </svg>
  );
}

export function IcMic() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5a2.75 2.75 0 0 1 2.75 2.75v5.25a2.75 2.75 0 0 1-5.5 0V6.25A2.75 2.75 0 0 1 12 3.5Z" />
      <path d="M5.75 11.25v.5a6.25 6.25 0 0 0 12.5 0v-.5" />
      <path d="M12 18v2.5" />
    </svg>
  );
}

export function IcDetener() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="7" y="7" width="10" height="10" />
    </svg>
  );
}

/** El español del catálogo lleva las palabras del idioma que enseña entre *asteriscos*. */
export function Prosa({ texto, lang = "de" }: { texto: string; lang?: string }) {
  return (
    <>
      {texto.split("*").map((t, i) =>
        i % 2 === 1 ? (
          <em key={i} lang={lang}>
            {t}
          </em>
        ) : (
          t
        ),
      )}
    </>
  );
}

interface FraseHuecoProps {
  antes: string;
  despues: string;
  /** Lo que se puso y lo que iba, ya con su mayúscula; `puesto` es null mientras no hay respuesta. */
  puesto: string | null;
  correcto: string;
  es: string;
  /** Al revelarse, el artículo toma el color de su género. */
  genero?: string;
}

/** La frase con su hueco. Respondida, el hueco lleva lo correcto y, si falló, tachado lo que se puso. */
export function FraseHueco({ antes, despues, puesto, correcto, es, genero }: FraseHuecoProps) {
  const { t } = useTranslation();
  return (
    <>
      <p className="k-frase__de" lang="de">
        {antes}
        {puesto === null ? (
          <span className="k-frase__hueco" role="img" aria-label={t("dinamica.hueco.vacio")}>
            {"\u00a0"}
          </span>
        ) : (
          <span className="k-frase__hueco" data-gender={genero}>
            {puesto !== correcto && <s>{puesto}</s>}
            <b>{correcto}</b>
          </span>
        )}
        {despues}
      </p>
      <p className="k-frase__es">{es}</p>
    </>
  );
}

/** La corrección, bajo las opciones. */
export function Correccion({ children }: { children: ReactNode }) {
  return (
    <div className="k-frase__correccion" role="status">
      {children}
    </div>
  );
}
