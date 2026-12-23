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
