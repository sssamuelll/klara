"""El catálogo como datos (spec §2.1): mapas, unidades, lecciones, actividades e
inventarios. Aquí solo hay forma; la validación cruzada vive en `cargar.py`."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

# `tantear` pregunta lo que todavía no se ha enseñado (#141). Se registra aparte y
# no mueve FSRS.
Modo = Literal["tantear", "presentar", "practicar", "comprobar"]


class _Estricto(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Actividad(_Estricto):
    dinamica: str
    modo: Modo
    items: tuple[str, ...] = Field(min_length=1)
    faceta: str


class Leccion(_Estricto):
    id: str = Field(pattern=r"^[a-z0-9-]+$")
    titulo: str
    bajada: str
    plantilla: str | None = None
    items: tuple[str, ...] = ()
    # Ítems de lecciones anteriores que esta prueba vuelve a preguntar, mezclados con los suyos.
    mezcla: tuple[str, ...] = ()
    actividades: tuple[Actividad, ...] = ()


class Sabes(_Estricto):
    vista: Literal["tabla", "lista"]
    filas: tuple[tuple[str | None, ...], ...] | None = None


class Unidad(_Estricto):
    id: str = Field(pattern=r"^[a-z0-9-]+$")
    titulo: str
    nivel: str
    puedo: tuple[str, ...] = Field(min_length=1)
    sabes: Sabes
    lecciones: tuple[Leccion, ...] = Field(min_length=1)


class Mapa(_Estricto):
    idioma: str
    escala: tuple[str, ...] = Field(min_length=1)
    unidades: tuple[Unidad, ...] = Field(min_length=1)


class Kana(_Estricto):
    kana: str = Field(min_length=1, max_length=1)
    romaji: str
    # Lo que suena. お y を suenan igual: `oír` nunca los pone juntos.
    sonido: str
    confusiones: tuple[str, ...] = ()
    trazos: tuple[str, ...] = ()
    audio: str = Field(pattern=r"^[a-z0-9_-]+\.mp3$")
    mnemotecnia: str


class InventarioKana(_Estricto):
    fuente: str
    kana: tuple[Kana, ...]


# --- Alemán (plan 2026-12-17) ---

Genero = Literal["m", "f", "n"]
CasoGramatical = Literal["nominativo", "acusativo", "dativo"]

ARTICULOS: dict[str, dict[str, str]] = {
    "nominativo": {"m": "der", "f": "die", "n": "das"},
    "acusativo": {"m": "den", "f": "die", "n": "das"},
    "dativo": {"m": "dem", "f": "der", "n": "dem"},
}

HUECO = "___"


def _un_hueco(texto: str) -> str:
    if texto.count(HUECO) != 1:
        raise ValueError(f"«{texto}» necesita exactamente un {HUECO}")
    return texto


ConHueco = Annotated[str, AfterValidator(_un_hueco)]


def fichas(frase: str) -> list[str]:
    """Las palabras de una frase, sin puntuación: las fichas de `ordenar`."""
    return re.findall(r"[^\s.,;:!?¿¡«»„“”…]+", frase)


def mayuscula(texto: str) -> str:
    return texto[:1].upper() + texto[1:]


class FraseConArticulo(_Estricto):
    de: ConHueco  # el hueco es el artículo
    es: str
    caso: CasoGramatical = "nominativo"
    # La palabra que pide el caso. En nominativo no hay.
    rige: str | None = None


class Sustantivo(_Estricto):
    palabra: str
    genero: Genero
    # Cruzado con `gender_lexicon` al preparar el contenido (spec §7).
    genero_fuente: Literal["oracle"]
    es: str  # con su artículo: «la mesa»
    nota: str | None = None
    frases: tuple[FraseConArticulo, ...] = Field(min_length=1)


class Ejemplo(_Estricto):
    de: str
    es: str


class Regla(_Estricto):
    """Lo que `regla` presenta: una explicación corta, su tabla y frases de ejemplo."""

    id: str = Field(pattern=r"^[a-z0-9-]+$")
    titulo: str
    explica: str
    tabla: tuple[tuple[str, ...], ...] = ()
    ejemplos: tuple[Ejemplo, ...] = Field(min_length=1)


class Caso(Regla):
    id: Literal["acusativo", "dativo"]
    # La tabla cerrada de rección (spec §6.2): fuera de ella no hay frases.
    regentes: tuple[str, ...] = Field(min_length=1)


class Hueco(_Estricto):
    de: ConHueco
    es: str
    respuesta: str
    otras: tuple[str, ...] = Field(min_length=1, max_length=4)
    porque: str | None = None


class Patron(Regla):
    # Cinco por lección (dos, una y dos) y otra distinta en cada repaso.
    huecos: tuple[Hueco, ...] = Field(min_length=6)


class Frase(_Estricto):
    id: str = Field(pattern=r"^[a-z0-9-]+$")
    # La primera palabra va como iría en medio de la oración: la mayúscula diría dónde empieza.
    de: str
    es: str
    # Fichas que sobran. Ninguna puede dar otra frase correcta.
    extras: tuple[str, ...] = ()
    # Otros órdenes igual de correctos, con las mismas palabras.
    tambien: tuple[str, ...] = ()
    nota: str | None = None


class InventarioSustantivos(_Estricto):
    sustantivos: tuple[Sustantivo, ...]


class InventarioCasos(_Estricto):
    casos: tuple[Caso, ...]


class InventarioPatrones(_Estricto):
    patrones: tuple[Patron, ...]


class InventarioFrases(_Estricto):
    frases: tuple[Frase, ...]


# --- Inglés (plan 2026-12-23) ---


class LadoContraste(_Estricto):
    fonema: str  # IPA, como lo devuelve Azure
    como: str  # cómo se articula, en español


class PalabraSonora(_Estricto):
    texto: str
    audio: str = Field(pattern=r"^[a-z0-9_-]+\.mp3$")


class Contraste(_Estricto):
    id: str  # los dos fonemas unidos con guion; la clave es en:contraste:<id>
    titulo: str  # "ship / sheep"
    explica: str
    lados: tuple[LadoContraste, LadoContraste]
    # Seis pares: seis preguntas de práctica, cuatro de prueba y otras para el repaso.
    # En cada par, el orden es el de `lados`.
    pares: tuple[tuple[PalabraSonora, PalabraSonora], ...] = Field(min_length=6)


class InventarioContrastes(_Estricto):
    contrastes: tuple[Contraste, ...]


Item = Kana | Sustantivo | Caso | Patron | Frase | Contraste


def etiqueta(item: Item) -> str:
    """Cómo se nombra un ítem en pantalla."""
    match item:
        case Kana():
            return item.kana
        case Sustantivo():
            return f"{ARTICULOS['nominativo'][item.genero]} {item.palabra}"
        case Frase():
            return mayuscula(item.de)
        case _:
            return item.titulo


@dataclass(frozen=True)
class LeccionCompleta:
    id: str  # "ja/hiragana/ka"
    idioma: str
    unidad: str
    leccion: Leccion  # con `actividades` ya expandidas


@dataclass(frozen=True)
class Catalogo:
    raiz: Path
    mapas: dict[str, Mapa]
    items: dict[str, Item]
    # En el orden de los mapas: la siguiente lección es la primera sin terminar.
    lecciones: dict[str, LeccionCompleta]

    def lecciones_de(self, idioma: str) -> list[LeccionCompleta]:
        return [lec for lec in self.lecciones.values() if lec.idioma == idioma]

    def audio_path(self, idioma: str, archivo: str) -> Path:
        return self.raiz / idioma / "audio" / archivo
