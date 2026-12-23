"""Genera y valida el audio del catálogo (spec §7): los kana y las palabras de los
contrastes del inglés.

Usa Azure TTS con una voz nativa y guarda el mp3 en `mapas/<idioma>/audio/`. Antes de
guardarlo lo valida con el puntaje de Azure (en inglés, el del fonema que la palabra
enseña, que además tiene que aparecer una sola vez):
- si no pasa, prueba una vez más leyendo despacio;
- si tampoco pasa, igual lo guarda, pero lo lista para que Samuel lo escuche.

Un clip al que Azure no le oye voz cuenta como puntaje 0; los errores de
autenticación, cuota o región detienen la corrida. El mp3 se escribe solo cuando
Azure terminó de sintetizarlo, así que un corte no deja archivos vacíos.

Necesita AZURE_SPEECH_KEY y AZURE_SPEECH_REGION en backend/.env, y nunca las
imprime.

    uv run python -m klara.scripts.generar_audio_catalogo [--idioma en] [--solo あ,か] [--forzar]
"""

from __future__ import annotations

import argparse
import json
import sys
import tempfile
from pathlib import Path

from klara.catalogo.cargar import RAIZ_MAPAS
from klara.config import get_settings
from klara.pronunciation.schemas import ScoreResponse

VOZ = {"ja": "ja-JP-NanamiNeural", "en": "en-US-JennyNeural"}
LOCALE = {"ja": "ja-JP", "en": "en-US"}
UMBRAL = 70.0


def entradas(idioma: str, mapa_dir: Path) -> list[dict]:
    """Lo que se dice en voz alta en un idioma: texto, rótulo, archivo y los fonemas que se validan."""
    if idioma == "ja":
        kana = json.loads((mapa_dir / "kana.json").read_text(encoding="utf-8"))["kana"]
        return [
            {
                "texto": k["kana"],
                "rotulo": f"{k['kana']} ({k['romaji']})",
                "audio": k["audio"],
                "fonemas": [],
            }
            for k in kana
        ]
    contrastes = json.loads((mapa_dir / "contrastes.json").read_text(encoding="utf-8"))
    # Una palabra puede estar en varios contrastes («ship»): un archivo, todos sus fonemas.
    por_texto: dict[str, dict] = {}
    for c in contrastes["contrastes"]:
        for par in c["pares"]:
            for lado, p in zip(c["lados"], par, strict=True):
                e = por_texto.setdefault(
                    p["texto"],
                    {"texto": p["texto"], "rotulo": p["texto"], "audio": p["audio"], "fonemas": []},
                )
                if lado["fonema"] not in e["fonemas"]:
                    e["fonemas"].append(lado["fonema"])
    return list(por_texto.values())


def puntaje(resp: ScoreResponse, fonemas: list[str]) -> tuple[float, str]:
    """El puntaje que decide y, para la salida, lo que Azure oyó. Con fonemas, el peor de
    ellos; 0 si alguno no aparece exactamente una vez."""
    if not fonemas:
        return resp.scores.accuracy, ""
    oidos = [p for w in resp.words for p in w.phonemes]
    detalle = " ".join(f"{p.phoneme}:{p.accuracy_score:.0f}" for p in oidos)
    puntos = []
    for f in fonemas:
        suyos = [p.accuracy_score for p in oidos if p.phoneme == f]
        puntos.append(suyos[0] if len(suyos) == 1 else 0.0)
    return min(puntos), f" [{detalle}]"


def _tiene_audio(ruta: Path) -> bool:
    """Un archivo vacío (lo que deja un corte a medias) no cuenta como hecho."""
    return ruta.is_file() and ruta.stat().st_size > 0


def pendientes(
    todas: list[dict], audio_dir: Path, *, solo: set[str] | None, forzar: bool
) -> list[dict]:
    """Las entradas que necesitan audio: las pedidas con --solo, todas con
    --forzar, o las que no tienen archivo (o lo tienen vacío)."""
    out = []
    for k in todas:
        if solo is not None:
            if k["texto"] in solo:
                out.append(k)
        elif forzar or not _tiene_audio(audio_dir / k["audio"]):
            out.append(k)
    return out


def ssml(texto: str, idioma: str, *, lento: bool) -> str:
    cuerpo = f'<prosody rate="-25%">{texto}</prosody>' if lento else texto
    return (
        f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{LOCALE[idioma]}">'
        f'<voice name="{VOZ[idioma]}">{cuerpo}</voice></speak>'
    )


