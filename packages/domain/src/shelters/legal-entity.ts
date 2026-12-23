import { z } from "zod";
import { EdrpouSchema } from "../primitives/ids";

/**
 * The full data, as S2, the S4 editors and onboarding write it: those paths keep requiring every
 * field (owner, 2026-12-23).
 *
 * `unregistered_initiative` exists because a large share of shelter activity in
 * the target oblast is unincorporated volunteer groups. Modelling only
 * registered entities would exclude them from the product at the type level,
 * which is a product decision disguised as a schema.
 *
 * Whether such a group can reach `verified` is a policy question answered in
 * verification/policy.ts, not a structural one answered here.
 */
export const ShelterLegalEntityInputSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("registered_ngo"),
    legalName: z.string().min(1),
    edrpou: EdrpouSchema,
    registeredAt: z.date(),
  }),
  z.object({
    kind: z.literal("sole_proprietor"),
    legalName: z.string().min(1),
    edrpou: EdrpouSchema,
  }),
  z.object({
    kind: z.literal("unregistered_initiative"),
    contactPersonName: z.string().min(1),
  }),
]);
export type ShelterLegalEntityInput = z.infer<typeof ShelterLegalEntityInputSchema>;

/**
 * The stored shape, a superset of the input: the queue's one-click verify records the form alone
 * (owner, 2026-12-23), so a registered form's name, ЄДРПОУ and date, and an initiative's contact
 * person, are null until written in S4.
 */
export const ShelterLegalEntitySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("registered_ngo"),
    legalName: z.string().min(1).nullable(),
    edrpou: EdrpouSchema.nullable(),
    registeredAt: z.date().nullable(),
  }),
  z.object({
    kind: z.literal("sole_proprietor"),
    legalName: z.string().min(1).nullable(),
    edrpou: EdrpouSchema.nullable(),
  }),
  z.object({
    kind: z.literal("unregistered_initiative"),
    contactPersonName: z.string().min(1).nullable(),
  }),
]);
export type ShelterLegalEntity = z.infer<typeof ShelterLegalEntitySchema>;

/** Every legal form, for schemas that name a form without its data (the queue's one click). */
export const LEGAL_ENTITY_KINDS = [
  "registered_ngo",
  "sole_proprietor",
  "unregistered_initiative",
] as const satisfies readonly ShelterLegalEntity["kind"][];

/**
 * The noun public pages use for the organisation (owner, 2026-11-24): an unregistered group is an
 * «ініціатива», not a «притулок». A form not chosen yet keeps «притулок» (D1). The only legal fact
 * that leaves the server.
 */
export const ORGANISATION_WORDS = ["shelter", "initiative"] as const;
export const OrganisationWordSchema = z.enum(ORGANISATION_WORDS);
export type OrganisationWord = z.infer<typeof OrganisationWordSchema>;

export const organisationWordOf = (kind: ShelterLegalEntity["kind"] | null): OrganisationWord =>
  kind === "unregistered_initiative" ? "initiative" : "shelter";

/**
 * The name a donation account should be held in (D3): a registered form's legal name, an
 * initiative's contact person. Null with no form, or a form recorded without that name; a donation
 * link is never approved then (owner, 2026-12-23).
 */
export const holderNameOf = (legalEntity: ShelterLegalEntity | null): string | null => {
  if (legalEntity === null) return null;
  switch (legalEntity.kind) {
    case "registered_ngo":
    case "sole_proprietor":
      return legalEntity.legalName;
    case "unregistered_initiative":
      return legalEntity.contactPersonName;
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled kind; unreachable at runtime */
    default: {
      const unreachable: never = legalEntity;
      return unreachable;
    }
  }
};
