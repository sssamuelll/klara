"""El mapa de inglés de verdad: los 8 contrastes de la spec §6.3, con su audio."""

import random
from itertools import pairwise

import pytest

from klara.catalogo.cargar import cargar_catalogo
from klara.catalogo.generar import Contexto, generar
from klara.catalogo.modelo import Actividad

CONTRASTES = ("ɪ-iː", "æ-ʌ", "æ-ɑ", "b-v", "s-z", "ʃ-tʃ", "θ-t", "dʒ-j")

# Se escriben igual y se leen de dos maneras: sueltas, nadie sabe cuál va a decir la voz.
HETERONIMOS = {
    *("bass", "bow", "close", "dove", "house", "lead", "live", "lives", "minute", "read"),
    *("row", "sow", "tear", "use", "wind", "wound"),
}


def _contrastes(cat):
    return {k: v for k, v in cat.items.items() if k.startswith("en:contraste:")}


def test_una_leccion_por_contraste_en_el_orden_de_la_spec():
    cat = cargar_catalogo()
    esperado = [f"en:contraste:{c}" for c in CONTRASTES]
    assert [lec.leccion.items for lec in cat.lecciones_de("en")] == [(e,) for e in esperado]
    assert list(_contrastes(cat)) == esperado


def test_cada_leccion_vuelve_a_preguntar_el_contraste_anterior():
    lecciones = cargar_catalogo().lecciones_de("en")
    assert lecciones[0].leccion.mezcla == ()
    for antes, lec in pairwise(lecciones):
        assert lec.leccion.mezcla == antes.leccion.items


def test_cada_palabra_tiene_un_mp3_de_verdad():
    cat = cargar_catalogo()
    for c in _contrastes(cat).values():
        for palabra in (p for par in c.pares for p in par):
            datos = cat.audio_path("en", palabra.audio).read_bytes()
            assert len(datos) > 1000, palabra.texto
            sincronia = datos[0] == 0xFF and datos[1] & 0xE0 == 0xE0
            assert datos[:3] == b"ID3" or sincronia, palabra.texto


def test_ninguna_palabra_se_puede_leer_de_dos_maneras():
    for c in _contrastes(cargar_catalogo()).values():
        palabras = {p.texto.lower() for par in c.pares for p in par}
        assert not palabras & HETERONIMOS, c.id


@pytest.mark.parametrize(("repaso", "leccion"), [("æ-ʌ", "æ-ɑ"), ("ɪ-iː", "ʃ-tʃ")])
def test_el_repaso_de_un_contraste_no_gasta_pares_de_otro(repaso, leccion):
    # «hat» abre un par en dos contrastes, y «ship» también: hat / hut no es hat / hot.
    cat = cargar_catalogo()

    def oir(contraste, modo):
        items = (f"en:contraste:{contraste}",)
        return Actividad(dinamica="par-minimo", modo=modo, items=items, faceta="oir")

    for semilla in range(40):
        ctx = Contexto(rng=random.Random(semilla), conocidos=frozenset())
        generar(cat, oir(repaso, "comprobar"), ctx)
        practica = [generar(cat, oir(leccion, "practicar"), ctx)["par"] for _ in range(6)]
        assert len({tuple(lado["palabra"] for lado in par) for par in practica}) == 6


def test_la_prosa_cierra_sus_asteriscos():
    # `*ship*` va en cursiva y marcado como inglés: uno sin cerrar marcaría el resto de la frase.
    for c in _contrastes(cargar_catalogo()).values():
        for texto in (c.explica, *(lado.como for lado in c.lados)):
            assert texto.count("*") % 2 == 0, texto
