"""El contenido de cada actividad, generado del catálogo (spec §3.1). Las
lecciones y los repasos usan los mismos generadores, así nunca se separan.

Los distractores salen solo de lo que ya se presentó (`Contexto.conocidos`): una
opción que nunca viste no enseña nada."""

from __future__ import annotations

import random
from collections.abc import Callable
from dataclasses import dataclass, field

from klara.catalogo.facetas import partes, tipo_de
from klara.catalogo.modelo import (
    ARTICULOS,
    HUECO,
    Actividad,
    Catalogo,
    Contraste,
    Frase,
    FraseConArticulo,
    Hueco,
    Kana,
    PalabraSonora,
    Patron,
    Regla,
    Sustantivo,
    etiqueta,
    fichas,
    mayuscula,
)

TABLERO_SEGUNDOS = 45


@dataclass(frozen=True)
class Contexto:
    rng: random.Random
    conocidos: frozenset[str]
    # Las frases y palabras que ya salieron en esta sesión: la misma dos veces se contesta
    # de memoria.
    usadas: set[str] = field(default_factory=set)


def _audio(idioma: str, archivo: str) -> str:
    """Ruta bajo la API; el frontend le antepone apiBase()."""
    return f"/audio/{idioma}/{archivo}"


def _kana(cat: Catalogo, item: str) -> Kana:
    return cat.items[item]


def _distractores(cat: Catalogo, item: str, ctx: Contexto, n: int = 3) -> list[str]:
    """Primero las confusiones que ya viste, después lo demás que ya viste; nunca
    un kana que suene igual (お/を)."""
    k = _kana(cat, item)

    def vale(otro: str) -> bool:
        return otro != item and otro in ctx.conocidos and _kana(cat, otro).sonido != k.sonido

    primero = [f"ja:kana:{c}" for c in k.confusiones if vale(f"ja:kana:{c}")]
    resto = sorted(
        o for o in ctx.conocidos if o.startswith("ja:kana:") and vale(o) and o not in primero
    )
    ctx.rng.shuffle(resto)
    return (primero + resto)[:n]


def _significado(cat: Catalogo, item: str, ctx: Contexto) -> dict:
    """La palabra alemana va sin artículo: con él, la pregunta regalaría el género."""
    s: Sustantivo = cat.items[item]
    otros = sorted(
        o
        for o in ctx.conocidos
        if tipo_de(o) == "de:sustantivo" and o != item and cat.items[o].es != s.es
    )
    ctx.rng.shuffle(otros)
    opciones = [item, *otros[:3]]
    ctx.rng.shuffle(opciones)
    return {
        "item": item,
        "faceta": "reconocer",
        "pregunta": {"texto": s.palabra, "lang": "de", "audio": None},
        "opciones": [{"item": o, "texto": cat.items[o].es, "lang": None} for o in opciones],
        "correcta": item,
    }


def eleccion(cat: Catalogo, act: Actividad, ctx: Contexto) -> dict:
    item = act.items[0]
    if tipo_de(item) == "de:sustantivo":
        return _significado(cat, item, ctx)
    k = _kana(cat, item)
    opciones = [item, *_distractores(cat, item, ctx)]
    ctx.rng.shuffle(opciones)
    if act.faceta == "reconocer":
        return {
            "item": item,
            "faceta": "reconocer",
            "pregunta": {"texto": k.kana, "lang": "ja", "audio": None},
            "opciones": [
                {"item": o, "texto": _kana(cat, o).romaji, "lang": None} for o in opciones
            ],
            "correcta": item,
        }
    return {
        "item": item,
        "faceta": "oir",
        "pregunta": {"texto": None, "lang": "ja", "audio": _audio("ja", k.audio)},
        "opciones": [{"item": o, "texto": _kana(cat, o).kana, "lang": "ja"} for o in opciones],
        "correcta": item,
    }


def trazo(cat: Catalogo, act: Actividad, ctx: Contexto) -> dict:
    item = act.items[0]
    k = _kana(cat, item)
    return {
        "item": item,
        "kana": k.kana,
        "romaji": k.romaji,
        "audio": _audio("ja", k.audio),
        "trazos": list(k.trazos),
        "mnemotecnia": k.mnemotecnia,
    }


