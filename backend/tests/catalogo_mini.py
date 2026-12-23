"""Un catálogo japonés de juguete en disco: seis kana en dos lecciones.

Incluye お y を, que suenan igual («o»), para probar que `oír` nunca los pone
juntos. Los trazos son rectas: aquí no se evalúa la escritura."""

from __future__ import annotations

import copy
import json
from pathlib import Path


def _k(kana: str, romaji: str, *, sonido: str | None = None, confusiones=(), trazos=2) -> dict:
    return {
        "kana": kana,
        "romaji": romaji,
        "sonido": sonido or romaji,
        "confusiones": list(confusiones),
        "trazos": [f"M{10 + 10 * i},20 L{20 + 10 * i},90" for i in range(trazos)],
        "audio": f"{romaji}.mp3",
        "mnemotecnia": f"Suena «{sonido or romaji}».",
    }


KANA_MINI: list[dict] = [
    _k("あ", "a", confusiones=["お"], trazos=3),
    _k("い", "i"),
    _k("う", "u"),
    _k("え", "e"),
    _k("お", "o", confusiones=["あ"], trazos=3),
    _k("を", "wo", sonido="o", confusiones=["お"], trazos=3),
]

MAPA_MINI: dict = {
    "idioma": "ja",
    "escala": ["かな", "N5"],
    "unidades": [
        {
            "id": "hiragana",
            "titulo": "Hiragana",
            "nivel": "かな",
            "puedo": ["Puedo leer, oír y escribir estos kana."],
            "sabes": {
                "vista": "tabla",
                "filas": [
                    ["ja:kana:あ", "ja:kana:い", "ja:kana:う"],
                    ["ja:kana:え", "ja:kana:お", "ja:kana:を"],
                ],
            },
            "lecciones": [
                {
                    "id": "a",
                    "titulo": "あ い う",
                    "bajada": "la fila de あ",
                    "plantilla": "kana",
                    "items": ["ja:kana:あ", "ja:kana:い", "ja:kana:う"],
                },
                {
                    "id": "e",
                    "titulo": "え お を",
                    "bajada": "え, お y を",
                    "plantilla": "kana",
                    "items": ["ja:kana:え", "ja:kana:お", "ja:kana:を"],
                },
            ],
        }
    ],
}


def mapa_mini() -> dict:
    """Una copia que el test puede cambiar sin tocar la de los demás."""
    return copy.deepcopy(MAPA_MINI)


def kana_mini() -> list[dict]:
    return copy.deepcopy(KANA_MINI)


def escribir_catalogo_mini(
    raiz: Path,
    *,
    kana: list[dict] | None = None,
    mapa: dict | None = None,
    sin_audio: tuple[str, ...] = (),
) -> Path:
    ja = raiz / "ja"
    (ja / "audio").mkdir(parents=True, exist_ok=True)
    kana = KANA_MINI if kana is None else kana
    for k in kana:
        if k["audio"] not in sin_audio:
            (ja / "audio" / k["audio"]).write_bytes(b"ID3")
    (ja / "kana.json").write_text(
        json.dumps({"fuente": "prueba", "kana": kana}, ensure_ascii=False), encoding="utf-8"
    )
    (ja / "mapa.json").write_text(
        json.dumps(MAPA_MINI if mapa is None else mapa, ensure_ascii=False), encoding="utf-8"
    )
    return raiz


# --- Alemán de juguete: cuatro sustantivos, los dos casos, una regla y tres frases ---


def _s(palabra: str, genero: str, es: str, *frases: tuple, nota: str | None = None) -> dict:
    return {
        "palabra": palabra,
        "genero": genero,
        "genero_fuente": "oracle",
        "es": es,
        "nota": nota,
        "frases": [
            {"de": de, "es": trad, "caso": caso, "rige": rige} for de, trad, caso, rige in frases
        ],
    }


