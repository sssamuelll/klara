"""El detalle de un mapa (spec 2026-10-09 §5.3): el estado de cada lección, el
«estás aquí» en la escala y, por unidad, lo que sabes de cada ítem."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from klara.catalogo.facetas import FACETAS_POR_TIPO, tipo_de
from klara.catalogo.modelo import Catalogo, Sustantivo, etiqueta
from klara.models import UserFacet
from klara.schemas.catalogo import (
    FacetaSabida,
    ItemSabido,
    LeccionEnMapa,
    MapaDetalle,
    UnidadEnMapa,
)
from klara.services.sesion import siguiente_leccion

# Desde aquí una faceta cuenta como sabida: el umbral de «madura» de Anki.
SABIDA_DIAS = 21
# El orden de las rayitas de un ítem.
ORDEN_FACETAS = ("reconocer", "genero", "armar", "oir", "escribir", "aplicar", "pronunciar")


async def niveles_de_facetas(
    db: AsyncSession, user_id: UUID, idioma: str
) -> dict[tuple[str, str], int]:
    """(ítem, faceta) → 1 o 2. Sin fila, 0: no está en el diccionario."""
    filas = await db.execute(
        select(UserFacet.item_key, UserFacet.faceta, UserFacet.interval_days).where(
            UserFacet.user_id == user_id, UserFacet.idioma == idioma
        )
    )
    return {(i, f): 2 if dias >= SABIDA_DIAS else 1 for i, f, dias in filas}


def detalle(
    cat: Catalogo, idioma: str, hechas: frozenset[str], niveles: dict[tuple[str, str], int]
) -> MapaDetalle:
    mapa = cat.mapas[idioma]
    orden = [lec.id for lec in cat.lecciones_de(idioma)]
    actual = siguiente_leccion(cat, idioma, hechas)
    k_actual = orden.index(actual.id) if actual else len(orden)
    # La primera sin hacer después de la actual: las hechas no siempre van seguidas.
    k_siguiente = next((k for k in range(k_actual + 1, len(orden)) if orden[k] not in hechas), None)
    nivel_de = {u.id: u.nivel for u in mapa.unidades}

    def estado(id_: str) -> str:
        if id_ in hechas:
            return "hecha"
        k = orden.index(id_)
        return "actual" if k == k_actual else "siguiente" if k == k_siguiente else "bloqueada"

    # (i + p) / (n - 1): i, el nivel de la lección actual en la escala; p, la parte hecha
    # de ese nivel (de todas sus unidades, así no retrocede al pasar de unidad).
    nivel = nivel_de[actual.unidad] if actual else mapa.unidades[-1].nivel
    del_nivel = [lec for lec in cat.lecciones_de(idioma) if nivel_de[lec.unidad] == nivel]
    p = sum(lec.id in hechas for lec in del_nivel) / len(del_nivel)
    posicion = min(1.0, (mapa.escala.index(nivel) + p) / max(1, len(mapa.escala) - 1))

    def sabido(item: str) -> ItemSabido:
        x = cat.items[item]
        facetas = sorted(FACETAS_POR_TIPO[tipo_de(item)], key=ORDEN_FACETAS.index)
        return ItemSabido(
            item=item,
            etiqueta=etiqueta(x),
            genero=x.genero if isinstance(x, Sustantivo) else None,
            facetas=[FacetaSabida(faceta=f, nivel=niveles.get((item, f), 0)) for f in facetas],
        )

    return MapaDetalle(
        idioma=idioma,
        escala=list(mapa.escala),
        nivel=nivel,
        posicion=round(posicion, 3),
        unidades=[
            UnidadEnMapa(
                id=u.id,
                titulo=u.titulo,
                nivel=u.nivel,
                puedo=list(u.puedo),
                vista=u.sabes.vista,
                filas=[list(f) for f in u.sabes.filas] if u.sabes.filas else None,
                lecciones=[
                    LeccionEnMapa(
                        id=f"{idioma}/{u.id}/{lec.id}",
                        unidad=u.id,
                        leccion=lec.id,
                        titulo=lec.titulo,
                        bajada=lec.bajada,
                        estado=estado(f"{idioma}/{u.id}/{lec.id}"),
                    )
                    for lec in u.lecciones
                ],
                sabes=[
                    sabido(i) for i in dict.fromkeys(i for lec in u.lecciones for i in lec.items)
                ],
            )
            for u in mapa.unidades
        ],
    )
