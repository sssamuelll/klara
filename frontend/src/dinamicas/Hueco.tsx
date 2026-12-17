/** `hueco` (plan 2026-12-17): una regla en una frase a la que le falta una palabra. */
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { enElHueco, evaluarHueco, type ContenidoHueco } from "../lib/dinamicas/hueco";
import Opciones from "./Opciones";
import { Correccion, FraseHueco, Prosa } from "./piezas";
import type { PropsDinamica } from "./tipos";

export default function Hueco({ contenido: c, capacidades, onResultado }: PropsDinamica<ContenidoHueco>) {
  const { t } = useTranslation();
  const [elegida, setElegida] = useState<string | null>(null);
  const correcto = enElHueco(c.antes, c.correcta);
  // Con la mayúscula que le tocaría en la frase: si el hueco la abre, la opción también.
  const opciones = useMemo(() => c.opciones.map((o) => ({ id: o, texto: enElHueco(c.antes, o), lang: "de" })), [c]);

  const elegir = useCallback(
    (opcion: string, ms: number) => {
      setElegida(opcion);
      capacidades.reproducir({ src: null, texto: `${c.antes}${correcto}${c.despues}`, idioma: "de" });
      onResultado([evaluarHueco(c, opcion, ms)]);
    },
    [c, capacidades, correcto, onResultado],
  );

  return (
    <div className="k-frase">
      <FraseHueco
        antes={c.antes}
        despues={c.despues}
        puesto={elegida === null ? null : enElHueco(c.antes, elegida)}
        correcto={correcto}
        es={c.es}
      />
      <p className="k-cap k-cap--center">{t("dinamica.hueco.completa")}</p>
      <Opciones opciones={opciones} correcta={c.correcta} onElegir={elegir} />
      <Correccion>
        {elegida !== null && elegida !== c.correcta && c.porque && (
          <p className="k-note" data-state="fix">
            <Prosa texto={c.porque} />
          </p>
        )}
      </Correccion>
    </div>
  );
}