def emparejar(cat: Catalogo, act: Actividad, ctx: Contexto) -> dict:
    def derecha(i: str) -> str:
        x = cat.items[i]
        return x.romaji if isinstance(x, Kana) else x.es

    # «der Tisch»: en el tablero el artículo se lee, no se pregunta.
    pares = [
        {"item": i, "izquierda": etiqueta(cat.items[i]), "derecha": derecha(i)} for i in act.items
    ]
    ctx.rng.shuffle(pares)
    return {
        "pares": pares,
        "segundos": TABLERO_SEGUNDOS,
        "lang_izquierda": partes(act.items[0])[0],
        "faceta": act.faceta,
    }


def _sin_usar[T](candidatas: list[T], ctx: Contexto, texto: Callable[[T], str]) -> T:
    """Una que no haya salido en esta sesión; si ya salieron todas, cualquiera."""
    frescas = [c for c in candidatas if texto(c) not in ctx.usadas] or candidatas
    elegida = ctx.rng.choice(frescas)
    ctx.usadas.add(texto(elegida))
    return elegida


_GENERO = {"m": "masculino", "f": "femenino"}


def _nota(s: Sustantivo) -> str | None:
    """La nota escrita a mano o, si el género cambia del español al alemán, el aviso."""
    if s.nota:
        return s.nota
    en_espanol = {"el": "m", "la": "f"}.get(s.es.split(" ")[0])
    if en_espanol is None or s.genero == "n" or s.genero == en_espanol:
        return None
    return f"Cambia de género: «{s.es}» es {_GENERO[en_espanol]}; *{etiqueta(s)}*, {_GENERO[s.genero]}."


def articulo(cat: Catalogo, act: Actividad, ctx: Contexto) -> dict:
    """El artículo en su frase (spec §3.3). `casos` son los que están en juego: el
    nominativo y los que ya se presentaron, y de ahí salen las opciones."""
    item = act.items[0]
    casos = [c for c in ARTICULOS if c == "nominativo" or f"de:caso:{c}" in ctx.conocidos]
    candidatas: list[tuple[str, FraseConArticulo]]
    if act.modo == "tantear":
        s = cat.items[item]
        casos = ["nominativo"]
        candidatas = [(item, FraseConArticulo(de=f"{HUECO} {s.palabra}", es=s.es))]
    elif tipo_de(item) == "de:caso":
        caso = partes(item)[2]
        candidatas = [
            (i, f)
            for i in sorted(ctx.conocidos)
            if tipo_de(i) == "de:sustantivo"
            for f in cat.items[i].frases
            if f.caso == caso
        ]
        # En acusativo solo cambia el masculino: dos de cada tres veces, uno. El resto
        # comprueba que el «den» no se le pone a todo.
        masculinos = [c for c in candidatas if cat.items[c[0]].genero == "m"]
        if caso == "acusativo" and masculinos and ctx.rng.random() < 2 / 3:
            candidatas = masculinos
    else:
        candidatas = [(item, f) for f in cat.items[item].frases if f.caso in casos]
    elegido, frase = _sin_usar(candidatas, ctx, lambda c: c[1].de)
    s = cat.items[elegido]
    antes, despues = frase.de.split(HUECO)
    return {
        "item": elegido,
        "faceta": act.faceta,
        "palabra": s.palabra,
        "significado": s.es,
        "genero": s.genero,
        "caso": frase.caso,
        "casos": casos,
        "rige": frase.rige,
        "antes": antes,
        "despues": despues,
        "es": frase.es,
        "opciones": list(dict.fromkeys(a for c in casos for a in ARTICULOS[c].values())),
        "correcta": ARTICULOS[frase.caso][s.genero],
        "nota": _nota(s),
    }


