/** `regla` (plan 2026-12-17): presenta un caso o una regla con su tabla y sus ejemplos. Solo presenta. */
import { useTranslation } from "react-i18next";
import { IcOir, Prosa } from "./piezas";
import type { PropsDinamica } from "./tipos";

export interface ContenidoRegla {
  item: string;
  titulo: string;
  explica: string;
  tabla: string[][];
  ejemplos: { de: string; es: string }[];
}

export default function Regla({ contenido: c, capacidades }: PropsDinamica<ContenidoRegla>) {
  const { t } = useTranslation();
  return (
    <div className="k-frase">
      <h2 className="k-regla__titulo">{c.titulo}</h2>
      <p className="k-regla__explica">
        <Prosa texto={c.explica} />
      </p>
      {c.tabla.length > 0 && (
        <table className="k-regla__tabla">
          <tbody>
            {c.tabla.map((fila) => (
              <tr key={fila.join("|")}>
                {fila.map((celda, i) => (
                  <td key={i}>
                    <Prosa texto={celda} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {/* `list-style: none` le quita a Safari la semántica de lista. */}
      <ul className="k-regla__ejemplos" role="list">
        {c.ejemplos.map((e) => (
          <li key={e.de} className="k-regla__ejemplo">
            <button
              type="button"
              className="k-rbtn k-rbtn--sm"
              disabled={!capacidades.puede("escuchar")}
              onClick={() => capacidades.reproducir({ src: null, texto: e.de, idioma: "de" })}
              aria-label={t("dinamica.oir", { texto: e.de })}
            >
              <IcOir />
            </button>
            <span>
              <span className="k-regla__de" lang="de">
                {e.de}
              </span>
              <span className="k-regla__es">{e.es}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
