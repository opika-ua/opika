import { z } from "zod";
import { LISTING_KINDS } from "../animals/listing-transition";
import { CityIdSchema } from "../primitives/ids";
import { LocalizedTextSchema } from "../primitives/localized-text";
import { ShelterContactSchema } from "./contact";
import { DonationLinkSchema, DonationRemovalCodeSchema } from "./donation";
import {
  ANIMAL_EDITED_FIELDS,
  FreshnessSentenceSchema,
  HistoryWithdrawalReasonSchema,
  type ShelterHistoryEntry,
} from "./history";
import { ShelterLegalEntitySchema } from "./legal-entity";
import { ExactAddressSchema } from "./location";
import { ShelterLogoSchema } from "./logo";
import { OrganisationKindSchema } from "./organisation-kind";
import { RecordedPremisesSchema, ShelterPremisesSchema } from "./premises";
import {
  PauseReasonSchema,
  RejectionReasonSchema,
  SuspensionReasonSchema,
} from "./verification/reasons";
import { VerificationStatusSchema } from "./verification/state";

/**
 * Who did it, as the shelter is shown it (RG-Q8): the operator by display
 * name, or the shelter itself. Never an id. The name is passed in by the app
 * (`KABINET_OPERATOR_DISPLAY_NAME`, RS-Q2), never read from the row.
 */
export const HistoryActorViewSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("operator"), displayName: z.string().min(1) }),
  z.object({ kind: z.literal("shelter") }),
]);
export type HistoryActorView = z.infer<typeof HistoryActorViewSchema>;

const base = { at: z.date(), actor: HistoryActorViewSchema };

/**
 * One line of a shelter's own history, as the shelter sees it (RG-Q8,
 * `docs/h2-registry-shapes.md` §2). Every variant is built field by field
 * from its entry: **no evidence and no ids** (moderator, admin, invitation),
 * at any depth. A verification entry keeps its states, the event's type and
 * its reason (which the shelter already sees verbatim, S3-Q2); a
 * resubmission's evidence list and every reviewer/moderator id are dropped.
 */
export const ShelterFacingHistoryItemSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("verification"),
    ...base,
    from: VerificationStatusSchema,
    to: VerificationStatusSchema,
    event: z.enum([
      "start_review",
      "accept_application",
      "approve",
      "reject",
      "resubmit",
      "suspend",
      "reinstate",
      "pause",
      "resume",
    ]),
    reason: z.union([RejectionReasonSchema, SuspensionReasonSchema, PauseReasonSchema]).nullable(),
  }),
  z.object({
    kind: z.literal("contact_changed"),
    ...base,
    previous: ShelterContactSchema.nullable(),
    next: ShelterContactSchema,
  }),
  z.object({
    kind: z.literal("freshness_sentence_changed"),
    ...base,
    previous: FreshnessSentenceSchema,
    next: FreshnessSentenceSchema,
  }),
  z.object({
    kind: z.literal("description_changed"),
    ...base,
    previous: LocalizedTextSchema.nullable(),
    next: LocalizedTextSchema.nullable(),
  }),
  z.object({
    kind: z.literal("organisation_kind_changed"),
    ...base,
    previous: OrganisationKindSchema.nullable(),
    next: OrganisationKindSchema,
  }),
  z.object({
    kind: z.literal("logo_changed"),
    ...base,
    previous: ShelterLogoSchema.nullable(),
    next: ShelterLogoSchema.nullable(),
  }),
  z.object({ kind: z.literal("donation_proposed"), ...base, link: DonationLinkSchema }),
  z.object({ kind: z.literal("donation_proposal_cancelled"), ...base }),
  z.object({
    kind: z.literal("donation_decided"),
    ...base,
    decision: z.enum(["approved", "rejected"]),
    link: DonationLinkSchema,
    previousLive: DonationLinkSchema.nullable(),
  }),
  z.object({
    kind: z.literal("donation_removed"),
    ...base,
    previousLive: DonationLinkSchema,
    clearedPending: z.boolean(),
    reason: z.object({ code: DonationRemovalCodeSchema, note: z.string().min(1) }),
  }),
  z.object({
    kind: z.literal("donation_suspended"),
    ...base,
    previousLive: DonationLinkSchema,
    outcome: z.enum(["moved_to_pending", "pending_kept"]),
  }),
  z.object({
    kind: z.literal("verified_data_changed"),
    ...base,
    change: z.discriminatedUnion("field", [
      z.object({
        field: z.literal("legal_entity"),
        /** Null: it was added, not changed (minimal create). */
        previous: ShelterLegalEntitySchema.nullable(),
        next: ShelterLegalEntitySchema,
      }),
      z.object({
        field: z.literal("exact_address"),
        previous: ExactAddressSchema.nullable(),
        next: ExactAddressSchema,
      }),
    ]),
  }),
  /** The shelter's own premises as the operator recorded them; foster homes carry no address. */
  z.object({
    kind: z.literal("premises_changed"),
    ...base,
    previous: ShelterPremisesSchema,
    next: RecordedPremisesSchema,
  }),
  /** Both names: the shelter already shows its name on every card, so neither is news to it. */
  z.object({
    kind: z.literal("display_name_changed"),
    ...base,
    from: z.string().min(1),
    to: z.string().min(1),
  }),
  /** The shelter's own city change; the city ids are public facts, named at render. */
  z.object({
    kind: z.literal("city_changed"),
    ...base,
    from: CityIdSchema,
    to: CityIdSchema,
  }),
  /** Allowed and revoked by the operator; the period number, the note and the moderator id stay operator-only. */
  z.object({ kind: z.literal("early_listing_allowed"), ...base }),
  z.object({ kind: z.literal("early_listing_revoked"), ...base }),
  /** Nobody did it: the period ran out, so there is no actor. */
  z.object({ kind: z.literal("early_listing_lapsed"), at: z.date() }),
  z.object({ kind: z.literal("shelter_created"), ...base }),
  /** Neither address nor the operator's reason (D6): only that it changed, and who did it. */
  z.object({ kind: z.literal("login_email_changed"), ...base }),
  z.object({ kind: z.literal("admin_invited"), ...base, email: z.email() }),
  z.object({ kind: z.literal("admin_invitation_resent"), ...base, email: z.email() }),
  /** The email stored at join time (IN-Q14); the admin's and the invitation's ids stay operator-only. */
  z.object({ kind: z.literal("admin_joined"), ...base, email: z.email() }),
  z.object({
    kind: z.literal("admin_removed"),
    ...base,
    email: z.email(),
    wasPending: z.boolean(),
  }),
  z.object({ kind: z.literal("animals_imported"), ...base, count: z.int().positive() }),
  /** The animal by name only: no animal id reaches the shelter's own history either (no ids, RG-Q8). */
  z.object({ kind: z.literal("animal_created"), ...base, animalName: z.string().min(1) }),
  z.object({
    kind: z.literal("animal_edited"),
    ...base,
    animalName: z.string().min(1),
    fields: z.array(z.enum(ANIMAL_EDITED_FIELDS)).min(1),
  }),
  z.object({
    kind: z.literal("animal_listing_changed"),
    ...base,
    animalName: z.string().min(1),
    event: z.enum(["publish", "reserve", "release", "adopt", "withdraw", "restore_to_draft"]),
    /** The code only: history never holds the shelter's note (K-Q18). */
    reason: HistoryWithdrawalReasonSchema.nullable(),
    from: z.enum(LISTING_KINDS),
    to: z.enum(LISTING_KINDS),
  }),
  z.object({ kind: z.literal("animal_deleted"), ...base, animalName: z.string().min(1) }),
]);
export type ShelterFacingHistoryItem = z.infer<typeof ShelterFacingHistoryItemSchema>;

/**
 * Projects one history entry for the shelter, or `null` for an entry the shelter never sees. Field by field, never a spread
 * with deletions: a field added to an entry later can't reach the shelter by
 * default (the same reasoning as `pick` over `omit`).
 */