SUSTANTIVOS_MINI: list[dict] = [
    _s(
        "Tisch",
        "m",
        "la mesa",
        ("___ Tisch ist neu.", "La mesa es nueva.", "nominativo", None),
        ("Wo ist ___ Tisch?", "¿Dónde está la mesa?", "nominativo", None),
        ("Ich kaufe ___ Tisch.", "Compro la mesa.", "acusativo", "kaufen"),
        ("Ich suche ___ Tisch.", "Busco la mesa.", "acusativo", "suchen"),
    ),
    _s(
        "Frau",
        "f",
        "la mujer",
        ("___ Frau wohnt hier.", "La mujer vive aquí.", "nominativo", None),
        ("Ich sehe ___ Frau.", "Veo a la mujer.", "acusativo", "sehen"),
        ("Ich helfe ___ Frau.", "Ayudo a la mujer.", "dativo", "helfen"),
    ),
    _s(
        "Kind",
        "n",
        "el niño",
        ("___ Kind schläft.", "El niño duerme.", "nominativo", None),
        ("Ich spiele mit ___ Kind.", "Juego con el niño.", "dativo", "mit"),
        nota="Kind es neutro aunque hables de una niña.",
    ),
    _s(
        "Kaffee",
        "m",
        "el café",
        ("___ Kaffee ist heiß.", "El café está caliente.", "nominativo", None),
        ("Ich trinke ___ Kaffee.", "Tomo el café.", "acusativo", "trinken"),
    ),
]

CASOS_MINI: list[dict] = [
    {
        "id": "acusativo",
        "titulo": "Akkusativ: der → den",
        "explica": "Solo cambia el masculino.",
        "tabla": [["der", "den"], ["die", "die"], ["das", "das"]],
        "ejemplos": [{"de": "Ich sehe den Tisch.", "es": "Veo la mesa."}],
        "regentes": ["für", "kaufen", "suchen", "sehen", "trinken"],
    },
    {
        "id": "dativo",
        "titulo": "Dativ: dem, der",
        "explica": "Cambian los tres.",
        "tabla": [["der", "dem"], ["die", "der"], ["das", "dem"]],
        "ejemplos": [{"de": "Ich helfe der Frau.", "es": "Ayudo a la mujer."}],
        "regentes": ["mit", "helfen"],
    },
]


def _h(de: str, es: str, respuesta: str, *otras: str) -> dict:
    return {"de": de, "es": es, "respuesta": respuesta, "otras": list(otras), "porque": None}


PATRONES_MINI: list[dict] = [
    {
        "id": "sein",
        "titulo": "sein: ser y estar",
        "explica": "Un solo verbo para ser y estar.",
        "tabla": [["ich", "bin"], ["du", "bist"], ["er, sie, es", "ist"]],
        "ejemplos": [{"de": "Ich bin müde.", "es": "Estoy cansado."}],
        "huecos": [
            _h("Ich ___ müde.", "Estoy cansado.", "bin", "bist", "ist"),
            _h("Du ___ hier.", "Estás aquí.", "bist", "bin", "ist"),
            _h("Er ___ da.", "Él está ahí.", "ist", "bin", "bist"),
            _h("Sie ___ nett.", "Ella es simpática.", "ist", "bin", "bist"),
            _h("Das ___ gut.", "Eso es bueno.", "ist", "bin", "bist"),
            _h("___ du müde?", "¿Estás cansado?", "bist", "bin", "ist"),
        ],
    }
]

FRASES_MINI: list[dict] = [
    {
        "id": "heute-arbeite-ich",
        "de": "heute arbeite ich nicht.",
        "es": "Hoy no trabajo.",
        "extras": ["arbeitet"],
        "tambien": ["ich arbeite heute nicht."],
        "nota": "El verbo va en segundo lugar.",
    },
    {
        "id": "wo-ist-der-tisch",
        "de": "wo ist der Tisch?",
        "es": "¿Dónde está la mesa?",
        "extras": ["die"],
    },
    {
        "id": "anna-ist-hier",
        "de": "Anna ist hier.",
        "es": "Anna está aquí.",
        "extras": ["bin"],
    },
]


def _lec(id_: str, titulo: str, *items: str, mezcla: tuple[str, ...] = ()) -> dict:
    return {
        "id": id_,
        "titulo": titulo,
        "bajada": "prueba",
        "plantilla": "aleman",
        "items": list(items),
        "mezcla": list(mezcla),
    }


MAPA_DE_MINI: dict = {
    "idioma": "de",
    "escala": ["A1", "A2", "B1"],
    "unidades": [
        {
            "id": "artikel",
            "titulo": "der, die, das",
            "nivel": "A1",
            "puedo": ["Puedo decir el artículo de estos sustantivos."],
            "sabes": {"vista": "lista"},
            "lecciones": [
                _lec(
                    "eins",
                    "Das Haus",
                    "de:sustantivo:Tisch",
                    "de:sustantivo:Frau",
                    "de:sustantivo:Kind",
                    "de:frase:wo-ist-der-tisch",
                    "de:frase:anna-ist-hier",
                ),
                _lec("zwei", "Akkusativ", "de:caso:acusativo", "de:sustantivo:Kaffee"),
                _lec(
                    "drei",
                    "sein",
                    "de:patron:sein",
                    "de:frase:heute-arbeite-ich",
                    mezcla=("de:sustantivo:Tisch", "de:caso:acusativo"),
                ),
            ],
        }
    ],
}


