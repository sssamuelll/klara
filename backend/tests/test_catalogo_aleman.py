"""El alemán en el catálogo (plan 2026-12-17): inventarios, plantilla y
generadores. Todo contra el catálogo de juguete de `tests/catalogo_mini.py`."""

import random
from itertools import pairwise

import pytest

from klara.catalogo.cargar import CatalogoInvalido, cargar_catalogo
from klara.catalogo.facetas import tipo_de
from klara.catalogo.generar import Contexto, generar
from klara.catalogo.modelo import Actividad, etiqueta
from tests.catalogo_mini import aleman_mini, escribir_aleman_mini

TISCH, FRAU, KIND, KAFFEE = (f"de:sustantivo:{p}" for p in ("Tisch", "Frau", "Kind", "Kaffee"))
AC, DAT, SEIN = "de:caso:acusativo", "de:caso:dativo", "de:patron:sein"
WO = "de:frase:wo-ist-der-tisch"
HEUTE = "de:frase:heute-arbeite-ich"


def _ctx(*conocidos: str, semilla: int = 1) -> Contexto:
    return Contexto(rng=random.Random(semilla), conocidos=frozenset(conocidos))


def _act(dinamica, modo, item, faceta) -> Actividad:
    items = (item,) if isinstance(item, str) else tuple(item)
    return Actividad(dinamica=dinamica, modo=modo, items=items, faceta=faceta)


def _errores(tmp_path, cambiar) -> list[str]:
    datos = aleman_mini()
    cambiar(datos)
    with pytest.raises(CatalogoInvalido) as e:
        cargar_catalogo(escribir_aleman_mini(tmp_path / "mapas", datos))
    return e.value.errores


# --- cargar ---


def test_carga_los_cuatro_inventarios(catalogo_mini_de):
    cat = catalogo_mini_de
    assert list(cat.mapas) == ["de", "ja"]
    assert {tipo_de(k) for k in cat.items if k.startswith("de:")} == {
        "de:sustantivo",
        "de:caso",
        "de:patron",
        "de:frase",
    }
    assert [lec.id for lec in cat.lecciones_de("de")] == [
        "de/artikel/eins",
        "de/artikel/zwei",
        "de/artikel/drei",
    ]


def test_etiquetas(catalogo_mini_de):
    items = catalogo_mini_de.items
    assert etiqueta(items[TISCH]) == "der Tisch"
    assert etiqueta(items[AC]) == "Akkusativ: der → den"
    assert etiqueta(items[SEIN]) == "sein: ser y estar"
    assert etiqueta(items[HEUTE]) == "Heute arbeite ich nicht."
    assert etiqueta(items["ja:kana:あ"]) == "あ"


def _frase_de(datos, n=0) -> dict:
    return datos["sustantivos"][0]["frases"][n]


@pytest.mark.parametrize(
    ("cambiar", "esperado"),
    [
        (lambda d: _frase_de(d).update(de="Der Tisch ist neu."), "___"),
        (lambda d: _frase_de(d).update(de="___ Tisch und ___ Tisch."), "___"),
        (lambda d: _frase_de(d, 2).update(rige="helfen"), "'helfen' no rige acusativo"),
        (lambda d: _frase_de(d, 2).update(rige=None), "no rige acusativo"),
        (lambda d: _frase_de(d).update(rige="kaufen"), "nominativo no lleva regente"),
        (lambda d: d["sustantivos"].append(d["sustantivos"][0]), "Tisch repetido"),
        (lambda d: d["sustantivos"][0].update(frases=d["sustantivos"][0]["frases"][2:]), "Tisch"),
        (lambda d: d["patrones"][0]["huecos"][0].update(otras=["bin"]), "«bin»"),
        (lambda d: d["patrones"][0]["huecos"][0].update(de="Ich bin müde."), "___"),
        (lambda d: d["frases"][0].update(tambien=["ich arbeite nicht."]), "heute-arbeite-ich"),
        (lambda d: d["frases"][0].update(extras=["ich"]), "«ich»"),
        (lambda d: d["frases"][2].update(de="danke schön.", extras=[]), "menos de tres palabras"),
        (lambda d: d["casos"][0].update(id="genitivo"), "genitivo"),
    ],
)
def test_lo_que_no_cuadra_no_arranca(tmp_path, cambiar, esperado):
    assert any(esperado in e for e in _errores(tmp_path, cambiar))


def test_lo_que_se_tantea_se_comprueba(tmp_path):
    def cambiar(d):
        d["mapa"]["unidades"][0]["lecciones"].append(
            {
                "id": "x",
                "titulo": "x",
                "bajada": "x",
                "actividades": [
                    {
                        "dinamica": "articulo",
                        "modo": "tantear",
                        "items": [TISCH],
                        "faceta": "genero",
                    }
                ],
            }
        )

    assert any(
        f"practica {TISCH} × genero y no lo comprueba" in e for e in _errores(tmp_path, cambiar)
    )