export function shelterFacingHistoryOf(
  entry: ShelterHistoryEntry,
  operatorDisplayName: string,
): ShelterFacingHistoryItem | null {
  const operator: HistoryActorView = { kind: "operator", displayName: operatorDisplayName };
  const shelterActorView = (actor: { kind: "moderator" | "shelter_admin" }): HistoryActorView =>
    actor.kind === "moderator" ? operator : { kind: "shelter" };

  switch (entry.kind) {
    case "verification": {
      const { event } = entry;
      const actor =
        event.type === "pause" || event.type === "resume" || event.type === "resubmit"
          ? shelterActorView(event.actor)
          : operator;
      const reason =
        event.type === "reject" || event.type === "suspend" || event.type === "pause"
          ? event.reason
          : null;
      return {
        kind: "verification",
        at: event.at,
        actor,
        from: entry.from,
        to: entry.to,
        event: event.type,
        reason,
      };
    }
    case "contact_changed":
      return {
        kind: "contact_changed",
        at: entry.at,
        actor: shelterActorView(entry.actor),
        previous: entry.previous,
        next: entry.next,
      };
    case "freshness_sentence_changed":
      return {
        kind: "freshness_sentence_changed",
        at: entry.at,
        actor: shelterActorView(entry.actor),
        previous: entry.previous,
        next: entry.next,
      };
    case "description_changed":
      return {
        kind: "description_changed",
        at: entry.at,
        actor: shelterActorView(entry.actor),
        previous: entry.previous,
        next: entry.next,
      };
    case "organisation_kind_changed":
      return {
        kind: "organisation_kind_changed",
        at: entry.at,
        actor: shelterActorView(entry.actor),
        previous: entry.previous,
        next: entry.next,
      };
    case "logo_changed":
      return {
        kind: "logo_changed",
        at: entry.at,
        actor: shelterActorView(entry.actor),
        previous: entry.previous,
        next: entry.next,
      };
    case "donation_proposed":
      return {
        kind: "donation_proposed",
        at: entry.at,
        actor: shelterActorView(entry.actor),
        link: entry.link,
      };
    case "donation_proposal_cancelled":
      return {
        kind: "donation_proposal_cancelled",
        at: entry.at,
        actor: shelterActorView(entry.actor),
      };
    case "donation_decided":
      return {
        kind: "donation_decided",
        at: entry.at,
        actor: operator,
        decision: entry.decision,
        link: entry.link,
        previousLive: entry.previousLive,
      };
    case "donation_removed":
      return {
        kind: "donation_removed",
        at: entry.at,
        actor: operator,
        previousLive: entry.previousLive,
        clearedPending: entry.clearedPending,
        reason: entry.reason,
      };
    case "donation_suspended":
      return {
        kind: "donation_suspended",
        at: entry.at,
        actor: operator,
        previousLive: entry.previousLive,
        outcome: entry.outcome,
      };
    case "verified_data_changed":
      return { kind: "verified_data_changed", at: entry.at, actor: operator, change: entry.change };
    case "premises_changed":
      return {
        kind: "premises_changed",
        at: entry.at,
        actor: operator,
        previous: entry.previous,
        next: entry.next,
      };
    // Operator-only (owner, 2026-11-04): the shelter learns nothing of it.
    case "evidence_added":
    case "freshness_reminder_changed":
    case "shelter_registered":
    case "not_me_after_approval":
      return null;
    case "early_listing_allowed":
    case "early_listing_revoked":
      return { kind: entry.kind, at: entry.at, actor: operator };
    case "early_listing_lapsed":
      return { kind: "early_listing_lapsed", at: entry.at };
    case "display_name_changed":
      return {
        kind: "display_name_changed",
        at: entry.at,
        actor: shelterActorView(entry.actor),
        from: entry.from,
        to: entry.to,
      };
    case "city_changed":
      return {
        kind: "city_changed",
        at: entry.at,
        actor: shelterActorView(entry.actor),
        from: entry.from,
        to: entry.to,
      };
    case "shelter_created":
      return { kind: "shelter_created", at: entry.at, actor: operator };
    case "login_email_changed":
      return {
        kind: "login_email_changed",
        at: entry.at,
        actor: entry.by.kind === "self" ? { kind: "shelter" } : operator,
      };
    case "admin_invited":
      return { kind: "admin_invited", at: entry.at, actor: operator, email: entry.email };
    case "admin_invitation_resent":
      return { kind: "admin_invitation_resent", at: entry.at, actor: operator, email: entry.email };
    case "admin_joined":
      return { kind: "admin_joined", at: entry.at, actor: { kind: "shelter" }, email: entry.email };
    case "admin_removed":
      return {
        kind: "admin_removed",
        at: entry.at,
        actor: operator,
        email: entry.email,
        wasPending: entry.wasPending,
      };
    case "animals_imported":
      return { kind: "animals_imported", at: entry.at, actor: operator, count: entry.count };
    case "animal_created":
    case "animal_deleted":
      return {
        kind: entry.kind,
        at: entry.at,
        actor: shelterActorView(entry.actor),
        animalName: entry.animalName,
      };
    case "animal_edited":
      return {
        kind: "animal_edited",
        at: entry.at,
        actor: shelterActorView(entry.actor),
        animalName: entry.animalName,
        fields: entry.fields,
      };
    case "animal_listing_changed":
      return {
        kind: "animal_listing_changed",
        at: entry.at,
        actor: shelterActorView(entry.actor),
        animalName: entry.animalName,
        event: entry.event.type,
        reason: entry.event.type === "withdraw" ? { code: entry.event.reason.code } : null,
        from: entry.from,
        to: entry.to,
      };
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled variant; unreachable at runtime */
    default: {
      const unreachable: never = entry;
      return unreachable;
    }
  }
}
