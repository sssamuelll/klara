"""Los contrastes del inglés en el catálogo (plan 2026-12-23): inventario,
plantilla y generadores. Todo contra el catálogo de juguete de
`tests/catalogo_mini.py`."""

import random
from collections import Counter

import pytest

from klara.catalogo.cargar import CatalogoInvalido, cargar_catalogo
from klara.catalogo.dinamicas import DINAMICA_DE_REPASO, DINAMICAS
from klara.catalogo.generar import Contexto, generar
from klara.catalogo.modelo import Actividad, etiqueta
from klara.services.sesion import Plan, minutos
from tests.catalogo_mini import escribir_ingles_mini, ingles_mini

SHIP, SIP = "en:contraste:ɪ-iː", "en:contraste:s-z"
UNO, DOS = "en/sounds/i-corta", "en/sounds/sip-zip"


@pytest.fixture
def cat(tmp_path):
    return cargar_catalogo(escribir_ingles_mini(tmp_path / "mapas"))


def _ctx(semilla: int = 1) -> Contexto:
    return Contexto(rng=random.Random(semilla), conocidos=frozenset({SHIP, SIP}))


def _act(dinamica, modo, faceta, item=SHIP) -> Actividad:
    return Actividad(dinamica=dinamica, modo=modo, items=(item,), faceta=faceta)


def test_carga_el_contraste(cat):
    assert etiqueta(cat.items[SHIP]) == "ship / sheep"
    assert [lec.id for lec in cat.lecciones_de("en")] == [UNO, DOS]


def test_cada_faceta_tiene_su_repaso():
    assert DINAMICA_DE_REPASO[("en:contraste", "oir")] == "par-minimo"
    assert DINAMICA_DE_REPASO[("en:contraste", "pronunciar")] == "sombra"
    assert DINAMICAS["par-minimo"].ms_lento == 8_000
    assert DINAMICAS["sombra"].ms_lento == 15_000


# --- la plantilla ---


def _cuenta(acts, item=SHIP) -> Counter:
    return Counter((a.modo, a.dinamica, a.faceta) for a in acts if a.items == (item,))


def test_la_plantilla(cat):
    acts = cat.lecciones[UNO].leccion.actividades
    assert _cuenta(acts) == {
        ("presentar", "par-minimo", "oir"): 1,
        ("practicar", "par-minimo", "oir"): 6,
        ("practicar", "sombra", "pronunciar"): 3,
        ("comprobar", "par-minimo", "oir"): 4,
        ("comprobar", "sombra", "pronunciar"): 2,
    }
    modos = [a.modo for a in acts]
    assert modos == ["presentar"] + ["practicar"] * 9 + ["comprobar"] * 6
    # Intercaladas: ni las tres de decir al final ni todas juntas.
    assert [a.dinamica for a in acts[1:4]] == ["par-minimo", "sombra", "par-minimo"]
    practicado = {(a.items[0], a.faceta) for a in acts if a.modo == "practicar"}
    assert practicado <= {(a.items[0], a.faceta) for a in acts if a.modo == "comprobar"}


def test_la_mezcla_va_al_final(cat):
    acts = cat.lecciones[DOS].leccion.actividades
    assert [(a.modo, a.dinamica, a.items[0], a.faceta) for a in acts[-2:]] == [
        ("comprobar", "par-minimo", SHIP, "oir"),
        ("comprobar", "sombra", SHIP, "pronunciar"),
    ]
    assert _cuenta(acts) == {
        ("comprobar", "par-minimo", "oir"): 1,
        ("comprobar", "sombra", "pronunciar"): 1,
    }


def test_los_minutos(cat):
    def plan(leccion):
        return Plan(idioma="en", repasos=(), leccion=cat.lecciones[leccion])

    assert minutos(plan(UNO)) == 3  # 25 + 6x6 + 3x12 + 4x6 + 2x12 = 145 s
    assert minutos(plan(DOS)) == 3  # y 18 s de mezcla


# --- el contenido ---


def test_presentar_ensena_el_primer_par(cat):
    c = generar(cat, _act("par-minimo", "presentar", "oir"), _ctx())
    assert c == {
        "item": SHIP,
        "titulo": "ship / sheep",
        "explica": cat.items[SHIP].explica,
        "lados": [
            {
                "fonema": "ɪ",
                "como": "Así se dice /ɪ/.",
                "palabra": "ship",
                "audio": "/audio/en/ship.mp3",
            },
            {
                "fonema": "i",
                "como": "Así se dice /i/.",
                "palabra": "sheep",
                "audio": "/audio/en/sheep.mp3",
            },
        ],
    }


