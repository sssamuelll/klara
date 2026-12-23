import { describe, expect, it } from "vitest";
import { courseProgress, moduleRowEstado } from "./courseView";
import type { ModulePathItem } from "../api/types";

const mod = (over: Partial<ModulePathItem>): ModulePathItem =>
  ({
    id: "m1", sequence_order: 1, title: "x", cefr_level: "A1",
    can_dos: [], grammatical_focus: [],
    encountered: 0, mastered: 0, total: 10,
    gender_encountered: 0, gender_mastered: 0, gender_total: 0,
    stories_finished: 0, stories_to_complete: 5,
    completed: false, is_current: false, unlocked: false, library_available: 0,
    ...over,
  }) as ModulePathItem;

describe("courseProgress", () => {
  it("is the share of complete modules, and 0 when there are none", () => {
    expect(courseProgress([mod({ completed: true }), mod({ id: "m2", is_current: true }), mod({ id: "m3" })])).toBeCloseTo(1 / 3);
    expect(courseProgress([])).toBe(0);
  });
});

describe("moduleRowEstado", () => {
  it("mapea estados", () => {
    expect(moduleRowEstado({ completed: true, is_current: false, unlocked: true })).toBe("dominado");
    expect(moduleRowEstado({ completed: false, is_current: true, unlocked: true })).toBe("encurso");
    expect(moduleRowEstado({ completed: false, is_current: false, unlocked: true })).toBe("proximo");
    expect(moduleRowEstado({ completed: false, is_current: false, unlocked: false })).toBe("futuro");
  });
});
