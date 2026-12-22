import type { ShelterId } from "@opika/domain";
import { describe, expect, it } from "vitest";
import { type CityOrganisationsPart, cityOrganisationsParts } from "./city-page-text";

const organisation = (index: number, count = 1) => ({
  shelterId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}` as ShelterId,
  displayName: `Організація ${index}`,
  count,
});
const organisations = (length: number) => Array.from({ length }, (_, i) => organisation(i + 1));

const textOf = (parts: readonly CityOrganisationsPart[] | null): string | null =>
  parts?.map((part) => (part.kind === "text" ? part.text : part.name)).join("") ?? null;

describe("cityOrganisationsParts", () => {
  it.each([
    [1, "1 тварина"],
    [2, "2 тварини"],
    [5, "5 тварин"],
    [11, "11 тварин"],
    [21, "21 тварина"],
    [22, "22 тварини"],
  ])("agrees the animal noun with %i", (count, phrase) => {
    expect(textOf(cityOrganisationsParts("Бровари", [organisation(1, count)]))).toBe(
      `Бровари: на Opika ${phrase} від 1 організації – Організація 1.`,
    );
  });

  it.each([
    [1, "1 тварина від 1 організації"],
    [2, "2 тварини від 2 організацій"],
    [5, "5 тварин від 5 організацій"],
    [11, "11 тварин від 11 організацій"],
    [21, "21 тварина від 21 організації"],
    [22, "22 тварини від 22 організацій"],
  ])(
    "agrees the organisation noun (genitive after «від») with %i and names them all",
    (count, phrase) => {
      const named = organisations(count)
        .map((entry) => entry.displayName)
        .join(", ");
      expect(textOf(cityOrganisationsParts("Бровари", organisations(count)))).toBe(
        `Бровари: на Opika ${phrase} – ${named}.`,
      );
    },
  );

  it("has nothing to say with no animal (0)", () => {
    expect(cityOrganisationsParts("Бровари", [])).toBeNull();
  });

  it("names all seven in the order given, with no «та ще»", () => {
    const seven = [7, 6, 5, 4, 3, 2, 1].map((count, i) => organisation(i + 1, count));
    const text = textOf(cityOrganisationsParts("Бровари", seven));
    expect(text).toBe(
      "Бровари: на Opika 28 тварин від 7 організацій – Організація 1, Організація 2, Організація 3, Організація 4, Організація 5, Організація 6, Організація 7.",
    );
    expect(text).not.toContain("та ще");
  });

  it("each organisation is a part with its id and name; the rest is text", () => {
    const parts = cityOrganisationsParts("Бровари", organisations(7)) ?? [];
    expect(parts.filter((part) => part.kind === "organisation")).toEqual(
      organisations(7).map((entry) => ({
        kind: "organisation",
        shelterId: entry.shelterId,
        name: entry.displayName,
      })),
    );
  });

  it("puts the colon straight after a name that ends in «обл.»", () => {
    expect(textOf(cityOrganisationsParts("Київська обл.", [organisation(1, 3)]))).toBe(
      "Київська обл.: на Opika 3 тварини від 1 організації – Організація 1.",
    );
  });
});