@pytest.mark.parametrize("modo", ["practicar", "comprobar"])
def test_oir_un_par_en_el_orden_del_catalogo(cat, modo):
    correctas = set()
    for semilla in range(20):
        c = generar(cat, _act("par-minimo", modo, "oir"), _ctx(semilla))
        assert set(c) == {"item", "faceta", "par", "correcta"}
        assert (c["item"], c["faceta"]) == (SHIP, "oir")
        assert [lado["fonema"] for lado in c["par"]] == ["ɪ", "i"]
        palabras = [lado["palabra"] for lado in c["par"]]
        assert palabras in [[a.texto, b.texto] for a, b in cat.items[SHIP].pares]
        assert [lado["audio"] for lado in c["par"]] == [f"/audio/en/{p}.mp3" for p in palabras]
        correctas.add(c["correcta"])
    assert correctas == {0, 1}


def test_sombra(cat):
    fonemas = set()
    for semilla in range(20):
        c = generar(cat, _act("sombra", "practicar", "pronunciar"), _ctx(semilla))
        lado = next(
            n for par in cat.items[SHIP].pares for n, p in enumerate(par) if p.texto == c["palabra"]
        )
        assert c == {
            "item": SHIP,
            "faceta": "pronunciar",
            "palabra": c["palabra"],
            "audio": f"/audio/en/{c['palabra']}.mp3",
            "fonema": cat.items[SHIP].lados[lado].fonema,
            "como": cat.items[SHIP].lados[lado].como,
        }
        fonemas.add(c["fonema"])
    assert fonemas == {"ɪ", "i"}


def test_en_una_leccion_no_se_repite_lo_que_se_dice_y_se_oyen_todos_los_pares(cat):
    for semilla in range(20):
        ctx = _ctx(semilla)
        pares, dichas = [], []
        for a in cat.lecciones[UNO].leccion.actividades:
            if a.modo == "presentar":
                continue
            c = generar(cat, a, ctx)
            if a.dinamica == "par-minimo":
                pares.append(c["par"][0]["palabra"])
            else:
                dichas.append(c["palabra"])
        assert len(pares) == 10
        assert len(set(pares[:6])) == 6
        assert len(set(dichas)) == len(dichas) == 5


def test_que_suene_una_palabra_no_dice_cual_sonara_despues(cat):
    # Con el par ya usado, vuelve a salir cualquiera de los dos lados: hay que escuchar.
    repetidas = {True: 0, False: 0}
    for semilla in range(60):
        ctx = _ctx(semilla)
        sono: dict[str, int] = {}
        for _ in range(12):
            c = generar(cat, _act("par-minimo", "comprobar", "oir"), ctx)
            par = c["par"][0]["palabra"]
            if par in sono:
                repetidas[sono[par] == c["correcta"]] += 1
            sono[par] = c["correcta"]
    assert 0.35 < repetidas[True] / sum(repetidas.values()) < 0.65


def test_oir_una_palabra_no_gasta_decirla(cat):
    ctx = _ctx()
    for _ in range(12):
        generar(cat, _act("par-minimo", "comprobar", "oir"), ctx)
    dichas = {
        generar(cat, _act("sombra", "comprobar", "pronunciar"), ctx)["palabra"] for _ in range(12)
    }
    assert len(dichas) == 12


# --- lo que no cuadra ---


def _errores(tmp_path, cambiar) -> list[str]:
    datos = ingles_mini()
    cambiar(datos["contrastes"])
    with pytest.raises(CatalogoInvalido) as e:
        cargar_catalogo(escribir_ingles_mini(tmp_path / "mapas", datos))
    return e.value.errores


def _palabra(c, contraste=0, par=0, lado=0) -> dict:
    return c[contraste]["pares"][par][lado]


@pytest.mark.parametrize(
    ("cambiar", "esperado"),
    [
        (lambda c: c.append(c[0]), "ɪ-iː repetido"),
        (
            lambda c: _palabra(c, lado=1).update(texto="ship", audio="ship.mp3"),
            "ɪ-iː: el par «ship» repite la palabra",
        ),
        (lambda c: c[0]["lados"][1].update(fonema="ɪ"), "ɪ-iː: los dos lados suenan /ɪ/"),
        (
            lambda c: _palabra(c, par=1).update(texto="ship", audio="ship.mp3"),
            "ɪ-iː: «ship» está dos veces",
        ),
        (
            lambda c: _palabra(c, contraste=1).update(audio="ship.mp3"),
            "s-z: el archivo ship.mp3 es de «ship» y de «sip»",
        ),
        (
            lambda c: _palabra(c, contraste=1).update(texto="ship"),
            "s-z: «ship» tiene dos archivos",
        ),
        (lambda c: c[0].update(pares=c[0]["pares"][:5]), "contrastes.json"),
    ],
)
def test_lo_que_no_cuadra_no_arranca(tmp_path, cambiar, esperado):
    errores = _errores(tmp_path, cambiar)
    assert any(e.startswith("en/contrastes.json: ") and esperado in e for e in errores), errores


def test_falta_el_audio_de_una_palabra(tmp_path):
    raiz = escribir_ingles_mini(tmp_path / "mapas")
    (raiz / "en" / "audio" / "sheep.mp3").unlink()
    with pytest.raises(CatalogoInvalido) as e:
        cargar_catalogo(raiz)
    assert e.value.errores == ["en/contrastes.json: ɪ-iː: falta el audio sheep.mp3"]
