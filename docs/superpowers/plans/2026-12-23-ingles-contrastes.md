# Inglés: los 8 contrastes. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Klara enseña los 8 contrastes de sonidos del inglés americano que el español no tiene: oírlos (`par-minimo`) y decirlos (`sombra`).

**Architecture:** Un tipo de ítem nuevo, `en:contraste`, entra al catálogo como los demás: modelo, inventario, plantilla y generadores en `klara/catalogo/`, y dos componentes en `frontend/src/dinamicas/` con su lógica pura en `lib/dinamicas/`. Las palabras llevan un mp3 del catálogo; decirlas lo puntúa Azure con `useMicScorer`, por el fonema del contraste.

**Tech Stack:** FastAPI + pydantic, React + TypeScript + vitest, Azure Speech.

**Spec:** `docs/superpowers/specs/2026-10-09-klara-tres-idiomas-design.md` (§3.2, §3.3, §6.3, §7)

## Global Constraints

- Inglés americano (`en-US`). Contenido del catálogo en español; las palabras en inglés dentro de la prosa van entre `*asteriscos*`.
- `UMBRAL_FONEMA = 60`: solo cuenta el fonema objetivo; el promedio de la palabra no cuenta.
- Los fonemas van en **IPA**, no en el alfabeto de la tabla de la spec (`ih`/`iy`): `azure_client.py` y el canal en streaming ya piden `phonemeAlphabet: IPA`. El símbolo del catálogo es, letra por letra, el que devuelve Azure.
- Cadenas de interfaz nuevas en los 6 idiomas (`frontend/src/locales/*/common.json`); `npm run i18n:check` en verde.
- Ninguna dinámica conoce lecciones, Hoy ni la API de sesiones. Sin dependencias nuevas.
- Código nuevo con los nombres del módulo donde vive (`contraste`, `sombra`, `par-minimo` son claves de la spec).

## Review Focus

1. Grabar sin decir nada o con ruido (`no_speech`): no hay evidencia, se puede grabar otra vez. (Tarea 2)
2. Azure responde sin el fonema objetivo: igual que no oír nada; nunca un fallo. (Tarea 2)
3. Doble toque en una tarjeta o al detener la grabación: una sola evidencia. (Tarea 2)
4. Una pregunta de oír que se contesta sin escuchar, por descarte de lo que ya sonó: el lado siempre sale a la suerte. (Tarea 1)
5. Un par cuyas dos palabras comparten archivo, o un mp3 que falta: el servidor no arranca. (Tarea 1)

---

### Task 1: el catálogo sabe de contrastes (backend)

**Files:** Modify `backend/src/klara/catalogo/{modelo,cargar,dinamicas,plantillas,generar}.py`; Modify `backend/tests/catalogo_mini.py`; Create `backend/tests/test_catalogo_ingles.py`.

**Produces, `modelo.py`:**

```python
class LadoContraste(_Estricto):
    fonema: str                    # IPA, como lo devuelve Azure
    como: str                      # cómo se articula, en español
class PalabraSonora(_Estricto):
    texto: str
    audio: str = Field(pattern=r"^[a-z0-9_-]+\.mp3$")
class Contraste(_Estricto):
    id: str                        # "ɪ-iː"; la clave es en:contraste:ɪ-iː
    titulo: str                    # "ship / sheep"
    explica: str
    lados: tuple[LadoContraste, LadoContraste]
    # Seis pares: seis preguntas de práctica, cuatro de prueba y otras para el repaso.
    pares: tuple[tuple[PalabraSonora, PalabraSonora], ...] = Field(min_length=6)
class InventarioContrastes(_Estricto):
    contrastes: tuple[Contraste, ...]
```

`Item` suma `Contraste`; `etiqueta()` da su `titulo`.

**`cargar.py`:** `_inventario_en(dir_, errores)` lee `contrastes.json` y se registra en `INVENTARIOS["en"]`. Errores (mensajes con prefijo `en/contrastes.json: <id>`): id repetido; las dos palabras de un par iguales; los dos lados con el mismo fonema; una palabra repetida dentro del contraste; falta el audio de una palabra; una misma palabra con dos archivos distintos o un archivo con dos palabras (en todo el inventario).

**`dinamicas.py`:** `par-minimo`: modos presentar/practicar/comprobar, `{"en:contraste": {"oir"}}`, `ms_lento=8_000`, segundos 25/6/6. `sombra`: modos practicar/comprobar, `{"en:contraste": {"pronunciar"}}`, `ms_lento=15_000`, segundos 12/12. `DINAMICA_DE_REPASO`: oir → `par-minimo`, pronunciar → `sombra`.

**`plantillas.py`:** `contraste(items, mezcla=())`, registrada como `"contraste"`. Por ítem: 1 `par-minimo` presentar; práctica de 6 `par-minimo` y 3 `sombra` con `intercalar`; prueba de 4 `par-minimo` y 2 `sombra` con `intercalar`; al final, por cada ítem de `mezcla`, un `par-minimo` y una `sombra` en comprobar.

**`generar.py`:** contenido que consume la Tarea 2 (`audio` es la ruta de `_audio("en", …)`):

