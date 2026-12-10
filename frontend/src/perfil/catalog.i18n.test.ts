import { describe, expect, it } from "vitest";
import de from "../locales/de/common.json";
import en from "../locales/en/common.json";
import es from "../locales/es/common.json";
import fr from "../locales/fr/common.json";
import ja from "../locales/ja/common.json";
import pt from "../locales/pt/common.json";
import { OB_PREGUNTAS } from "./catalog";

// views.tsx arma estas claves desde el catálogo, donde tsc no llega
// (ver qk() allí). Este test es el que las comprueba.
const locales = { es, en, de, fr, ja, pt };
const lookup = (dict: unknown, key: string): unknown =>
  key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict);

describe("claves del cuestionario del Perfil", () => {
  it.each(Object.entries(locales))("%s tiene todo lo que pide el catálogo", (_lang, dict) => {
    const faltan: string[] = [];
    for (const q of OB_PREGUNTAS) {
      const base = `perfil.aprendizaje.q.${q.id}`;
      const claves = [`perfil.aprendizaje.bloque.${q.b}`, `${base}.label`, ...q.ops.map((_, n) => `${base}.op.${n}`)];
      if (q.whisper) claves.push(`${base}.whisper`);
      for (const k of claves) if (typeof lookup(dict, k) !== "string") faltan.push(k);
    }
    expect(faltan).toEqual([]);
  });
});
