import { describe, expect, it } from "vitest";
import {
  railResultCount,
  sheetResultCount,
  showAnimalsLabel,
  showCountLabel,
} from "./gallery-copy";

/**
 * Audit 2026-10-22 #29: «Знайдено» governs the accusative, so the animal noun agrees at every
 * count. Owner, 2026-12-22: the count names organisations, not shelters, in the locative after «у».
 * The words are transcribed per count, never computed with `pluralizeUk`, so a wrong form list
 * can't agree with itself.
 */
const AGREEMENT: ReadonlyArray<readonly [count: number, animals: string, organisations: string]> = [
  [1, "1 тварину", "1 організації"],
  [2, "2 тварини", "2 організаціях"],
  [5, "5 тварин", "5 організаціях"],
  [11, "11 тварин", "11 організаціях"],
  [21, "21 тварину", "21 організації"],
  [22, "22 тварини", "22 організаціях"],
];

describe("sheetResultCount", () => {
  describe("a city is selected", () => {
    it.each(AGREEMENT)("count=%i -> Знайдено %s", (count, animals) => {
      expect(sheetResultCount(count, 3, true)).toBe(
        `Знайдено ${animals}. Організацій у цьому місті: 3.`,
      );
    });

    it.each(AGREEMENT)("organisations=%i -> a fixed label, the count after it", (organisations) => {
      expect(sheetResultCount(7, organisations, true)).toBe(
        `Знайдено 7 тварин. Організацій у цьому місті: ${organisations}.`,
      );
    });
  });

  describe("no city selected - 'у цьому місті' would name a city that isn't chosen", () => {
    it.each(AGREEMENT)("organisations=%i -> у %s", (organisations, _animals, phrase) => {
      expect(sheetResultCount(7, organisations, false)).toBe(`Знайдено 7 тварин у ${phrase}.`);
    });

    it.each(AGREEMENT)("count=%i -> Знайдено %s", (count, animals) => {
      expect(sheetResultCount(count, 6, false)).toBe(`Знайдено ${animals} у 6 організаціях.`);
    });
  });
});

describe("railResultCount", () => {
  it.each(AGREEMENT)("organisations=%i -> у %s", (organisations, _animals, phrase) => {
    expect(railResultCount(34, organisations)).toBe(`Знайдено 34 тварини у ${phrase}`);
  });

  it.each(AGREEMENT)("count=%i -> Знайдено %s", (count, animals) => {
    expect(railResultCount(count, 6)).toBe(`Знайдено ${animals} у 6 організаціях`);
  });
});

describe("showCountLabel", () => {
  it("substitutes the count", () => {
    expect(showCountLabel(12)).toBe("Показати 12");
  });
});

describe("showAnimalsLabel", () => {
  it.each([
    [1, "Показати 1 тварину"],
    [2, "Показати 2 тварини"],
    [5, "Показати 5 тварин"],
    [11, "Показати 11 тварин"],
    [21, "Показати 21 тварину"],
    [22, "Показати 22 тварини"],
  ])("%i reads «%s»", (count, expected) => {
    expect(showAnimalsLabel(count)).toBe(expected);
  });
});
