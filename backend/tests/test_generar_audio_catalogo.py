"""El generador de audio (spec §7). Lo que habla con Azure se prueba corriéndolo
(tarea 7); aquí, qué se genera y con qué SSML."""

from klara.catalogo.cargar import RAIZ_MAPAS
from klara.pronunciation.schemas import (
    PhonemeScore,
    PronunciationScores,
    ScoreResponse,
    WordScore,
)
from klara.scripts.generar_audio_catalogo import entradas, pendientes, puntaje, ssml

KANA = [{"texto": "あ", "audio": "a.mp3"}, {"texto": "い", "audio": "i.mp3"}]


def test_pendientes_son_los_que_no_tienen_archivo(tmp_path):
    (tmp_path / "a.mp3").write_bytes(b"ID3")
    assert [k["texto"] for k in pendientes(KANA, tmp_path, solo=None, forzar=False)] == ["い"]


def test_un_mp3_vacio_no_cuenta_como_hecho(tmp_path):
    (tmp_path / "a.mp3").write_bytes(b"")  # lo que deja un corte a medias
    (tmp_path / "i.mp3").write_bytes(b"ID3")
    assert [k["texto"] for k in pendientes(KANA, tmp_path, solo=None, forzar=False)] == ["あ"]


def test_forzar_los_regenera_todos(tmp_path):
    (tmp_path / "a.mp3").write_bytes(b"ID3")
    assert [k["texto"] for k in pendientes(KANA, tmp_path, solo=None, forzar=True)] == ["あ", "い"]


def test_solo_los_pedidos_aunque_existan(tmp_path):
    (tmp_path / "a.mp3").write_bytes(b"ID3")
    assert [k["texto"] for k in pendientes(KANA, tmp_path, solo={"あ"}, forzar=False)] == ["あ"]


def test_ssml_con_la_voz_y_el_idioma():
    s = ssml("あ", "ja", lento=False)
    assert 'xml:lang="ja-JP"' in s
    assert '<voice name="ja-JP-NanamiNeural">あ</voice>' in s
    assert "<prosody" not in s


def test_ssml_lento():
    assert '<prosody rate="-25%">あ</prosody>' in ssml("あ", "ja", lento=True)


def _respuesta(*fonemas: tuple[str, float]) -> ScoreResponse:
    return ScoreResponse(
        recognized_text="ship",
        reference_text="ship",
        language="en-US",
        scores=PronunciationScores(accuracy=95, fluency=95, completeness=100, pronunciation=95),
        words=[
            WordScore(
                word="ship",
                accuracy_score=95,
                error_type="None",
                phonemes=[PhonemeScore(phoneme=f, accuracy_score=p) for f, p in fonemas],
            )
        ],
    )


def test_sin_fonemas_decide_el_puntaje_de_la_palabra():
    assert puntaje(_respuesta(("ʃ", 10)), [])[0] == 95


def test_con_fonemas_decide_el_peor_de_los_suyos():
    r = _respuesta(("ʃ", 90), ("ɪ", 72), ("p", 5))
    assert puntaje(r, ["ʃ", "ɪ"])[0] == 72


def test_un_fonema_ausente_o_repetido_no_pasa():
    assert puntaje(_respuesta(("ʃ", 90)), ["ɪ"])[0] == 0
    assert puntaje(_respuesta(("ɪ", 90), ("ɪ", 95)), ["ɪ"])[0] == 0


def test_una_palabra_de_dos_contrastes_es_una_entrada_con_sus_dos_fonemas():
    todas = entradas("en", RAIZ_MAPAS / "en")
    ship = [e for e in todas if e["texto"] == "ship"]
    assert len(ship) == 1
    assert ship[0]["fonemas"] == ["ɪ", "ʃ"]
