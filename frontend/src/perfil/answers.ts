import type { LearnerProfileIn, LearnerProfileOut } from "../api/types";
import { OB_PREGUNTAS, type ObPregunta } from "./catalog";
import type { Answers, Respuesta } from "./views";

/** Whether «Otra cosa», the option that opens a text field, is among what was picked. */
export function otherPicked(q: ObPregunta, value: Respuesta | undefined): boolean {
  if (q.otra === undefined) return false;
  const other = q.ops[q.otra];
  return Array.isArray(value) ? value.includes(other) : value === other;
}

/** What goes to the server. The text of «Otra cosa» stays in memory when the option is dropped, in case it comes
 *  back, but without its option the server refuses the whole profile. */
export function answersToSave(answers: Answers): Answers {
  const out = { ...answers };
  for (const q of OB_PREGUNTAS) if (!otherPicked(q, out[q.id])) delete out[`${q.id}_otra`];
  return out;
}

/** As they travel, with the keys sorted: the database gives them back in an order of its own. */
const inOrder = (sent: object) =>
  JSON.stringify(sent, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v
  );

/** Whether what is stored is what this screen sends: the answers, or their times. */
export const sameAnswers = (a: object, b: object) => inOrder(a) === inOrder(b);

/** The reading and the facts belong to these answers, not to the ones before the last save. */
export const isFresh = (p: LearnerProfileOut) => p.derived_for_version === p.version;

/**
 * Saving replaces everything, so whoever saves again looks first at what is stored. `known` is the version that this
 * screen has read.
 *
 * - saved: it is there already. The save that seemed to fail had arrived, or the reading came once nobody was asking.
 * - tell: somebody has saved other answers since, and they are about to be lost.
 * - save: also when only the times are others. They cannot be measured again, and cost one more reading.
 */
export function afterLooking(
  stored: LearnerProfileOut | null,
  sent: LearnerProfileIn,
  known: number | undefined,
): "saved" | "tell" | "save" {
  if (!stored) return "save";
  const moved = stored.version !== known;
  const same = sameAnswers(stored.answers, sent.answers);
  if (moved && !same) return "tell";
  const done = moved || (isFresh(stored) && stored.synthesis);
  return done && same && sameAnswers(stored.timings, sent.timings) ? "saved" : "save";
}
