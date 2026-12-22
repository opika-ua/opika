import { describe, expect, it } from "vitest";
import { ORGANISATION_KINDS, OrganisationKindSchema } from "./organisation-kind";

describe("OrganisationKindSchema", () => {
  it("parses each of the five kinds", () => {
    expect(ORGANISATION_KINDS).toEqual([
      "shelter",
      "charity_fund",
      "public_organisation",
      "volunteer_initiative",
      "individual_volunteer",
    ]);
    for (const kind of ORGANISATION_KINDS) {
      expect(OrganisationKindSchema.parse(kind)).toBe(kind);
    }
  });

  it("refuses an unknown value, null and an empty string", () => {
    for (const value of ["kennel", "Shelter", "", null, undefined]) {
      expect(OrganisationKindSchema.safeParse(value).success).toBe(false);
    }
  });
});