# --- la plantilla ---


def _resumen(cat, leccion: str) -> list[tuple[str, str, str, str]]:
    return [
        (a.modo, a.dinamica, a.items[0], a.faceta)
        for a in cat.lecciones[leccion].leccion.actividades
    ]


def test_el_sustantivo_se_tantea_antes_que_nada(catalogo_mini_de):
    acts = _resumen(catalogo_mini_de, "de/artikel/eins")
    assert [a for a in acts if a[0] == "tantear"] == [
        ("tantear", "articulo", s, "genero") for s in (TISCH, FRAU, KIND)
    ]
    assert acts[:3] == [("tantear", "articulo", s, "genero") for s in (TISCH, FRAU, KIND)]
    assert acts[3][:2] == ("practicar", "emparejar")


def test_todo_lo_nuevo_se_comprueba(catalogo_mini_de):
    prueba = {
        (i, a.faceta)
        for a in catalogo_mini_de.lecciones["de/artikel/eins"].leccion.actividades
        if a.modo == "comprobar"
        for i in a.items
    }
    assert {(s, f) for s in (TISCH, FRAU, KIND) for f in ("genero", "reconocer")} <= prueba
    assert {(WO, "armar"), (WO, "oir")} <= prueba


def test_la_prueba_va_al_final_y_mezclada(catalogo_mini_de):
    acts = _resumen(catalogo_mini_de, "de/artikel/eins")
    modos = [a[0] for a in acts]
    primera = modos.index("comprobar")
    assert set(modos[primera:]) == {"comprobar"}
    prueba = acts[primera:]
    # Ni dos seguidas del mismo ítem ni un bloque de la misma dinámica.
    assert all(a[2] != b[2] for a, b in pairwise(prueba))
    assert any(a[1] != b[1] for a, b in pairwise(prueba[:3]))


def test_oir_una_frase_va_despues_de_armarla(catalogo_mini_de):
    prueba = [a for a in _resumen(catalogo_mini_de, "de/artikel/eins") if a[0] == "comprobar"]
    for frase in (WO, "de:frase:anna-ist-hier"):
        armar = prueba.index(("comprobar", "ordenar", frase, "armar"))
        oir = prueba.index(("comprobar", "ordenar", frase, "oir"))
        assert oir - armar > 1


def test_la_regla_se_presenta_y_se_practica_enseguida(catalogo_mini_de):
    acts = _resumen(catalogo_mini_de, "de/artikel/drei")
    assert acts[:3] == [
        ("presentar", "regla", SEIN, "aplicar"),
        ("practicar", "hueco", SEIN, "aplicar"),
        ("practicar", "hueco", SEIN, "aplicar"),
    ]
    assert acts.count(("comprobar", "hueco", SEIN, "aplicar")) == 2


def test_la_mezcla_trae_lo_viejo_solo_a_la_prueba(catalogo_mini_de):
    acts = _resumen(catalogo_mini_de, "de/artikel/drei")
    assert [a for a in acts if a[2] == TISCH] == [("comprobar", "articulo", TISCH, "genero")]
    assert [a for a in acts if a[2] == AC] == [("comprobar", "articulo", AC, "aplicar")]


# --- articulo ---


def test_articulo_en_nominativo(catalogo_mini_de):
    c = generar(catalogo_mini_de, _act("articulo", "practicar", TISCH, "genero"), _ctx(TISCH, FRAU))
    assert c["item"] == TISCH
    assert (c["genero"], c["caso"], c["casos"]) == ("m", "nominativo", ["nominativo"])
    assert c["opciones"] == ["der", "die", "das"]
    assert c["correcta"] == "der"
    assert c["antes"] + "der" + c["despues"] in ("der Tisch ist neu.", "Wo ist der Tisch?")
    assert c["rige"] is None


def test_articulo_usa_solo_los_casos_que_ya_viste(catalogo_mini_de):
    act = _act("articulo", "comprobar", TISCH, "genero")
    vistos = {
        (c["caso"], c["correcta"], tuple(c["opciones"]))
        for s in range(30)
        for c in [generar(catalogo_mini_de, act, _ctx(TISCH, AC, semilla=s))]
    }
    opciones = ("der", "die", "das", "den")
    assert vistos == {("nominativo", "der", opciones), ("acusativo", "den", opciones)}


def test_tantear_no_da_ninguna_pista_del_genero(catalogo_mini_de):
    c = generar(
        catalogo_mini_de, _act("articulo", "tantear", TISCH, "genero"), _ctx(TISCH, AC, DAT)
    )
    assert (c["antes"], c["despues"], c["es"]) == ("", " Tisch", "la mesa")
    assert c["opciones"] == ["der", "die", "das"]
    assert c["correcta"] == "der"