def regla(cat: Catalogo, act: Actividad, ctx: Contexto) -> dict:
    r: Regla = cat.items[act.items[0]]
    return {
        "item": act.items[0],
        "titulo": r.titulo,
        "explica": r.explica,
        "tabla": [list(fila) for fila in r.tabla],
        "ejemplos": [e.model_dump() for e in r.ejemplos],
    }


def hueco(cat: Catalogo, act: Actividad, ctx: Contexto) -> dict:
    p: Patron = cat.items[act.items[0]]
    h: Hueco = _sin_usar(list(p.huecos), ctx, lambda x: x.de)
    antes, despues = h.de.split(HUECO)
    opciones = [h.respuesta, *h.otras]
    ctx.rng.shuffle(opciones)
    return {
        "item": act.items[0],
        "faceta": act.faceta,
        "antes": antes,
        "despues": despues,
        "es": h.es,
        "opciones": opciones,
        "correcta": h.respuesta,
        "porque": h.porque,
    }


def ordenar(cat: Catalogo, act: Actividad, ctx: Contexto) -> dict:
    f: Frase = cat.items[act.items[0]]
    solucion = fichas(f.de)
    # De oído solo vale lo que suena; desde el español, cualquier orden correcto.
    otros = [fichas(t) for t in f.tambien] if act.faceta == "armar" else []
    ordenes = [solucion, *otros]
    banco = [*solucion, *f.extras]
    ctx.rng.shuffle(banco)
    while banco[: len(solucion)] in ordenes:
        ctx.rng.shuffle(banco)
    return {
        "item": act.items[0],
        "faceta": act.faceta,
        "de": mayuscula(f.de),
        "es": f.es,
        "banco": banco,
        "ordenes": ordenes,
        "nota": f.nota,
    }


def par_minimo(cat: Catalogo, act: Actividad, ctx: Contexto) -> dict:
    item = act.items[0]
    c: Contraste = cat.items[item]

    def sonido(n: int, palabra: PalabraSonora) -> dict:
        return {
            "palabra": palabra.texto,
            "fonema": c.lados[n].fonema,
            "audio": _audio("en", palabra.audio),
        }

    if act.modo == "presentar":
        return {
            "item": item,
            "titulo": c.titulo,
            "explica": c.explica,
            "lados": [{**sonido(n, p), "como": c.lados[n].como} for n, p in enumerate(c.pares[0])],
        }
    # No se repite el par, pero el lado sale siempre a la suerte: si una palabra no pudiera
    # volver a sonar, al repetirse su par la respuesta se sabría sin escuchar.
    # La clave lleva las dos palabras: «hat» abre un par en dos contrastes.
    par = _sin_usar(list(c.pares), ctx, lambda p: f"par:{p[0].texto}/{p[1].texto}")
    correcta = ctx.rng.choice((0, 1))
    # Siempre en el orden del catálogo: cada sonido en su sitio.
    return {
        "item": item,
        "faceta": act.faceta,
        "par": [sonido(n, p) for n, p in enumerate(par)],
        "correcta": correcta,
    }


def sombra(cat: Catalogo, act: Actividad, ctx: Contexto) -> dict:
    c: Contraste = cat.items[act.items[0]]
    lados = [(n, p) for par in c.pares for n, p in enumerate(par)]
    # Con clave propia: oír una palabra no gasta decirla.
    n, palabra = _sin_usar(lados, ctx, lambda x: f"sombra:{x[1].texto}")
    return {
        "item": act.items[0],
        "faceta": act.faceta,
        "palabra": palabra.texto,
        "audio": _audio("en", palabra.audio),
        "fonema": c.lados[n].fonema,
        "como": c.lados[n].como,
    }


GENERADORES: dict[str, Callable[[Catalogo, Actividad, Contexto], dict]] = {
    "eleccion": eleccion,
    "trazo": trazo,
    "emparejar": emparejar,
    "articulo": articulo,
    "regla": regla,
    "hueco": hueco,
    "ordenar": ordenar,
    "par-minimo": par_minimo,
    "sombra": sombra,
}


def generar(cat: Catalogo, act: Actividad, ctx: Contexto) -> dict:
    return GENERADORES[act.dinamica](cat, act, ctx)