def aleman_mini() -> dict[str, list | dict]:
    """Los cinco archivos del alemán de juguete, para que un test cambie lo suyo."""
    return copy.deepcopy(
        {
            "sustantivos": SUSTANTIVOS_MINI,
            "casos": CASOS_MINI,
            "patrones": PATRONES_MINI,
            "frases": FRASES_MINI,
            "mapa": MAPA_DE_MINI,
        }
    )


def escribir_aleman_mini(raiz: Path, datos: dict | None = None) -> Path:
    datos = datos or aleman_mini()
    de = raiz / "de"
    de.mkdir(parents=True, exist_ok=True)
    for nombre in ("sustantivos", "casos", "patrones", "frases"):
        (de / f"{nombre}.json").write_text(
            json.dumps({nombre: datos[nombre]}, ensure_ascii=False), encoding="utf-8"
        )
    (de / "mapa.json").write_text(json.dumps(datos["mapa"], ensure_ascii=False), encoding="utf-8")
    return raiz


# --- Inglés de juguete: dos contrastes de seis pares y dos lecciones ---


def _par(a: str, b: str) -> list[dict]:
    return [{"texto": p, "audio": f"{p}.mp3"} for p in (a, b)]


def _contraste(id_: str, titulo: str, fonemas: tuple[str, str], pares: str) -> dict:
    return {
        "id": id_,
        "titulo": titulo,
        "explica": f"El español tiene un solo sonido donde *{titulo}* tiene dos.",
        "lados": [{"fonema": f, "como": f"Así se dice /{f}/."} for f in fonemas],
        "pares": [_par(*p.split("/")) for p in pares.split()],
    }


CONTRASTES_MINI: list[dict] = [
    _contraste(
        "ɪ-iː",
        "ship / sheep",
        ("ɪ", "i"),
        "ship/sheep sit/seat bit/beat fill/feel rich/reach live/leave",
    ),
    _contraste(
        "s-z",
        "sip / zip",
        ("s", "z"),
        "sip/zip sue/zoo ice/eyes price/prize bus/buzz face/phase",
    ),
]

MAPA_EN_MINI: dict = {
    "idioma": "en",
    "escala": ["B2", "C1"],
    "unidades": [
        {
            "id": "sounds",
            "titulo": "Sounds",
            "nivel": "B2",
            "puedo": ["Puedo oír y decir estos sonidos."],
            "sabes": {"vista": "lista"},
            "lecciones": [
                {
                    "id": "i-corta",
                    "titulo": "ship / sheep",
                    "bajada": "prueba",
                    "plantilla": "contraste",
                    "items": ["en:contraste:ɪ-iː"],
                },
                {
                    "id": "sip-zip",
                    "titulo": "sip / zip",
                    "bajada": "prueba",
                    "plantilla": "contraste",
                    "items": ["en:contraste:s-z"],
                    "mezcla": ["en:contraste:ɪ-iː"],
                },
            ],
        }
    ],
}


def ingles_mini() -> dict[str, list | dict]:
    """Los dos archivos del inglés de juguete, para que un test cambie lo suyo."""
    return copy.deepcopy({"contrastes": CONTRASTES_MINI, "mapa": MAPA_EN_MINI})


def escribir_ingles_mini(raiz: Path, datos: dict | None = None) -> Path:
    datos = datos or ingles_mini()
    en = raiz / "en"
    (en / "audio").mkdir(parents=True, exist_ok=True)
    for c in datos["contrastes"]:
        for par in c["pares"]:
            for palabra in par:
                (en / "audio" / palabra["audio"]).write_bytes(b"ID3")
    (en / "contrastes.json").write_text(
        json.dumps({"contrastes": datos["contrastes"]}, ensure_ascii=False), encoding="utf-8"
    )
    (en / "mapa.json").write_text(json.dumps(datos["mapa"], ensure_ascii=False), encoding="utf-8")
    return raiz
