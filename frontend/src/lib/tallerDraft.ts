// Ciclo de vida del texto del taller (spec §5). El borrador vive en storage,
// no en React: es lo que hace que sobreviva a un 401 (client.ts:106 desmonta
// la pantalla), una recarga o un cierre accidental. `storage` se inyecta
// (`window.localStorage` en producción) para poder probar sin jsdom.

import type { TallerCard } from "./tallerParse";

const DRAFT_KEY = "taller.draft";
const BATCH_KEY = "taller.batch";
const DEFAULT_MAX_PASTE_CHARS = 100_000;

export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function saveDraft(text: string, storage: DraftStorage): void {
  if (text === "") storage.removeItem(DRAFT_KEY);
  else storage.setItem(DRAFT_KEY, text);
}

export function loadDraft(storage: DraftStorage): string {
  return storage.getItem(DRAFT_KEY) ?? "";
}

/** A save without an answer yet: what it sent, and the id by which the server recognises it. */
export interface Batch {
  id: string;
  cards: TallerCard[];
  tags: string[];
}

export function saveBatch(batch: Batch | null, storage: DraftStorage): void {
  if (batch === null) storage.removeItem(BATCH_KEY);
  else storage.setItem(BATCH_KEY, JSON.stringify(batch));
}

/** It outlives the screen like the text does, but only counts while the desk still holds the cards that it sent. */
export function loadBatch(cards: TallerCard[], storage: DraftStorage): Batch | null {
  const batch = JSON.parse(storage.getItem(BATCH_KEY) ?? "null") as Batch | null;
  return batch && JSON.stringify(batch.cards) === JSON.stringify(cards) ? batch : null;
}

export interface TruncateResult {
  text: string;
  droppedLines: number;
}

export function truncatePaste(
  text: string,
  maxChars: number = DEFAULT_MAX_PASTE_CHARS
): TruncateResult {
  if (text.length <= maxChars) return { text, droppedLines: 0 };

  const lines = text.split("\n");
  const kept: string[] = [];
  let length = 0;
  for (const line of lines) {
    const nextLength = kept.length === 0 ? line.length : length + 1 + line.length;
    if (nextLength > maxChars) break;
    kept.push(line);
    length = nextLength;
  }

  if (kept.length === 0) {
    // La primera línea sola ya excede el tope: cortar la partiría a mitad de
    // línea, que la regla prohíbe. Se deja intacta y que la valide el parser.
    return { text, droppedLines: 0 };
  }

  return { text: kept.join("\n"), droppedLines: lines.length - kept.length };
}
