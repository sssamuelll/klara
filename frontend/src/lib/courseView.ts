import type { ModulePathItem } from "../api/types";

/** The share of the course's modules that are complete, from 0 to 1. */
export const courseProgress = (modules: ModulePathItem[]): number =>
  modules.length ? modules.filter((m) => m.completed).length / modules.length : 0;

export type RowEstado = "dominado" | "encurso" | "proximo" | "futuro";

export function moduleRowEstado(
  m: Pick<ModulePathItem, "completed" | "is_current" | "unlocked">
): RowEstado {
  if (m.completed) return "dominado";
  if (m.is_current) return "encurso";
  if (m.unlocked) return "proximo";
  return "futuro";
}
