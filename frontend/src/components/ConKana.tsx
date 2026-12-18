import { partirKana } from "../lib/dinamicas/trazo";

/** Español con algún kana dentro («la fila de か»): cada tramo de kana lleva su `lang="ja"`. */
export default function ConKana({ texto }: { texto: string }) {
  return (
    <>
      {partirKana(texto).map((p, i) =>
        p.ja ? (
          <span key={i} lang="ja">
            {p.texto}
          </span>
        ) : (
          p.texto
        ),
      )}
    </>
  );
}
