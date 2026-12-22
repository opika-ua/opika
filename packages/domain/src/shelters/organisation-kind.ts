import { z } from "zod";

/**
 * What kind of organisation the shelter says it is (owner, 2026-12-22). The shelter's own word,
 * not a verified fact: deliberately not cross-checked against `legalEntity`.
 */
export const ORGANISATION_KINDS = [
  "shelter",
  "charity_fund",
  "public_organisation",
  "volunteer_initiative",
  "individual_volunteer",
] as const;
export const OrganisationKindSchema = z.enum(ORGANISATION_KINDS);
export type OrganisationKind = z.infer<typeof OrganisationKindSchema>;
