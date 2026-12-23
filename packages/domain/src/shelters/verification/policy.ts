import { z } from "zod";
import type { ShelterLegalEntity } from "../legal-entity";
import {
  countEvidence,
  type EvidenceKind,
  EvidenceKindSchema,
  holdsRegistryEntry,
  type VerificationEvidence,
} from "./evidence";

/**
 * One line of a legal form's policy. `kind`: at least `minimum` items of that kind. `any_of`: of
 * any of `kinds`, counted together. `registry_entry`: ЄДР entries (`holdsRegistryEntry`), which
 * can sit in two kinds of item, so no kind-only line can count them.
 */
export type EvidenceRequirement =
  | { rule: "kind"; kind: EvidenceKind; minimum: number }
  | {
      rule: "any_of";
      kinds: readonly [EvidenceKind, EvidenceKind, ...EvidenceKind[]];
      minimum: number;
    }
  | { rule: "registry_entry"; minimum: number };

export type VerificationPolicy = {
  requirementsByLegalEntity: Record<ShelterLegalEntity["kind"], readonly EvidenceRequirement[]>;
};

/** A video call (stored as `site_visit`) or an operator's open-sources check (owner, 2026-11-19). */
const CALL_OR_OPEN_SOURCES: EvidenceRequirement = {
  rule: "any_of",
  kinds: ["site_visit", "open_sources_review"],
  minimum: 1,
};

/**
 * Every form is verified on the operator's open-sources check alone, one click in the queue (owner,
 * 2026-12-23), or on the older paths: a registered NGO or ФОП on its ЄДР registration and a call,
 * an unregistered group on a call and an independent reference or documented ongoing work (owner,
 * 2026-11-24; one valid record counts, its two months are the item's own rule). As lines that all
 * must hold, so one check fills each: (open sources OR registration) AND (call OR open sources) for
 * a registered form, (call OR open sources) AND (open sources OR reference OR record) for a group.
 * No form needs the call, a reference or a record unconditionally. Bank-account and further
 * reference items stay addable but are not required (2026-11-10). `registry_entry` stays in the
 * rule union, unused, so stored gap data keeps its shape.
 *
 * Thresholds live here, not inside the check, so they can be tuned against the first real
 * shelters without hunting for a number inside a conditional.
 */
const REGISTERED_FORM: readonly EvidenceRequirement[] = [
  { rule: "any_of", kinds: ["open_sources_review", "edrpou_registration"], minimum: 1 },
  CALL_OR_OPEN_SOURCES,
];

export const DEFAULT_VERIFICATION_POLICY: VerificationPolicy = {
  requirementsByLegalEntity: {
    registered_ngo: REGISTERED_FORM,
    sole_proprietor: REGISTERED_FORM,
    unregistered_initiative: [
      CALL_OR_OPEN_SOURCES,
      {
        rule: "any_of",
        kinds: ["open_sources_review", "reference_contact", "ongoing_work_record"],
        minimum: 1,
      },
    ],
  },
};

export type EvidenceGap = EvidenceRequirement & { provided: number };

const count = z.int().nonnegative();

/** The same gap as data, for an API error to carry (`EVIDENCE_INSUFFICIENT`). */
export const EvidenceGapSchema = z.discriminatedUnion("rule", [
  z.object({ rule: z.literal("kind"), kind: EvidenceKindSchema, minimum: count, provided: count }),
  z.object({
    rule: z.literal("any_of"),
    kinds: z.array(EvidenceKindSchema).min(2).readonly(),
    minimum: count,
    provided: count,
  }),
  z.object({ rule: z.literal("registry_entry"), minimum: count, provided: count }),
]);

const providedFor = (evidence: VerificationEvidence, requirement: EvidenceRequirement): number => {
  switch (requirement.rule) {
    case "kind":
      return countEvidence(evidence, requirement.kind);
    case "any_of":
      return evidence.items.filter((item) => requirement.kinds.includes(item.kind)).length;
    case "registry_entry":
      return evidence.items.filter(holdsRegistryEntry).length;
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled rule; unreachable at runtime */
    default: {
      const unreachable: never = requirement;
      return unreachable;
    }
  }
};

/** The lines a list of requirements still misses on this evidence. */
export const requirementGaps = (
  requirements: readonly EvidenceRequirement[],
  evidence: VerificationEvidence,
): readonly EvidenceGap[] =>
  requirements
    .map(
      (requirement): EvidenceGap => ({
        ...requirement,
        provided: providedFor(evidence, requirement),
      }),
    )
    .filter((gap) => gap.provided < gap.minimum);

/**
 * Returns what is missing rather than a bare boolean, so a reviewer can be told
 * which document to chase instead of being told "no".
 */
export const evidenceGaps = (
  legalEntity: ShelterLegalEntity,
  evidence: VerificationEvidence,
  policy: VerificationPolicy,
): readonly EvidenceGap[] =>
  requirementGaps(policy.requirementsByLegalEntity[legalEntity.kind], evidence);

export const meetsEvidenceRequirements = (
  legalEntity: ShelterLegalEntity,
  evidence: VerificationEvidence,
  policy: VerificationPolicy,
): boolean => evidenceGaps(legalEntity, evidence, policy).length === 0;

/**
 * What approval asks of the verified data before any evidence: a form picked (`legal_form`). Since
 * 2026-12-23 (owner) no form needs more: name, ЄДРПОУ, contact person and premises are written in
 * S4 when known. `exact_address` and `premises` stay in the list, unused, so stored gap data keeps
 * its shape.
 */
export const VERIFIED_DATA_GAPS = ["legal_form", "exact_address", "premises"] as const;
export const VerifiedDataGapSchema = z.enum(VERIFIED_DATA_GAPS);
export type VerifiedDataGap = z.infer<typeof VerifiedDataGapSchema>;

export type ApprovalGap =
  | { on: "verified_data"; field: VerifiedDataGap }
  | ({ on: "evidence" } & EvidenceGap);

/** The one verified-data gap left: with no form, the form. */
export const verifiedDataGapOf = (
  legalEntity: ShelterLegalEntity | null,
): VerifiedDataGap | null => (legalEntity === null ? "legal_form" : null);

/**
 * Verified data first, then evidence. Evidence requirements depend on the legal form, so with no
 * legal entity there is nothing to measure evidence against yet.
 */
export const approvalGaps = (
  shelter: { legalEntity: ShelterLegalEntity | null },
  evidence: VerificationEvidence,
  policy: VerificationPolicy,
): readonly ApprovalGap[] => {
  const field = verifiedDataGapOf(shelter.legalEntity);
  return [
    ...(field === null ? [] : [{ on: "verified_data", field } as const]),
    ...(shelter.legalEntity === null
      ? []
      : evidenceGaps(shelter.legalEntity, evidence, policy).map(
          (gap) => ({ on: "evidence", ...gap }) as const,
        )),
  ];
};
