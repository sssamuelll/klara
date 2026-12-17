# Klara en tres idiomas, plan 2: el mapa de alemán A1

**Issue:** #207 · **Spec:** `docs/superpowers/specs/2026-10-09-klara-tres-idiomas-design.md` (§3.3, §6.2, §7) · **Pantallas:** `docs/design/tres-idiomas/pantallas.html`

**Objetivo:** que la línea de alemán de Hoy traiga una lección cada día durante todo el A1, sin ningún LLM en vivo. La spec pedía una unidad de seis lecciones; este plan la amplía a ocho unidades, porque la línea se quedaría sin lecciones en una semana.

## Qué cambia respecto a la spec

1. **Dos tipos de ítem nuevos.** `de:patron` (una regla con su banco de frases con hueco, faceta `aplicar`) y `de:frase` (una frase entera, facetas `armar` y `oir`). Con solo sustantivos y casos no se llega a decir nada.
2. **Tres dinámicas nuevas** además de `articulo`: `regla` presenta una regla con su tabla, `hueco` la ejercita y `ordenar` arma una frase con fichas, desde el español o desde el audio.
3. **Un modo nuevo, `tantear`.** El sustantivo nuevo se pregunta antes de enseñarse (#141, pretest). Deja evidencia con su propio modo, nunca mueve FSRS y no se repite al fallar. Lo permite la migración `20261217_0025`.
4. **Una sola plantilla, `aleman`,** en lugar de `sustantivos` y `caso`: tantea, presenta, practica mezclado y prueba mezclado.
5. **`emparejar` junta sustantivo y significado,** no sustantivo y artículo: con tres artículos para cinco sustantivos, la pareja sería ambigua. El artículo va escrito en la ficha.
6. **FSRS sin pasos de aprendizaje en las facetas.** Los de 1 y 10 minutos no significan nada en una app de una sesión al día: devolvían la lección de ayer entera y llenaban el tope.
7. **`CAP_REPASOS` sube de 25 a 40.** Un repaso de alemán cuesta unos 8 s, así que 40 son unos 6 minutos, y la lección otros 9.
8. **Los títulos de las lecciones van en alemán** y la bajada en español, como en el mapa de japonés.

## El contrato de `articulo`

La tabla y el reparto por dimensión son los de §3.3. Falta un caso en la spec: puede que ninguna dimensión quede registrada como fallo aunque la respuesta esté mal.

- Lo correcto es un nominativo y eliges un artículo de un solo caso (*den Kaffee ist heiß*): falla la regla de ese caso, que se aplicó donde no iba.
- Ninguna dimensión se puede saber (*der* por *die*): falla la faceta que la actividad preguntaba.

Una respuesta equivocada deja siempre al menos un fallo.

## Contenido

`backend/src/klara/mapas/de/`: `mapa.json`, `sustantivos.json`, `casos.json`, `patrones.json` y `frases.json`.

| Unidad | Lecciones |
|---|---|
| der, die, das | familia, café, casa, día y ciudad, Akkusativ, Dativ |
| Ich bin neu hier | sein, haben, presente, preguntas con W, preguntas de sí o no |
| Einkaufen und bestellen | ein, einen, kein, möchten, números y precios |
| Termine und Ämter | la hora, am/um/im, können y müssen, verbos separables, el verbo en segundo lugar |
| Unterwegs | zu/nach/in, dónde, pedir indicaciones, es gibt, medios de transporte |
| Alltag | posesivos, cambio de vocal, frecuencia, mich/dich, mir/dir |
| Gestern | war/hatte, Perfekt regular, participios fuertes, Perfekt con sein, participios sin ge- |
| Arbeit | und/aber/denn, weil, wollen/sollen/dürfen, seit + presente, gern/lieber |

Reglas que el cargador y los tests exigen:

- Cada frase con hueco tiene exactamente un `___`, y la opción correcta no está entre las otras.
- El regente de cada frase en acusativo o dativo está en la tabla cerrada de `casos.json`.
- Cada género coincide con `gender_lexicon`. Lo comprueba el conversor del contenido contra una exportación de la tabla, no un test: la tabla vive en la base, no en el repo.
- Los sustantivos débiles (Herr, Name, Kollege…) solo aparecen en nominativo.
- La primera palabra de una frase para armar va como iría en medio de la oración, para que la mayúscula no diga dónde empieza.
- Todo el mapa se genera lección por lección con lo que un aprendiz habría visto hasta ahí.

## Orden

- [ ] Backend: facetas, modelo, dinámicas, plantilla, generadores, cargador, migración y FSRS sin pasos.
- [ ] Frontend: `articulo`, `regla`, `hueco`, `ordenar`, el modo `tantear` y las etiquetas de los ítems.
- [ ] Contenido de la unidad 1, revisado.
- [ ] PR, merge y deploy.
- [ ] Unidades 2 a 8, revisadas.
- [ ] `/mapa/:idioma` y Biblioteca por idioma (§5.2 y §5.3).