def _sintetizar(
    texto: str, idioma: str, destino: Path, formato, *, lento: bool, key: str, region: str
) -> None:
    import azure.cognitiveservices.speech as speechsdk

    cfg = speechsdk.SpeechConfig(subscription=key, region=region)
    cfg.set_speech_synthesis_output_format(formato)
    # audio_config=None deja el audio en memoria. Con AudioOutputConfig(filename=...) el SDK
    # crea el archivo (vacío) al construir el sintetizador, y un corte lo dejaría ahí.
    r = (
        speechsdk.SpeechSynthesizer(speech_config=cfg, audio_config=None)
        .speak_ssml_async(ssml(texto, idioma, lento=lento))
        .get()
    )
    if r.reason != speechsdk.ResultReason.SynthesizingAudioCompleted:
        detalle = r.cancellation_details.error_details if r.cancellation_details else ""
        raise RuntimeError(f"Azure no sintetizó {texto!r}: {r.reason} {detalle}")
    destino.write_bytes(r.audio_data)


def _puntuar(wav: Path, texto: str, idioma: str, *, key: str, region: str) -> ScoreResponse:
    from klara.pronunciation.azure_client import score_pronunciation

    return score_pronunciation(wav, texto, LOCALE[idioma], azure_key=key, azure_region=region)


def main(argv: list[str] | None = None) -> int:
    # Con la salida redirigida (un pipe) Windows usa cp1252, y ahí los kana no se pueden imprimir.
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")

    import azure.cognitiveservices.speech as speechsdk

    from klara.pronunciation.azure_client import AzureSpeechError

    p = argparse.ArgumentParser(description="Audio del catálogo con Azure, validado")
    p.add_argument("--idioma", choices=sorted(VOZ), default="ja")
    p.add_argument("--solo", help="textos separados por coma, p. ej. あ,か")
    p.add_argument("--forzar", action="store_true", help="regenera aunque el archivo exista")
    args = p.parse_args(argv)

    s = get_settings()
    if not s.azure_speech_key:
        print("Falta AZURE_SPEECH_KEY en backend/.env", file=sys.stderr)
        return 2
    claves = {"key": s.azure_speech_key, "region": s.azure_speech_region}
    formato = speechsdk.SpeechSynthesisOutputFormat

    mapa_dir = RAIZ_MAPAS / args.idioma
    audio_dir = mapa_dir / "audio"
    audio_dir.mkdir(exist_ok=True)
    solo = set(args.solo.split(",")) if args.solo else None

    escuchar: list[str] = []
    for k in pendientes(entradas(args.idioma, mapa_dir), audio_dir, solo=solo, forzar=args.forzar):
        texto, rotulo, destino = k["texto"], k["rotulo"], audio_dir / k["audio"]
        aprobado = None
        for lento in (False, True):
            with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
                wav = Path(tmp) / "prueba.wav"
                _sintetizar(
                    texto, args.idioma, wav, formato.Riff16Khz16BitMonoPcm, lento=lento, **claves
                )
                try:
                    resp = _puntuar(wav, texto, args.idioma, **claves)
                    puntos, nota = puntaje(resp, k["fonemas"])
                except AzureSpeechError as e:
                    # Sin voz que puntuar es una validación fallida (se reintenta despacio y,
                    # si tampoco, se lista); autenticación, cuota o región no se arreglan solas.
                    if not e.recoverable:
                        raise
                    puntos, nota = 0.0, f" (sin puntaje: {e})"
            print(f"{rotulo}{' despacio' if lento else ''}: {puntos:.0f}{nota}")
            if puntos >= UMBRAL:
                aprobado = lento
                break
        _sintetizar(
            texto,
            args.idioma,
            destino,
            formato.Audio24Khz48KBitRateMonoMp3,
            lento=bool(aprobado),
            **claves,
        )
        if aprobado is None:
            # Al momento, no solo al final: si la corrida se corta, la lista no se pierde.
            print(
                f"{rotulo}: Azure no lo confirmó; escúchalo → {destino.name}",
                flush=True,
            )
            escuchar.append(f"{rotulo} → {destino.name}")

    if escuchar:
        print("\nAzure no confirmó estos; escúchalos antes de dar el audio por bueno:")
        print("  " + "\n  ".join(escuchar))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
