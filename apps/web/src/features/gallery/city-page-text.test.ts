import { describe, expect, it } from "vitest";
import { cityPageIntro } from "./city-page-text";

describe("cityPageIntro", () => {
  it("keeps one full stop after a name that ends in «обл.»", () => {
    expect(cityPageIntro("Чернівці, Чернівецька обл.")).toBe(
      "Тварини з притулків і від волонтерів із міста Чернівці, Чернівецька обл. Оберіть тварину й напишіть напряму – контакти на кожній картці.",
    );
  });

  it("adds the full stop after a bare name", () => {
    expect(cityPageIntro("Бровари")).toMatch(/^Тварини .* міста Бровари\. Оберіть/u);
  });
});
