import type { ShelterId } from "@opika/domain";
import { describe, expect, it } from "vitest";
import { type CityIntroPart, cityIntroParts } from "./city-page-text";

const SECOND = "Оберіть тварину й напишіть напряму – контакти на кожній картці.";

const organisation = (index: number, count = 1) => ({
  shelterId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}` as ShelterId,
  displayName: `Організація ${index}`,
  count,
});
const organisations = (length: number) => Array.from({ length }, (_, i) => organisation(i + 1));

const textOf = (parts: readonly CityIntroPart[] | null): string | null =>
  parts?.map((part) => (part.kind === "text" ? part.text : part.name)).join("") ?? null;

describe("cityIntroParts", () => {
  it.each([
    [1, "1 тварина"],
    [2, "2 тварини"],
    [5, "5 тварин"],
    [11, "11 тварин"],
    [21, "21 тварина"],
    [22, "22 тварини"],
  ])("agrees the animal noun with %i", (count, phrase) => {
    expect(textOf(cityIntroParts("Бровари", [organisation(1, count)]))).toBe(
      `Бровари: на Opika ${phrase} від 1 організації – Організація 1. ${SECOND}`,
    );
  });

  it.each([
    [1, "1 тварина від 1 організації", ""],
    [2, "2 тварини від 2 організацій", ""],
    [5, "5 тварин від 5 організацій", ""],
    [11, "11 тварин від 11 організацій", " та ще 6"],
    [21, "21 тварина від 21 організації", " та ще 16"],
    [22, "22 тварини від 22 організацій", " та ще 17"],
  ])("agrees the organisation noun (genitive after «від») with %i", (count, phrase, more) => {
    const named = organisations(Math.min(count, 5))
      .map((entry) => entry.displayName)
      .join(", ");
    expect(textOf(cityIntroParts("Бровари", organisations(count)))).toBe(
      `Бровари: на Opika ${phrase} – ${named}${more}. ${SECOND}`,
    );
  });

  it("has nothing to say with no animal (0)", () => {
    expect(cityIntroParts("Бровари", [])).toBeNull();
  });

  it("names all five organisations with no «та ще»", () => {
    expect(textOf(cityIntroParts("Бровари", organisations(5)))).toBe(
      `Бровари: на Opika 5 тварин від 5 організацій – Організація 1, Організація 2, Організація 3, Організація 4, Організація 5. ${SECOND}`,
    );
  });

  it("names the first five of seven in the order given, then «та ще 2»", () => {
    const seven = [7, 6, 5, 4, 3, 2, 1].map((count, i) => organisation(i + 1, count));
    expect(textOf(cityIntroParts("Бровари", seven))).toBe(
      `Бровари: на Opika 28 тварин від 7 організацій – Організація 1, Організація 2, Організація 3, Організація 4, Організація 5 та ще 2. ${SECOND}`,
    );
  });

  it("each named organisation is a part with its id and name; the rest are text", () => {
    const parts = cityIntroParts("Бровари", organisations(7)) ?? [];
    expect(parts.filter((part) => part.kind === "organisation")).toEqual(
      organisations(5).map((entry) => ({
        kind: "organisation",
        shelterId: entry.shelterId,
        name: entry.displayName,
      })),
    );
  });

  it("puts the colon straight after a name that ends in «обл.»", () => {
    expect(textOf(cityIntroParts("Київська обл.", [organisation(1, 3)]))).toBe(
      `Київська обл.: на Opika 3 тварини від 1 організації – Організація 1. ${SECOND}`,
    );
  });
});
