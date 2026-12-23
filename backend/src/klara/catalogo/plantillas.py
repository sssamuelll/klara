"""Plantillas de lección (spec §2.1, §6): convierten los ítems de una lección en
actividades. Cada plantilla comprueba todo lo que practica; el cargador lo
verifica igual."""

from collections.abc import Callable

from klara.catalogo.facetas import tipo_de
from klara.catalogo.modelo import Actividad

# Cinco parejas es lo que cabe en el tablero de un teléfono pequeño.
PAREJAS = 5


def _a(dinamica: str, modo: str, items, faceta: str) -> Actividad:
    return Actividad(dinamica=dinamica, modo=modo, items=tuple(items), faceta=faceta)


def kana(items: tuple[str, ...], mezcla: tuple[str, ...] = ()) -> tuple[Actividad, ...]:
    """Una fila de kana (spec §6.1): presentar y practicar el trazo de cada uno,
    elegir (reconocer y oír), el tablero, y la prueba."""
    acts: list[Actividad] = []
    for k in items:
        acts.append(_a("trazo", "presentar", [k], "escribir"))
        acts.append(_a("trazo", "practicar", [k], "escribir"))
    acts += [_a("eleccion", "practicar", [k], "reconocer") for k in items]
    acts += [_a("eleccion", "practicar", [k], "oir") for k in reversed(items)]
    if len(items) > 1:
        acts.append(_a("emparejar", "practicar", items, "reconocer"))
    acts += [_a("trazo", "comprobar", [k], "escribir") for k in items]
    acts += [_a("eleccion", "comprobar", [k], "reconocer") for k in reversed(items)]
    acts += [_a("eleccion", "comprobar", [k], "oir") for k in items]
    return tuple(acts)


# El tipo de un ítem de alemán → la dinámica y la faceta con que se practica y se prueba.
_ALEMAN = {
    "de:sustantivo": ("articulo", "genero"),
    "de:caso": ("articulo", "aplicar"),
    "de:patron": ("hueco", "aplicar"),
    "de:frase": ("ordenar", "armar"),
}


def _usar(item: str, modo: str) -> Actividad:
    dinamica, faceta = _ALEMAN[tipo_de(item)]
    return _a(dinamica, modo, [item], faceta)


def intercalar(*grupos: list[Actividad]) -> list[Actividad]:
    """Mezcla los grupos repartiendo cada uno a lo largo de la tanda (#141): ni
    bloques de lo mismo ni un grupo entero para el final."""
    con_lugar = [
        ((k + 0.5) / len(g), n, k, a) for n, g in enumerate(grupos) for k, a in enumerate(g)
    ]
    return [a for *_, a in sorted(con_lugar, key=lambda x: x[:3])]


def aleman(items: tuple[str, ...], mezcla: tuple[str, ...] = ()) -> tuple[Actividad, ...]:
    """Una lección de alemán: lo nuevo (los sustantivos se tantean antes de
    enseñarlos), la práctica mezclada y la prueba mezclada. La prueba va en dos
    tandas para que oír una frase, que la regala, nunca vaya antes de armarla."""
    sustantivos = [i for i in items if tipo_de(i) == "de:sustantivo"]
    reglas = [i for i in items if tipo_de(i) in ("de:caso", "de:patron")]
    frases = [i for i in items if tipo_de(i) == "de:frase"]

    acts = [_usar(s, "tantear") for s in sustantivos]
    for n in range(0, len(sustantivos), PAREJAS):
        grupo = sustantivos[n : n + PAREJAS]
        if len(grupo) > 1:
            acts.append(_a("emparejar", "practicar", grupo, "reconocer"))
    for r in reglas:
        acts += [_a("regla", "presentar", [r], "aplicar"), *[_usar(r, "practicar")] * 2]
    acts += [_a("ordenar", "presentar", [f], "armar") for f in frases]

    acts += intercalar(
        [_usar(f, "practicar") for f in frases],
        [_usar(s, "practicar") for s in sustantivos],
        [_usar(r, "practicar") for r in reglas],
    )
    acts += intercalar(
        [_usar(s, "comprobar") for s in sustantivos],
        [_usar(f, "comprobar") for f in frases],
        [_usar(r, "comprobar") for r in reglas],
    )
    acts += intercalar(
        [_a("eleccion", "comprobar", [s], "reconocer") for s in sustantivos],
        [_a("ordenar", "comprobar", [f], "oir") for f in frases],
        [_usar(r, "comprobar") for r in reglas],
        [_usar(i, "comprobar") for i in mezcla],
    )
    return tuple(acts)


def contraste(items: tuple[str, ...], mezcla: tuple[str, ...] = ()) -> tuple[Actividad, ...]:
    """Un contraste de sonidos (spec §6.3): se enseña, se practica oyendo y
    diciendo, mezclado, y se prueba igual."""

    def oir(item: str, modo: str) -> Actividad:
        return _a("par-minimo", modo, [item], "oir")

    def decir(item: str, modo: str) -> Actividad:
        return _a("sombra", modo, [item], "pronunciar")

    acts: list[Actividad] = []
    for i in items:
        acts.append(oir(i, "presentar"))
        acts += intercalar([oir(i, "practicar")] * 6, [decir(i, "practicar")] * 3)
        acts += intercalar([oir(i, "comprobar")] * 4, [decir(i, "comprobar")] * 2)
    for i in mezcla:
        acts += [oir(i, "comprobar"), decir(i, "comprobar")]
    return tuple(acts)


PLANTILLAS: dict[str, Callable[..., tuple[Actividad, ...]]] = {
    "kana": kana,
    "aleman": aleman,
    "contraste": contraste,
}
