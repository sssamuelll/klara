"""El detalle de un mapa (spec 2026-10-09 §5.3): el estado de cada lección, el
«estás aquí» en la escala y lo que sabes de cada ítem."""

from datetime import UTC, datetime

from klara.catalogo.cargar import cargar_catalogo
from klara.models import LessonRun
from klara.services.mapa import detalle, niveles_de_facetas
from tests.ayudas import usuario_por_email
from tests.test_catalogo_router import EMAIL, _cabeceras
from tests.test_sesion import _faceta

EINS, ZWEI, DREI = (f"de/artikel/{x}" for x in ("eins", "zwei", "drei"))


def _estados(d) -> list[str]:
    return [lec.estado for u in d.unidades for lec in u.lecciones]


def test_la_actual_es_la_primera_sin_hacer(catalogo_mini_de):
    cat = catalogo_mini_de
    assert _estados(detalle(cat, "de", frozenset(), {})) == ["actual", "siguiente", "bloqueada"]
    assert _estados(detalle(cat, "de", frozenset({EINS}), {})) == ["hecha", "actual", "siguiente"]
    assert _estados(detalle(cat, "de", frozenset({EINS, ZWEI, DREI}), {})) == ["hecha"] * 3


def test_la_siguiente_salta_las_ya_hechas(catalogo_mini_de):
    # Si el catálogo mete una lección antes de otras ya hechas, la siguiente es la primera sin hacer.
    assert _estados(detalle(catalogo_mini_de, "de", frozenset({ZWEI}), {})) == [
        "actual",
        "hecha",
        "siguiente",
    ]


def test_la_posicion_avanza_dentro_del_nivel(catalogo_mini_de):
    # (i + p) / (n - 1), con p la fracción de lecciones hechas de ese nivel.
    cat = catalogo_mini_de
    assert detalle(cat, "de", frozenset(), {}).posicion == 0
    assert detalle(cat, "de", frozenset({EINS}), {}).posicion == round(1 / 3 / 2, 3)
    terminado = detalle(cat, "de", frozenset({EINS, ZWEI, DREI}), {})
    assert terminado.posicion == 0.5
    assert terminado.nivel == "A1"


def test_la_posicion_con_el_mapa_aleman_real():
    # A1 son varias unidades: p cuenta las lecciones de todo el nivel, no las de la unidad.
    cat = cargar_catalogo()
    nivel_de = {u.id: u.nivel for u in cat.mapas["de"].unidades}
    assert sum(n == "A1" for n in nivel_de.values()) > 1
    orden = [lec.id for lec in cat.lecciones_de("de")]
    n_a1 = sum(nivel_de[lec.unidad] == "A1" for lec in cat.lecciones_de("de"))
    casi = detalle(cat, "de", frozenset(orden[: n_a1 - 1]), {})
    assert (casi.nivel, casi.posicion) == ("A1", round((n_a1 - 1) / n_a1 / 2, 3))
    a2 = detalle(cat, "de", frozenset(orden[:n_a1]), {})
    assert (a2.nivel, a2.posicion) == ("A2", 0.5)


def test_lo_que_sabes_por_faceta(catalogo_mini_de):
    cat = catalogo_mini_de
    niveles = {("de:sustantivo:Tisch", "genero"): 2, ("de:sustantivo:Tisch", "reconocer"): 1}
    [u] = detalle(cat, "de", frozenset(), niveles).unidades
    tisch = next(s for s in u.sabes if s.item == "de:sustantivo:Tisch")
    assert tisch.etiqueta == "der Tisch"
    assert tisch.genero == "m"
    assert [(f.faceta, f.nivel) for f in tisch.facetas] == [("reconocer", 1), ("genero", 2)]
    frase = next(s for s in u.sabes if s.item == "de:frase:wo-ist-der-tisch")
    assert frase.genero is None
    assert [(f.faceta, f.nivel) for f in frase.facetas] == [("armar", 0), ("oir", 0)]
    # Una vez cada ítem, en el orden de las lecciones; la mezcla no repite.
    assert [s.item for s in u.sabes][:3] == [
        "de:sustantivo:Tisch",
        "de:sustantivo:Frau",
        "de:sustantivo:Kind",
    ]
    assert len({s.item for s in u.sabes}) == len(u.sabes) == 9


def test_la_tabla_del_japones(catalogo_mini):
    [u] = detalle(catalogo_mini, "ja", frozenset(), {}).unidades
    assert u.vista == "tabla"
    assert u.filas == [
        ["ja:kana:あ", "ja:kana:い", "ja:kana:う"],
        ["ja:kana:え", "ja:kana:お", "ja:kana:を"],
    ]
    assert u.lecciones[0].leccion == "a" and u.lecciones[0].unidad == "hiragana"


async def test_get_mapa(client, seed_invite, db_session, catalogo_mini):
    h = await _cabeceras(client, seed_invite)
    assert (await client.get("/api/v1/mapas/de", headers=h)).status_code == 404
    u = await usuario_por_email(db_session, EMAIL)
    faceta = _faceta(u.id, "ja:kana:あ", "reconocer", datetime.now(UTC))
    faceta.interval_days = 30.0
    db_session.add_all(
        [
            faceta,
            LessonRun(
                user_id=u.id,
                idioma="ja",
                leccion_id="ja/hiragana/a",
                origen="hoy",
                finished_at=datetime.now(UTC),
            ),
        ]
    )
    await db_session.commit()
    m = (await client.get("/api/v1/mapas/ja", headers=h)).json()
    assert m["escala"] == ["かな", "N5"]
    assert [lec["estado"] for lec in m["unidades"][0]["lecciones"]] == ["hecha", "actual"]
    a = next(s for s in m["unidades"][0]["sabes"] if s["item"] == "ja:kana:あ")
    assert {"faceta": "reconocer", "nivel": 2} in a["facetas"]


async def test_sabida_desde_21_dias(client, seed_invite, db_session, catalogo_mini):
    await _cabeceras(client, seed_invite)
    u = await usuario_por_email(db_session, EMAIL)
    ahora = datetime.now(UTC)
    for faceta, dias in (("reconocer", 21.0), ("oir", 20.9)):
        f = _faceta(u.id, "ja:kana:あ", faceta, ahora)
        f.interval_days = dias
        db_session.add(f)
    await db_session.commit()
    assert await niveles_de_facetas(db_session, u.id, "ja") == {
        ("ja:kana:あ", "reconocer"): 2,
        ("ja:kana:あ", "oir"): 1,
    }
    assert await niveles_de_facetas(db_session, u.id, "de") == {}