def test_la_nota_avisa_cuando_el_genero_cambia(catalogo_mini_de):
    def nota(item):
        return generar(catalogo_mini_de, _act("articulo", "tantear", item, "genero"), _ctx(item))[
            "nota"
        ]

    assert "la mesa" in nota(TISCH)
    assert "der Tisch" in nota(TISCH)
    assert nota(FRAU) is None  # la mujer, die Frau: no hay nada que avisar
    assert nota(KIND).startswith("Kind es neutro")  # la escrita a mano manda


def test_un_caso_se_practica_con_sustantivos_que_ya_viste(catalogo_mini_de):
    act = _act("articulo", "practicar", DAT, "aplicar")
    for s in range(20):
        c = generar(catalogo_mini_de, act, _ctx(TISCH, FRAU, DAT, semilla=s))
        # Tisch no tiene frase en dativo y Kind no se ha visto.
        assert (c["item"], c["caso"], c["rige"]) == (FRAU, "dativo", "helfen")
        assert c["correcta"] == "der"
        assert c["faceta"] == "aplicar"
        assert c["opciones"] == ["der", "die", "das", "dem"]


def test_el_acusativo_se_practica_sobre_todo_con_masculinos(catalogo_mini_de):
    act = _act("articulo", "practicar", AC, "aplicar")
    items = [
        generar(catalogo_mini_de, act, _ctx(TISCH, FRAU, KAFFEE, AC, semilla=s))["item"]
        for s in range(60)
    ]
    masculinos = sum(1 for i in items if i != FRAU)
    assert 30 < masculinos < 60  # los más, pero no todos


def test_no_repite_la_frase_en_la_misma_sesion(catalogo_mini_de):
    ctx = _ctx(SEIN)
    act = _act("hueco", "comprobar", SEIN, "aplicar")
    frases = [generar(catalogo_mini_de, act, ctx) for _ in range(6)]
    assert len({(f["antes"], f["despues"]) for f in frases}) == 6
    generar(catalogo_mini_de, act, ctx)  # y cuando se acaban, vuelve a empezar


# --- las demás ---


def test_hueco(catalogo_mini_de):
    c = generar(catalogo_mini_de, _act("hueco", "practicar", SEIN, "aplicar"), _ctx(SEIN))
    assert c["item"] == SEIN
    assert c["faceta"] == "aplicar"
    assert sorted(c["opciones"]) == ["bin", "bist", "ist"]
    assert c["correcta"] in c["opciones"]
    assert c["es"]


def test_regla(catalogo_mini_de):
    c = generar(catalogo_mini_de, _act("regla", "presentar", AC, "aplicar"), _ctx(AC))
    assert c["titulo"] == "Akkusativ: der → den"
    assert c["tabla"][0] == ["der", "den"]
    assert c["ejemplos"] == [{"de": "Ich sehe den Tisch.", "es": "Veo la mesa."}]


def test_ordenar_para_armar(catalogo_mini_de):
    for s in range(20):
        c = generar(
            catalogo_mini_de,
            _act("ordenar", "comprobar", HEUTE, "armar"),
            _ctx(HEUTE, semilla=s),
        )
        assert c["de"] == "Heute arbeite ich nicht."
        assert sorted(c["banco"]) == sorted(["heute", "arbeite", "ich", "nicht", "arbeitet"])
        assert c["ordenes"] == [
            ["heute", "arbeite", "ich", "nicht"],
            ["ich", "arbeite", "heute", "nicht"],
        ]
        # Nunca sale ya armada.
        assert c["banco"][:4] not in c["ordenes"]


def test_ordenar_de_oido_solo_acepta_lo_que_suena(catalogo_mini_de):
    c = generar(catalogo_mini_de, _act("ordenar", "comprobar", HEUTE, "oir"), _ctx(HEUTE))
    assert c["ordenes"] == [["heute", "arbeite", "ich", "nicht"]]


def test_eleccion_del_significado_no_suelta_el_genero(catalogo_mini_de):
    c = generar(
        catalogo_mini_de,
        _act("eleccion", "comprobar", TISCH, "reconocer"),
        _ctx(TISCH, FRAU, KIND, SEIN),
    )
    assert c["pregunta"] == {"texto": "Tisch", "lang": "de", "audio": None}
    assert c["correcta"] == TISCH
    assert {o["texto"] for o in c["opciones"]} == {"la mesa", "la mujer", "el niño"}


def test_emparejar_lleva_el_articulo(catalogo_mini_de):
    c = generar(
        catalogo_mini_de,
        _act("emparejar", "practicar", (TISCH, FRAU), "reconocer"),
        _ctx(TISCH, FRAU),
    )
    assert {p["izquierda"]: p["derecha"] for p in c["pares"]} == {
        "der Tisch": "la mesa",
        "die Frau": "la mujer",
    }
    assert c["lang_izquierda"] == "de"
