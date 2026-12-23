import { describe, expect, it } from "vitest";
import {
  holderNameOf,
  organisationWordOf,
  ShelterLegalEntityInputSchema,
  ShelterLegalEntitySchema,
} from "./legal-entity";

describe("organisationWordOf", () => {
  it.each([
    ["unregistered_initiative", "initiative"],
    ["registered_ngo", "shelter"],
    ["sole_proprietor", "shelter"],
    // D1: no form chosen yet keeps today's word.
    [null, "shelter"],
  ] as const)("%s is a %s", (kind, word) => {
    expect(organisationWordOf(kind)).toBe(word);
  });
});

/** Rows written before 2026-12-23 carry every field; the stored schema is a superset of them. */
const OLD_SHAPES = [
  {
    kind: "registered_ngo",
    legalName: "ГО «Тестовий притулок»",
    edrpou: "12345678",
    registeredAt: new Date("2020-01-01T00:00:00.000Z"),
  },
  { kind: "sole_proprietor", legalName: "ФОП Тест", edrpou: "87654321" },
  { kind: "unregistered_initiative", contactPersonName: "Оксана" },
] as const;

describe("the stored legal entity (owner, 2026-12-23)", () => {
  it.each(OLD_SHAPES)("still reads a full $kind as written", (stored) => {
    expect(ShelterLegalEntitySchema.parse(stored)).toEqual(stored);
  });

  it("reads a registered form recorded by the form alone", () => {
    for (const formOnly of [
      { kind: "registered_ngo", legalName: null, edrpou: null, registeredAt: null },
      { kind: "sole_proprietor", legalName: null, edrpou: null },
      { kind: "unregistered_initiative", contactPersonName: null },
    ]) {
      expect(ShelterLegalEntitySchema.parse(formOnly)).toEqual(formOnly);
    }
  });

  it("keeps the input strict: S2, S4 and onboarding still write the full data", () => {
    expect(
      ShelterLegalEntityInputSchema.safeParse({
        kind: "registered_ngo",
        legalName: null,
        edrpou: null,
        registeredAt: null,
      }).success,
    ).toBe(false);
    expect(
      ShelterLegalEntityInputSchema.safeParse({ kind: "sole_proprietor", legalName: "ФОП Тест" })
        .success,
    ).toBe(false);
    for (const full of OLD_SHAPES) {
      expect(ShelterLegalEntityInputSchema.parse(full)).toEqual(full);
    }
  });

  it("keeps an initiative's contact person required on input, nullable when stored", () => {
    const formOnly = { kind: "unregistered_initiative", contactPersonName: null };
    expect(ShelterLegalEntityInputSchema.safeParse(formOnly).success).toBe(false);
    expect(ShelterLegalEntitySchema.safeParse(formOnly).success).toBe(true);
    // Absent is not null: a stored row always carries the key.
    expect(ShelterLegalEntitySchema.safeParse({ kind: "unregistered_initiative" }).success).toBe(
      false,
    );
  });
});

describe("holderNameOf", () => {
  it("is the legal name, the contact person, or null when neither is recorded", () => {
    expect(holderNameOf(ShelterLegalEntitySchema.parse(OLD_SHAPES[0]))).toBe(
      "ГО «Тестовий притулок»",
    );
    expect(holderNameOf(ShelterLegalEntitySchema.parse(OLD_SHAPES[1]))).toBe("ФОП Тест");
    expect(holderNameOf(ShelterLegalEntitySchema.parse(OLD_SHAPES[2]))).toBe("Оксана");
    expect(
      holderNameOf({ kind: "registered_ngo", legalName: null, edrpou: null, registeredAt: null }),
    ).toBeNull();
    expect(holderNameOf({ kind: "sole_proprietor", legalName: null, edrpou: null })).toBeNull();
    expect(holderNameOf({ kind: "unregistered_initiative", contactPersonName: null })).toBeNull();
    expect(holderNameOf(null)).toBeNull();
  });
});
