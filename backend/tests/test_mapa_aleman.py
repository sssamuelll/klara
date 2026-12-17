"""El mapa de alemán de verdad (backend/src/klara/mapas/de): lo que el cargador no
puede saber y que un error de contenido enseñaría mal."""

import re
from collections.abc import Iterator

import pytest

from klara.catalogo.cargar import cargar_catalogo
from klara.catalogo.facetas import tipo_de
from klara.catalogo.modelo import Frase, Patron, Regla, Sustantivo
from klara.services.sesion import Plan, contenido, minutos

# Ganan una -n fuera del nominativo: «den Namen», «dem Kollegen». El hueco solo
# quita el artículo, así que con ellos la frase quedaría mal escrita.
DEBILES = frozenset(
    "Bauer Buchstabe Gedanke Herr Junge Kollege Kunde Mensch Nachbar Name Neffe "
    "Patient Polizist Student Tourist".split()
)
# Con artículo definido se contraen: «zum Arzt», «beim Arzt», «im Park», «ans Meer».
CONTRAEN = re.compile(r"\b(zu|bei|von|in|an) ___", re.IGNORECASE)


@pytest.fixture(scope="module")
def cat():
    return cargar_catalogo()


def _de(cat, tipo: type) -> Iterator:
    return (x for clave, x in cat.items.items() if clave.startswith("de:") and isinstance(x, tipo))


def test_cada_item_se_ensena_una_vez(cat):
    ensenados = [i for lec in cat.lecciones_de("de") for i in lec.leccion.items]
    assert len(ensenados) == len(set(ensenados))
    assert set(ensenados) == {k for k in cat.items if k.startswith("de:")}


def test_los_sustantivos_llevan_frases_bien_escritas(cat):
    for s in _de(cat, Sustantivo):
        nominativos = [f for f in s.frases if f.caso == "nominativo"]
        assert len(nominativos) >= 2, s.palabra
        assert len(nominativos) == len(s.frases) or s.palabra not in DEBILES, s.palabra
        for f in s.frases:
            assert re.search(rf"___ {s.palabra}\b(?!-)", f.de), f.de
            assert s.genero == "f" or f.caso == "nominativo" or not CONTRAEN.search(f.de), f.de
            assert f.de[-1] in ".?!", f.de
            assert f.es[-1] in ".?!", f.es


def test_las_frases_no_dicen_donde_empiezan(cat):
    # Solo los nombres y la cortesía llevan mayúscula en medio de la oración.
    propias = {s.palabra for s in _de(cat, Sustantivo)} | {"Sie", "Ihr", "Ihre"}
    for f in _de(cat, Frase):
        primera = f.de.split()[0]
        assert primera[0].islower() or primera in propias, f.de
        assert f.de[-1] in ".?!", f.de
        assert len({f.de.rstrip(".?!"), *f.tambien}) == 1 + len(f.tambien), f.de


def test_el_aleman_va_marcado_en_la_prosa_y_solo_ahi(cat):
    for u in cat.mapas["de"].unidades:
        for texto in (
            u.titulo,
            *u.puedo,
            *(x for lec in u.lecciones for x in (lec.titulo, lec.bajada or "")),
        ):
            assert "*" not in texto, texto
    prosa = [s.nota for s in _de(cat, Sustantivo)] + [f.nota for f in _de(cat, Frase)]
    for r in _de(cat, Regla):
        assert "*" not in r.titulo, r.titulo
        prosa += [r.explica, *(celda for fila in r.tabla for celda in fila)]
        assert len({len(fila) for fila in r.tabla}) <= 1, r.titulo
    prosa += [h.porque for p in _de(cat, Patron) for h in p.huecos]
    for texto in filter(None, prosa):
        assert texto.count("*") % 2 == 0, texto


def test_los_ejemplos_no_regalan_un_hueco(cat):
    for p in _de(cat, Patron):
        ejemplos = {e.de.lower() for e in p.ejemplos}
        for h in p.huecos:
            assert h.de.replace("___", h.respuesta).lower() not in ejemplos, h.de


@pytest.mark.parametrize("semilla", range(5))
def test_el_mapa_entero_se_puede_jugar(cat, semilla):
    """Lección por lección, solo con lo que ya se vio en las anteriores."""
    vistos: frozenset[str] = frozenset()
    for lec in cat.lecciones_de("de"):
        plan = Plan(idioma="de", repasos=(), leccion=lec, vistos=vistos)
        assert 4 <= minutos(plan) <= 14, lec.id
        conocidos = vistos | set(lec.leccion.items)
        casos = {"nominativo"} | {i.split(":")[2] for i in conocidos if tipo_de(i) == "de:caso"}
        for a in contenido(cat, plan, semilla):
            c = a["contenido"]
            assert set(a["items"]) <= conocidos, lec.id
            match a["dinamica"]:
                case "articulo":
                    assert c["correcta"] in c["opciones"]
                    assert c["caso"] in casos
                    assert c["item"] in conocidos
                case "hueco":
                    assert c["correcta"] in c["opciones"]
                case "eleccion":
                    assert len(c["opciones"]) >= 3, lec.id
                    assert len({o["texto"] for o in c["opciones"]}) == len(c["opciones"]), lec.id
                case "ordenar":
                    banco = [f.lower() for f in c["banco"]]
                    assert len(banco) == len(set(banco)) or len(c["ordenes"][0]) > len(
                        set(c["ordenes"][0])
                    ), c["de"]
        vistos = conocidos
