import { describe, expect, it } from "vitest";
import { answersToSave, sameAnswers } from "./answers";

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
