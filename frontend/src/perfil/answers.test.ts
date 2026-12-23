import { describe, expect, it } from "vitest";
import type { LearnerProfileOut } from "../api/types";
import { afterLooking, answersToSave, holds, longest, sameAnswers } from "./answers";

describe("answersToSave", () => {
  it("keeps the text of «Otra cosa» while the option is picked, alone or among others", () => {
    const answers = {
      hist_exito: "Otra cosa",
      hist_exito_otra: "enseñando a mi hermana",
      ritmo_abandono: ["Sesiones largas", "Otra cosa"],
      ritmo_abandono_otra: "los exámenes sorpresa",
      libre_texto: "estudio en el bus",
    };
    expect(answersToSave(answers)).toEqual(answers);
  });

  it("leaves the text out once the option is dropped, whatever took its place", () => {
    expect(
      answersToSave({
        hist_exito: "Explicándoselo a otro",
        hist_exito_otra: "enseñando a mi hermana",
        hist_abandono: null,
        hist_abandono_otra: "me mudé",
        ritmo_abandono: ["Sesiones largas"],
        ritmo_abandono_otra: "los exámenes sorpresa",
      })
    ).toEqual({ hist_exito: "Explicándoselo a otro", hist_abandono: null, ritmo_abandono: ["Sesiones largas"] });
  });

  it("does not touch what is on screen: the text comes back with the option", () => {
    const answers = { hist_exito: null, hist_exito_otra: "enseñando a mi hermana" };
    answersToSave(answers);
    expect(answers.hist_exito_otra).toBe("enseñando a mi hermana");
  });
});

describe("sameAnswers", () => {
  const sent = {
    ses_duracion: "10 minutos",
    hist_exito: null,
    hist_metodos: { "Fichas de repaso": "sirve", "Videos largos": "no" },
    ritmo_abandono: ["Sesiones largas", "Otra cosa"],
  };

  it("does not mind the order in which the database gives the keys back", () => {
    const stored = {
      hist_exito: null,
      hist_metodos: { "Videos largos": "no", "Fichas de repaso": "sirve" },
      ses_duracion: "10 minutos",
      ritmo_abandono: ["Sesiones largas", "Otra cosa"],
    };
    expect(sameAnswers(stored, sent)).toBe(true);
  });

  it("tells apart another answer, also inside one, and a question that was skipped", () => {
    expect(sameAnswers({ ...sent, ses_duracion: "3 minutos" }, sent)).toBe(false);
    expect(sameAnswers({ ...sent, hist_metodos: { ...sent.hist_metodos, "Videos largos": "sirve" } }, sent)).toBe(false);
    expect(sameAnswers({ ...sent, hist_exito: undefined }, sent)).toBe(false);
  });
});

describe("longest", () => {
  it("keeps the longer time of each question, wherever it was measured", () => {
    expect(longest({ ses_duracion: 9000, hist_exito: 1000 }, { ses_duracion: 4000, hist_exito: 3000, ses_lugar: 500 })).toEqual({
      ses_duracion: 9000,
      hist_exito: 3000,
      ses_lugar: 500,
    });
  });
});

describe("afterLooking", () => {
  const sent = { answers: { ses_duracion: "10 minutos" }, timings: { ses_duracion: 4000 } };
  const stored = (more: Partial<LearnerProfileOut> = {}): LearnerProfileOut => ({
    ...sent,
    version: 3,
    derived_for_version: 3,
    synthesis: "Lees rápido.",
    facts: null,
    updated_at: "2026-12-23T10:00:00Z",
    status: "a_medias",
    stale: false,
    ...more,
  });
  const others = { ses_duracion: "3 minutos" };
  /** What this screen read before the answers that it sends. */
  const before = stored({ answers: { ses_duracion: "20 minutos" } });

  it("saves when nothing is stored, or what this screen read is still there", () => {
    expect(afterLooking(null, sent, null)).toBe("save");
    expect(afterLooking(before, sent, before)).toBe("save");
  });

  it("takes as saved what arrived though its answer was lost, also while its reading is on its way", () => {
    expect(afterLooking(stored(), sent, null)).toBe("saved");
    expect(afterLooking(stored({ version: 4, synthesis: null }), sent, before)).toBe("saved");
  });

  it("only saves the same again for the reading that never came", () => {
    expect(afterLooking(stored(), sent, stored())).toBe("saved");
    for (const none of [stored({ synthesis: null }), stored({ derived_for_version: 2 })]) {
      expect(afterLooking(none, sent, none)).toBe("save");
    }
  });

  it("tells about the answers that somebody saved since", () => {
    expect(afterLooking(stored({ answers: others }), sent, null)).toBe("tell");
    expect(afterLooking(stored({ version: 4, answers: others }), sent, before)).toBe("tell");
  });

  it("takes those answers without a word when this screen was only asking for its reading", () => {
    const read = stored({ synthesis: null });
    expect(holds(read, sent)).toBe(true);
    expect(afterLooking(stored({ version: 4, answers: others }), sent, read)).toBe("saved");
    expect(afterLooking(stored({ version: 4, answers: others, timings: { ses_duracion: 9000 } }), sent, read)).toBe("saved");
  });

  it("does not lose the times of a second round that changed no answer", () => {
    const again = { ...sent, timings: { ses_duracion: 9000 } };
    expect(holds(stored(), again)).toBe(false);
    expect(afterLooking(stored(), again, null)).toBe("save");
    expect(afterLooking(stored(), again, stored())).toBe("save");
  });

  it("does not send again answers that are stored with longer times", () => {
    const longer = stored({ version: 5, timings: { ses_duracion: 9000, hist_exito: 2000 } });
    expect(afterLooking(longer, sent, before)).toBe("saved");
  });
});