```python
# par-minimo, presentar
{"item", "titulo", "explica", "lados": [{"fonema", "como", "palabra", "audio"}, ×2]}   # el primer par
# par-minimo, practicar y comprobar
{"item", "faceta": "oir", "par": [{"palabra", "fonema", "audio"}, ×2], "correcta": 0 | 1}
# sombra
{"item", "faceta": "pronunciar", "palabra", "audio", "fonema", "como"}
```

El orden de `par` es siempre el del catálogo (cada sonido en su sitio). `par-minimo` no repite par (`_sin_usar`, clave `"par:ship"`) y escoge el lado a la suerte: si la palabra no pudiera repetirse, la respuesta se deduciría. `sombra` no repite palabra (clave `"sombra:ship"`).

- [ ] Tests primero: la plantilla (conteos 1/6/3/4/2, prueba después de la práctica, nada practicado sin comprobar); cada forma de contenido; en una lección las 6 primeras preguntas de oír son pares distintos y las 5 de decir, palabras distintas; `correcta` sale 0 y 1 con semillas distintas; cada error del cargador; `minutos` del plan.
- [ ] `escribir_ingles_mini(raiz, datos=None)` e `ingles_mini()` en `catalogo_mini.py`, con el patrón del alemán.
- [ ] Implementar; `uv run pytest tests/test_catalogo_ingles.py tests/test_catalogo_cargar.py tests/test_catalogo_generar.py tests/test_catalogo_facetas.py -q`, `uv run ruff check src tests`, `uv run ruff format --check src tests`.

### Task 2: `par-minimo` y `sombra` en pantalla (frontend)

**Files:** Create `frontend/src/dinamicas/{ParMinimo,Sombra}.tsx`, `frontend/src/lib/dinamicas/{parMinimo,sombra}.ts` y sus `.test.ts`; Modify `dinamicas/registro.ts`, `dinamicas/piezas.tsx`, `lib/mapaView.ts` y su test, `routes/Mapa.tsx`, los 6 `locales/*/common.json`, y si hace falta `styles/sistema.css` con su entrada en `docs/design/klara-sistema/{CONTRATO.md,hoja.html}`.

**Consumes:** los tres contenidos de la Tarea 1; `useMicScorer(texto, "en")`; `Opciones`; `Correccion`, `Prosa`, `IcOir`.

**Produces:**

```ts
// lib/dinamicas/parMinimo.ts
export function evaluarPar(c: ContenidoPar, elegida: 0 | 1, pistas: number, ms: number): Evidencia; // detalle { sono, elegida } en palabras
// lib/dinamicas/sombra.ts
export const UMBRAL_FONEMA = 60;
/** El puntaje del fonema objetivo, o null si Azure no lo devolvió. */
export function puntajeFonema(words: WordScore[], fonema: string): number | null;
export function evaluarSombra(c: ContenidoSombra, words: WordScore[], ms: number): Evidencia | null; // detalle { palabra, fonema, puntos }
```

- `ParMinimo` en presentar: título, explicación (`Prosa` con `lang="en"`; `Prosa` gana una prop `lang`, por defecto `"de"`), y por lado un botón de oír, la palabra (`lang="en"`), el fonema entre barras y `como`. Nada suena solo.
- `ParMinimo` en práctica y prueba: suena sola al entrar; redondo grande para repetir (no es pista) y «Más lento» (`reproducir(…, { lento: true })`, suma una pista); las dos palabras en `Opciones`. Al fallar, una `Correccion` con lo que sonó y su fonema.
- `Sombra`: la palabra, su fonema, suena sola al entrar y se puede repetir; redondo `k-rbtn--rec` que graba y detiene. `ms` es el tiempo hasta empezar a grabar. Con resultado: el puntaje del sonido y, si no pasa, `como`. `no_speech`, un fonema ausente o un error de red: aviso y se puede grabar otra vez, sin evidencia. Una sola evidencia por actividad. No se graba dentro de `ENTRADA_MIN_MS` de entrar.
- `tipoDe("en:contraste:…")` da `"contraste"`; `mapa.leyenda.contraste` en los 6 idiomas. La fila va sin numeral y con `lang={idioma}`.
- [ ] Tests primero (vitest): `evaluarPar` bien, mal y con pista; `puntajeFonema` con el fonema presente, ausente y repetido (gana el peor); `evaluarSombra` en 59, 60 y sin fonema (null).
- [ ] Implementar; `npm run typecheck && npm run i18n:check && npx vitest run && npm run build`.

### Task 3: contenido y audio

**Files:** Create `backend/src/klara/mapas/en/{mapa,contrastes}.json`, `backend/src/klara/mapas/en/audio/*.mp3`, `backend/tests/test_mapa_ingles.py`; Modify `backend/src/klara/scripts/generar_audio_catalogo.py` y su test.

- El generador gana `--idioma ja|en`. En inglés valida el **fonema objetivo** (≥ 70), que además tiene que aparecer una sola vez en la palabra.
- Fuera los heterónimos (*live*, *use*, *close*): una palabra suelta que se puede leer de dos maneras no tiene un audio seguro.
- [ ] `test_mapa_ingles.py`: 8 lecciones en el orden de la spec, una por contraste; cada audio pesa más de 1000 bytes y es MP3; ningún heterónimo.
- [ ] Recorrido real en el navegador, a 390×844 y 360×640, de una lección entera.
