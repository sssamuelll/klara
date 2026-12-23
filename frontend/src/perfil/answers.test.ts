import { describe, expect, it } from "vitest";
import { answersToSave } from "./answers";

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
