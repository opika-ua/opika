import {
  AgeBucketSchema,
  AnimalColourSchema,
  AnimalIdSchema,
  AnimalLocationSchema,
  AnimalNameInputSchema,
  AnimalSexSchema,
  AnimalSpeciesSchema,
  ApplicationRejectionReasonSchema,
  animalDescriptionProblem,
  animalDescriptionProblemMessage,
  CalendarDateSchema,
  CityIdSchema,
  COAT_COLOUR_CUSTOM_MAX_CHARACTERS,
  CoatLengthSchema,
  characterCount,
  DeclaredAgeRangeSchema,
  DonationProposalUrlSchema,
  DonationRemovalCodeSchema,
  EdrpouSchema,
  EVIDENCE_ADDRESS_MAX_LENGTH,
  EVIDENCE_NAME_MAX_LENGTH,
  EvidenceItemInputSchema,
  ExactAddressSchema,
  LISTING_KINDS,
  type LocalizedText,
  LocalizedTextSchema,
  MAX_ANIMAL_PHOTOS,
  MAX_EVIDENCE_ITEMS_PER_ADD,
  MEDICAL_NOTES_MAX_CHARACTERS,
  MedicalDeclarationInputSchema,
  OfferedRejectionCodeSchema,
  OfferedSuspensionCodeSchema,
  OrganisationKindSchema,
  PauseCodeSchema,
  type PauseReason,
  PhotoFramingSchema,
  RegionIdSchema,
  ReportIdSchema,
  SHELTER_DESCRIPTION_TOO_LONG_MESSAGE,
  ShelterAdminIdSchema,
  ShelterContactInputSchema,
  ShelterDisplayNameInputSchema,
  ShelterIdSchema,
  ShelterLegalEntitySchema,
  ShowcaseChoiceSchema,
  SizeBucketSchema,
  TEMPERAMENT_CUSTOM_MAX_CHARACTERS,
  TemperamentSchema,
  TextProvenanceSchema,
  VERIFICATION_STATUSES,
  VerificationStatusSchema,
  type WithdrawalCode,
  type WithdrawalReason,
} from "@opika/domain";
import { z } from "zod";
import { apiErrors } from "../errors";
import { MAX_PAGE_SIZE } from "../procedures/pagination";
import {
  invitationLink,
  kabinet,
  registry,
  shelterRead,
  shelterWrite,
  supportExit,
} from "./access";
import {
  ApplicationDecisionResultSchema,
  ApplicationsQueueViewSchema,
  BlockedAddressesViewSchema,
  CreatedShelterViewSchema,
  EmailSendOutcomeSchema,
  HistoryEntryViewSchema,
  InvitationReminderSchema,
  InvitedAdminViewSchema,
  KabinetAnimalRowViewSchema,
  KabinetAnimalViewSchema,
  KabinetShelterViewSchema,
  PLACE_SEARCH_MAX_QUERY_LENGTH,
  PlaceSearchResultSchema,
  RegistryShelterRowViewSchema,
  RegistryShelterViewSchema,
  ReportGroupViewSchema,
  ShelterDeletionCountsSchema,
  ShelterDeletionResultSchema,
  ShelterHistoryItemViewSchema,
} from "./views";

/**
 * Every input object here is strict (HS-T5, Oleksii): an unknown key is
 * BAD_REQUEST, not silently stripped. So a `shelterId` smuggled into a
 * `shelter.*` call is refused outright rather than ignored, and a client
 * can't send a field it believes does something that the server then drops.
 *
 * The kabinet's procedures (H2 S3 addendum §4). Declarations only: handlers,
 * Better Auth and the access middleware arrive in the next slice.
 *
 * `shelterId` never appears in a `shelter.*` input. It comes from the actor,
 * so a shelter admin has no field to put another shelter's id in. Animal ids
 * do appear, and one belonging to another shelter answers NOT_FOUND, the same
 * as a missing id (QA-2026-10-29). FORBIDDEN stays declared for role refusals.
 */

/** Opaque and signed, like the feed's: the handler binds it to its list and filters. */
export const KabinetCursorSchema = z.string().min(1).max(512).brand<"KabinetCursor">();
export type KabinetCursor = z.infer<typeof KabinetCursorSchema>;

const kabinetPageSizeSchema = z.int().min(1).max(MAX_PAGE_SIZE).default(MAX_PAGE_SIZE);

const ListingKindSchema = z.enum(LISTING_KINDS);
const countsBy = <const T extends readonly [string, ...string[]]>(keys: T) =>
  z.record(z.enum(keys), z.int().nonnegative());

/**
 * The operator's note on a rejection or suspension. Trimmed, then required
 * (S3-Q2): whitespace-only is refused. The shelter reads it exactly as written
 * (K5), so it follows the brand voice: first person, plain words. Bounded
 * because it is rendered on a shelter's screen and kept in its history. The
 * stored domain reasons keep `note` nullable; requiring it is a property of
 * this input, not of every reason.
 */
export const OperatorNoteSchema = z.string().trim().min(1).max(2000);

/**
 * The pause note's cap (inbox K4-T15, Oleksii, 2026-10-17: "Your decisions
 * (pause note length cap; re-read after a lost save response): fine."), the
 * same 2,000 as the operator's note, counted in characters as a reader sees
 * them (`characterCount`, as K-B2 asked of the sentence).
 */
export const PAUSE_NOTE_MAX_CHARACTERS = 2000;

/**
 * A note a shelter writes beside one of its own decisions (a pause, a
 * withdrawal): trimmed, blank meaning none, at most `max` characters as a
 * reader counts them. Blank is none rather than a refusal because the field
 * is optional, and a shelter who clears it means "no note". Bounded because
 * it is rendered on the kabinet's screens and kept on the record.
 */
const shelterNoteInput = (max: number, what: string) =>
  z
    .string()
    .trim()
    .refine((note) => characterCount(note) <= max, {
      message: `${what} is longer than ${max} characters`,
    })
    .nullable()
    .transform((note): string | null => (note === null || note === "" ? null : note));

/**
 * A shelter's pause reason as `shelter.profile.pause` accepts it: one of the
 * five codes, and a note trimmed, blank meaning none, at most 2,000
 * characters. The note is shown to the shelter's admins and the operator in
 * the kabinet (K4-B4, answer 2) and in no public view. Its output is the
 * stored `PauseReason`.
 */
export const PauseReasonInputSchema = z
  .strictObject({
    code: PauseCodeSchema,
    note: shelterNoteInput(PAUSE_NOTE_MAX_CHARACTERS, "Pause note"),
  })
  .transform((reason): PauseReason => ({ code: reason.code, note: reason.note }));

/**
 * The withdrawal codes K2's dialog offers: four of the domain's five (K2
 * copy sheet, question 10; its recommendation, taken while Oleksii is away
 * and his to overturn). An animal that found a home is marked «Уже вдома»
 * (`adopt`), so it counts as adopted rather than as a withdrawn listing;
 * `adopted_elsewhere` stays in the domain for rows that already carry it,
 * and the kabinet never writes it.
 */
export const KABINET_WITHDRAWAL_CODES = [
  "transferred",
  "deceased",
  "listing_error",
  "other",
] as const satisfies readonly WithdrawalCode[];

/**
 * The withdrawal note's cap: the pause note's 2,000, by the same reasoning
 * (K2 copy sheet P6). The note stays on the listing, never in history
 * (K-Q18), and is shown to the shelter's admins and the operator only: no
 * public view carries a withdrawn animal at all.
 */
export const WITHDRAWAL_NOTE_MAX_CHARACTERS = 2000;

/** A withdrawal reason as `shelter.animals.transition` accepts it; its output is the stored `WithdrawalReason`. */
export const WithdrawalReasonInputSchema = z
  .strictObject({
    code: z.enum(KABINET_WITHDRAWAL_CODES),
    note: shelterNoteInput(WITHDRAWAL_NOTE_MAX_CHARACTERS, "Withdrawal note"),
  })
  .transform((reason): WithdrawalReason => ({ code: reason.code, note: reason.note }));

/** What any shelter-scoped procedure can raise just by being called. */
const shelterScopedErrors = {
  UNAUTHENTICATED: apiErrors.UNAUTHENTICATED,
  FORBIDDEN: apiErrors.FORBIDDEN,
} as const;

/** Shelter writes that compare-and-set on `version`. */
const shelterCasErrors = { ...shelterScopedErrors, CONFLICT: apiErrors.CONFLICT } as const;

/**
 * Every shelter write starts here, so each one carries the write access the
 * middleware applies. Its "not yet" refusal (KH-Q1) went with PR 6 of the K
 * milestone, which opened shelter writes for every shelter (P6-Q8, Oleksii,
 * verbatim: "Q8 / 0.3b: delete `refused_until_edit_screens`,
 * `SHELTER_WRITES_NOT_YET_AVAILABLE` and `profileEdit.errors.notAvailable`.").
 */
const shelterWriteProcedure = kabinet.$meta(shelterWrite);

const registryErrors = {
  UNAUTHENTICATED: apiErrors.UNAUTHENTICATED,
  FORBIDDEN: apiErrors.FORBIDDEN,
  NOT_FOUND: apiErrors.NOT_FOUND,
} as const;

const empty = z.strictObject({});
/** Outputs stay non-strict: stripping undeclared fields is what keeps a view a view. */
const emptyOutput = z.object({});
const expectedVersion = z.int().nonnegative();
/**
 * One per decision, made by the browser before its deferred send (owner, 2026-12-22): the timer,
 * the tab-close beacon and a repeat carry the same key. The server stores it as the id of the
 * history line that records the decision, so a key it has seen is answered without a second write.
 */
export const DecisionKeySchema = z.uuid();
const animalRef = z.strictObject({ animalId: AnimalIdSchema });
/** A person's name (an admin's): trimmed, then required. A shelter's name has its own rule, with a cap. */
const humanName = z.string().trim().min(1);

/** K3's cap (`ANIMAL_DESCRIPTION_MAX_CHARACTERS`, in domain so onboarding shares it). */
const withinDescriptionLimit = (
  text: string,
  path: readonly PropertyKey[],
  ctx: z.RefinementCtx,
) => {
  const problem = animalDescriptionProblem(text);
  if (problem !== null) {
    ctx.addIssue({
      code: "custom",
      path: [...path],
      message: animalDescriptionProblemMessage(problem),
    });
  }
};

const AnimalDescriptionInputSchema = LocalizedTextSchema.superRefine((description, ctx) => {
  withinDescriptionLimit(description.uk, ["uk"], ctx);
  if (description.en !== null) withinDescriptionLimit(description.en.text, ["en", "text"], ctx);
});

const ShelterDescriptionTextSchema = z.string().trim().min(1);

const withinShelterDescriptionLimit = (text: string, path: PropertyKey[], ctx: z.RefinementCtx) => {
  if (animalDescriptionProblem(text) !== null) {
    ctx.addIssue({ code: "custom", path, message: SHELTER_DESCRIPTION_TOO_LONG_MESSAGE });
  }
};

/**
 * What every shelter-description write accepts; null clears it. Blank text is
 * refused here (the editor sends null for a blank field). The fixed message
 * is what the editor matches to show its own text, as for the contact cap.
 */
export const ShelterDescriptionInputSchema = z
  .object({
    uk: ShelterDescriptionTextSchema,
    en: z
      .object({ text: ShelterDescriptionTextSchema, provenance: TextProvenanceSchema })
      .nullable(),
  })
  .superRefine((description, ctx) => {
    withinShelterDescriptionLimit(description.uk, ["uk"], ctx);
    if (description.en !== null) {
      withinShelterDescriptionLimit(description.en.text, ["en", "text"], ctx);
    }
  })
  .nullable();
export type ShelterDescriptionInput = z.infer<typeof ShelterDescriptionInputSchema>;

/**
 * The same check as the description's, for the pet card's shorter texts:
 * each language against its own field's cap, counted as a reader sees them
 * (`characterCount`, K-B2). The caps live in domain beside the schemas they
 * bound, as the description's does.
 */
const withinCharacterLimit = (
  max: number,
  what: string,
  text: LocalizedText,
  path: readonly PropertyKey[],
  ctx: z.RefinementCtx,
) => {
  const languages: [string, readonly PropertyKey[]][] = [[text.uk, ["uk"]]];
  if (text.en !== null) languages.push([text.en.text, ["en", "text"]]);
  for (const [value, at] of languages) {
    const characters = characterCount(value);
    if (characters > max) {
      ctx.addIssue({
        code: "custom",
        path: [...path, ...at],
        message: `${what} is ${characters} characters; the maximum is ${max}`,
      });
    }
  }
};

const TemperamentInputSchema = TemperamentSchema.superRefine((temperament, ctx) => {
  temperament.forEach((entry, index) => {
    if (entry.kind === "custom") {
      withinCharacterLimit(
        TEMPERAMENT_CUSTOM_MAX_CHARACTERS,
        "Custom temperament",
        entry.text,
        [index, "text"],
        ctx,
      );
    }
  });
});

const AnimalColourInputSchema = AnimalColourSchema.superRefine((colour, ctx) => {
  if (colour.kind === "custom") {
    withinCharacterLimit(
      COAT_COLOUR_CUSTOM_MAX_CHARACTERS,
      "Custom colour",
      colour.text,
      ["text"],
      ctx,
    );
  }
});

const MedicalNotesInputSchema = LocalizedTextSchema.superRefine((notes, ctx) => {
  withinCharacterLimit(MEDICAL_NOTES_MAX_CHARACTERS, "Medical notes", notes, [], ctx);
});

// ─── shelter.profile ────────────────────────────────────────────────────────

const shelterProfileRead = kabinet.$meta(shelterRead).output(KabinetShelterViewSchema);
const shelterProfileWrite = shelterWriteProcedure.output(KabinetShelterViewSchema);

export const shelterProfileContract = {
  get: shelterProfileRead.input(empty).errors(shelterScopedErrors),
  updateContact: shelterProfileWrite
    .input(z.strictObject({ contact: ShelterContactInputSchema, expectedVersion }))
    .errors(shelterCasErrors),
  updateDescription: shelterProfileWrite
    .input(z.strictObject({ description: ShelterDescriptionInputSchema, expectedVersion }))
    .errors(shelterCasErrors),
  /** The organisation kind: set or changed, never cleared back to unset. */
  updateOrganisationKind: shelterProfileWrite
    .input(z.strictObject({ organisationKind: OrganisationKindSchema, expectedVersion }))
    .errors(shelterCasErrors),
  /** The provider is derived from the URL on the server (`donationProviderOf`), never sent. */
  /**
   * Name and base city, the two fields adopters see that a shelter could not change itself
   * before self-registration (§4). A rename is instant and logged (D4); a city change moves the
   * animals that follow the shelter's city, as the operator's address change does (P0-5).
   */
  updateIdentity: shelterProfileWrite
    .input(
      z
        .strictObject({
          displayName: ShelterDisplayNameInputSchema.optional(),
          cityId: CityIdSchema.optional(),
          expectedVersion,
        })
        .refine((input) => input.displayName !== undefined || input.cityId !== undefined, {
          message: "Empty update",
        }),
    )
    .errors({ ...shelterCasErrors, CITY_LOCKED: apiErrors.CITY_LOCKED }),
  /** The provider is derived from the URL on the server (`donationProviderOf`), never sent. */
  proposeDonation: shelterProfileWrite
    .input(z.strictObject({ url: DonationProposalUrlSchema }))
    .errors({ ...shelterScopedErrors, AWAITING_APPROVAL: apiErrors.AWAITING_APPROVAL }),
  cancelDonationProposal: shelterProfileWrite.input(empty).errors(shelterScopedErrors),
  pause: shelterProfileWrite
    .input(z.strictObject({ reason: PauseReasonInputSchema }))
    .errors({ ...shelterScopedErrors, ILLEGAL_TRANSITION: apiErrors.ILLEGAL_TRANSITION }),
  resume: shelterProfileWrite
    .input(empty)
    .errors({ ...shelterScopedErrors, ILLEGAL_TRANSITION: apiErrors.ILLEGAL_TRANSITION }),
};

export const shelterVerificationContract = {
  /** Resubmits the evidence already on file (H2-2); a shelter never uploads evidence itself. */
  requestReview: shelterProfileWrite
    .input(empty)
    .errors({ ...shelterScopedErrors, ILLEGAL_TRANSITION: apiErrors.ILLEGAL_TRANSITION }),
};

// ─── shelter.history ────────────────────────────────────────────────────────

/**
 * The shelter's own history (RG-Q8), newest first. Side-effect-free (RS-Q1):
 * expired-invitation clean-up never runs on this read.
 */
export const shelterHistoryContract = {
  list: kabinet
    .$meta(shelterRead)
    .input(z.strictObject({ cursor: KabinetCursorSchema.nullable(), limit: kabinetPageSizeSchema }))
    .output(
      z.object({
        items: z.array(ShelterHistoryItemViewSchema).readonly(),
        nextCursor: KabinetCursorSchema.nullable(),
      }),
    )
    .errors({ ...shelterScopedErrors, INVALID_CURSOR: apiErrors.INVALID_CURSOR }),
};

// ─── shelter.animals ────────────────────────────────────────────────────────

/**
 * An age as K3's form gives it (D3, Oleksii: "keep the chosen «Станом на»
 * date"): calendar dates, no time of day, as a date input yields them. A
 * birth date is stored at day precision; a range or a bucket is stored with
 * `asOf` as its `declaredAt`, the date the shelter made the estimate, not the
 * save time. The handler refuses a date after today in Kyiv or more than
 * thirty years back (`ageDateProblem`, `AGE_DATE_OUT_OF_RANGE`): that needs
 * the server's clock, which a schema doesn't have. `declared_bucket` stays
 * accepted: a legacy animal re-saved, or a page loaded before ranges shipped.
 */
export const AgeEstimateInputSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("birth_date"), date: CalendarDateSchema }),
  z.strictObject({
    kind: z.literal("declared_bucket"),
    bucket: AgeBucketSchema,
    asOf: CalendarDateSchema,
  }),
  z.strictObject({
    kind: z.literal("declared_range"),
    range: DeclaredAgeRangeSchema,
    asOf: CalendarDateSchema,
  }),
]);
export type AgeEstimateInput = z.infer<typeof AgeEstimateInputSchema>;

/**
 * What K3 can change. Medical facts arrive as a bare state; the server builds
 * the shelter-declared attestation and refuses to overwrite a registry one.
 * `documentReadiness` is in no kabinet input (proposal §1.7). Photos have
 * their own procedures (`shelter.photos.*`, below); a foster location waits
 * for a write path through `cityPublicLocationOf`.
 *
 * Only the description can be cleared (null), and only on a draft (F-B1): a
 * listed animal answers `LISTING_FACT_REQUIRED`. A size or an age bucket is a
 * segmented choice with no "unselected" once made, so `size: null` and
 * `age: null` stay BAD_REQUEST (decision taken T4). Fur is the exception
 * that can go back to null (DR1-D10): «Не вказано» is a complete answer, not
 * a gap, so a shelter that guessed can take the guess back. Colour and the
 * medical note clear to null the same way, on any listing kind, and a
 * temperament clears to `[]`: none of the three is a listing fact.
 */
export const AnimalPatchSchema = z
  .strictObject({
    name: AnimalNameInputSchema,
    species: AnimalSpeciesSchema,
    sex: AnimalSexSchema,
    size: SizeBucketSchema,
    coatLength: CoatLengthSchema.nullable(),
    colour: AnimalColourInputSchema.nullable(),
    age: AgeEstimateInputSchema,
    description: AnimalDescriptionInputSchema.nullable(),
    temperament: TemperamentInputSchema,
    vaccination: MedicalDeclarationInputSchema,
    spayNeuter: MedicalDeclarationInputSchema,
    medicalNotes: MedicalNotesInputSchema.nullable(),
    /** «Де зараз тварина» (§12.2). */
    location: AnimalLocationSchema,
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, { message: "Empty patch" });

/**
 * A listing move a shelter asks for, without its instant: the server stamps
 * `at`, so a client clock can't reorder a listing's history. `confirm` and
 * `undo_confirm` have their own procedures because they carry the undo window.
 */
export const KabinetListingEventInputSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("publish") }),
  z.strictObject({ type: z.literal("reserve") }),
  z.strictObject({ type: z.literal("release") }),
  /** Absent is "shown" (the checkbox's default), so a tab from before the field isn't refused. */
  // TODO(2026-11-30): make `showcase` required in the next release (owner).
  z.strictObject({ type: z.literal("adopt"), showcase: ShowcaseChoiceSchema.optional() }),
  z.strictObject({ type: z.literal("withdraw"), reason: WithdrawalReasonInputSchema }),
  z.strictObject({ type: z.literal("restore_to_draft") }),
  /** Adopted cards only: on or off the «Уже вдома» page. */
  z.strictObject({ type: z.literal("set_showcase"), showcase: ShowcaseChoiceSchema }),
]);

/**
 * Which of its animals a shelter's K2 list shows: all of them, one listing
 * kind (a filter chip), or the stale ones (N5's «Показати ці N»). One filter
 * at a time, as the screen shows one active chip. Stale is a variant of its
 * own rather than a flag beside the kind: only the two visible kinds carry a
 * confirmation that can go stale, so "stale drafts" would be a filter that
 * means nothing. It is the same cut `staleCount` counts, so the strip's
 * number and the filtered list agree.
 */
export const KabinetAnimalListFilterSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("all") }),
  z.strictObject({ kind: z.literal("listing"), listing: ListingKindSchema }),
  z.strictObject({ kind: z.literal("stale") }),
]);
export type KabinetAnimalListFilter = z.infer<typeof KabinetAnimalListFilterSchema>;

const animalRead = kabinet.$meta(shelterRead).output(KabinetAnimalViewSchema);
const animalWrite = shelterWriteProcedure.output(KabinetAnimalViewSchema);
const animalMoveErrors = {
  ...shelterScopedErrors,
  NOT_FOUND: apiErrors.NOT_FOUND,
  ILLEGAL_TRANSITION: apiErrors.ILLEGAL_TRANSITION,
} as const;

export const shelterAnimalsContract = {
  /**
   * K2: one page, most recently edited first (keyset, HS-T8), with the
   * per-kind inventory counts and the stale count for the strip, whatever
   * the filter. Rows carry inventory only (commitment #2).
   */
  list: kabinet
    .$meta(shelterRead)
    .input(
      z.strictObject({
        filter: KabinetAnimalListFilterSchema,
        cursor: KabinetCursorSchema.nullable(),
        limit: kabinetPageSizeSchema,
      }),
    )
    .output(
      z.object({
        items: z.array(KabinetAnimalRowViewSchema).readonly(),
        nextCursor: KabinetCursorSchema.nullable(),
        counts: countsBy(LISTING_KINDS),
        staleCount: z.int().nonnegative(),
      }),
    )
    .errors({ ...shelterScopedErrors, INVALID_CURSOR: apiErrors.INVALID_CURSOR }),
  byId: animalRead
    .input(animalRef)
    .errors({ ...shelterScopedErrors, NOT_FOUND: apiErrors.NOT_FOUND }),
  /**
   * A name and a species, nothing else (K-Q5, Oleksii: "name + species to
   * create"; decision taken T3). The draft starts with sex «Не записано» (D2)
   * and no size, age, description or photo; everything after goes through
   * `update` and `shelter.photos.*`. Strict: a `sex` sent here is BAD_REQUEST.
   */
  createDraft: animalWrite
    .input(z.strictObject({ name: AnimalNameInputSchema, species: AnimalSpeciesSchema }))
    .errors({ ...shelterScopedErrors, DRAFT_LIMIT_REACHED: apiErrors.DRAFT_LIMIT_REACHED }),
  /**
   * Compare-and-set on `version` (S3-T6); bumps `lastUpdatedAt` and `version`,
   * never `confirmedAt` (commitment #7) and never `photos` (RH-B3).
   */
  update: animalWrite
    .input(
      z.strictObject({
        animalId: AnimalIdSchema,
        expectedVersion: z.int().nonnegative(),
        patch: AnimalPatchSchema,
      }),
    )
    .errors({
      ...shelterCasErrors,
      NOT_FOUND: apiErrors.NOT_FOUND,
      REGISTRY_CONFIRMED: apiErrors.REGISTRY_CONFIRMED,
      LISTING_FACT_REQUIRED: apiErrors.LISTING_FACT_REQUIRED,
      AGE_DATE_OUT_OF_RANGE: apiErrors.AGE_DATE_OUT_OF_RANGE,
    }),
  /**
   * A publish answers `PUBLISH_REQUIREMENTS_UNMET` with every gap
   * (`publishReadinessOf`), and compare-and-sets on the version and photos
   * its readiness was planned on (K3-T7).
   */
  transition: animalWrite
    .input(z.strictObject({ animalId: AnimalIdSchema, event: KabinetListingEventInputSchema }))
    .errors({
      ...animalMoveErrors,
      PUBLISH_REQUIREMENTS_UNMET: apiErrors.PUBLISH_REQUIREMENTS_UNMET,
      AWAITING_APPROVAL: apiErrors.AWAITING_APPROVAL,
      CONTACT_REQUIRED: apiErrors.CONTACT_REQUIRED,
    }),
  /** «Ще шукає»: one animal per call, never bulk (commitment #7). */
  confirm: shelterWriteProcedure
    .input(animalRef)
    .output(z.object({ animal: KabinetAnimalViewSchema, undoUntil: z.date() }))
    .errors(animalMoveErrors),
  undoConfirm: animalWrite
    .input(animalRef)
    .errors({ ...animalMoveErrors, UNDO_EXPIRED: apiErrors.UNDO_EXPIRED }),
  /** Only a never-published draft (HS-Q9); anything once public is withdrawn instead. */
  deleteDraft: shelterWriteProcedure
    .input(animalRef)
    .output(emptyOutput)
    .errors({ ...animalMoveErrors, WAS_PUBLISHED: apiErrors.WAS_PUBLISHED }),
};

// ─── shelter.photos ─────────────────────────────────────────────────────────

/**
 * The largest request `/api/kabinet/*` reads, an upload included (P-Q7): 4 MiB.
 * The route refuses a larger declared `Content-Length` with 413 before any
 * session is looked up, and stops reading a body without one (chunked) at the
 * same point; oRPC's `BodyLimitPlugin` holds the same line inside the handler.
 * It sits below Next's proxy buffer (`proxyClientMaxBodySize`, 10 MB by
 * default, which truncates rather than refuses), so the proxy never hands the
 * route a cut-off body that would pass, and below the 4.5 MB request limit
 * Vercel documented for Functions (its changelog has since raised it to
 * 100 MB, K-T2; this ceiling is ours and doesn't depend on Vercel's plan).
 * A device-compressed 2000 px JPEG is far
 * smaller; the ceiling exists for the request that skipped compression.
 */
export const KABINET_MAX_BODY_BYTES = 4 * 1024 * 1024;

/**
 * The file itself: the body ceiling less headroom for the multipart framing
 * and the JSON part around the file, so a file this size always fits.
 */
export const PHOTO_UPLOAD_MAX_FILE_BYTES = KABINET_MAX_BODY_BYTES - 64 * 1024;

const photoStorageKey = z.string().min(1).max(200);

/** A photo list as the kabinet last read it: its storage keys, in order, no repeats. */
const photoKeyList = z
  .array(photoStorageKey)
  .min(1)
  .max(MAX_ANIMAL_PHOTOS)
  .readonly()
  .refine((keys) => new Set(keys).size === keys.length, { message: "Repeated photo key" });

const sameKeys = (a: readonly string[], b: readonly string[]) => {
  const sortedB = [...b].sort();
  return a.length === b.length && [...a].sort().every((key, i) => key === sortedB[i]);
};

/**
 * Photos have their own procedures (P-Q1..P-Q3), outside `update`'s patch:
 * an upload is a file, not a form field, and reorder and remove compare-and-set
 * on the photo list the screen shows (`expectedPhotoKeys`, P-Q3) rather than
 * on `version`, so a K3 form open in another tab neither blocks nor is blocked
 * by them. Each records `animal_edited` with `fields: ["photos"]` and moves
 * `lastUpdatedAt`. On a published or reserved card each also moves
 * `confirmedAt`, the date «Оновлено» counts from (RH-B7, Oleksii: "a photo
 * add, reorder or remove moves «Оновлено»", D4 option (i); commitment #7 as
 * reworded); a draft, adopted or withdrawn card carries no such date. The
 * cover is `photos[0]`: "make cover" is a reorder (P-Q9).
 */
export const shelterPhotosContract = {
  /**
   * One step (P-Q2): checked by its bytes, re-encoded without any metadata,
   * stored under a fresh random key, appended. Charged to the shelter's upload
   * limits before the file is read (P-Q12).
   */
  add: animalWrite
    .input(
      z.strictObject({
        animalId: AnimalIdSchema,
        file: z.file().max(PHOTO_UPLOAD_MAX_FILE_BYTES),
      }),
    )
    .errors({
      ...shelterScopedErrors,
      NOT_FOUND: apiErrors.NOT_FOUND,
      RATE_LIMITED: apiErrors.RATE_LIMITED,
      PHOTO_UPLOADS_UNAVAILABLE: apiErrors.PHOTO_UPLOADS_UNAVAILABLE,
      PHOTO_REJECTED: apiErrors.PHOTO_REJECTED,
      PHOTO_LIMIT_REACHED: apiErrors.PHOTO_LIMIT_REACHED,
    }),
  /** A new order of exactly the photos the screen shows; anything else changed meanwhile is CONFLICT. */
  reorder: animalWrite
    .input(
      z
        .strictObject({
          animalId: AnimalIdSchema,
          expectedPhotoKeys: photoKeyList,
          nextPhotoKeys: photoKeyList,
        })
        .refine((input) => sameKeys(input.expectedPhotoKeys, input.nextPhotoKeys), {
          message: "A reorder names exactly the photos it read",
          path: ["nextPhotoKeys"],
        }),
    )
    .errors({ ...shelterCasErrors, NOT_FOUND: apiErrors.NOT_FOUND }),
  /**
   * Takes the photo off the animal. The stored files stay where they are
   * for now - unreferenced, and either taken down manually (P-Q14,
   * `docs/onboarding-a-shelter.md`) or deleted automatically within the
   * GDPR photo-retention job's grace period (`docs/gdpr-analysis.md`,
   * R2-B1).
   */
  remove: animalWrite
    .input(
      z
        .strictObject({
          animalId: AnimalIdSchema,
          expectedPhotoKeys: photoKeyList,
          storageKey: photoStorageKey,
        })
        .refine((input) => input.expectedPhotoKeys.includes(input.storageKey), {
          message: "The photo to remove must be one the screen shows",
          path: ["storageKey"],
        }),
    )
    .errors({
      ...shelterCasErrors,
      NOT_FOUND: apiErrors.NOT_FOUND,
      PHOTOS_REQUIRED_WHILE_VISIBLE: apiErrors.PHOTOS_REQUIRED_WHILE_VISIBLE,
    }),
  /**
   * Cuts the variants again from the kept source under a new key that replaces `storageKey`: a
   * key is never written twice (CDN, shape §2). Charged like `add` only once it lands; `attention`
   * is the automatic crop. NOT_FOUND also covers a photo with no file to cut from (seed or demo).
   */
  crop: animalWrite
    .input(
      z
        .strictObject({
          animalId: AnimalIdSchema,
          expectedPhotoKeys: photoKeyList,
          storageKey: photoStorageKey,
          framing: PhotoFramingSchema,
        })
        .refine((input) => input.expectedPhotoKeys.includes(input.storageKey), {
          message: "The photo to crop must be one the screen shows",
          path: ["storageKey"],
        }),
    )
    .errors({
      ...shelterCasErrors,
      NOT_FOUND: apiErrors.NOT_FOUND,
      RATE_LIMITED: apiErrors.RATE_LIMITED,
      PHOTO_UPLOADS_UNAVAILABLE: apiErrors.PHOTO_UPLOADS_UNAVAILABLE,
      PHOTO_FRAME_REJECTED: apiErrors.PHOTO_FRAME_REJECTED,
    }),
};

// ─── shelter.logo ───────────────────────────────────────────────────────────

/**
 * The shelter's own logo (pet card PR 3b): its own procedures, outside
 * `profile`'s form fields, for the same reason `shelter.photos.*` is - an
 * upload is a file, not a form field. One nullable value rather than a list
 * (P-Q2's `add`/`reorder`/`remove` shape doesn't apply): `set` replaces
 * whatever was there, `remove` clears it back to the fallback-initials
 * avatar. `set` shares animal photos' size/type limits and upload rate
 * limit (`shelterUploadKey`, `PHOTO_UPLOAD_RATE_LIMITS`) - a decision taken,
 * not specified: a logo is rare next to animal photos, so sharing one
 * allowance costs nothing in practice and avoids a second limiter pool.
 * `remove` isn't an upload and charges nothing. Both go through
 * `tapWithRetry` (a re-read on each attempt, no client-sent
 * `expectedVersion`), the same shape `pause`/`resume`/the donation actions
 * use, not `editFromForm`'s - a file upload (or a removal) has no stale form
 * value to protect against a race on.
 */
export const shelterLogoContract = {
  set: shelterProfileWrite
    .input(z.strictObject({ file: z.file().max(PHOTO_UPLOAD_MAX_FILE_BYTES) }))
    .errors({
      ...shelterScopedErrors,
      RATE_LIMITED: apiErrors.RATE_LIMITED,
      PHOTO_UPLOADS_UNAVAILABLE: apiErrors.PHOTO_UPLOADS_UNAVAILABLE,
      PHOTO_REJECTED: apiErrors.PHOTO_REJECTED,
    }),
  remove: shelterProfileWrite.input(empty).errors(shelterScopedErrors),
};

// ─── registry (operator only) ───────────────────────────────────────────────

const shelterRef = z.strictObject({ shelterId: ShelterIdSchema });
const registryShelter = kabinet.$meta(registry).output(RegistryShelterViewSchema);
const verificationMove = registryShelter
  .input(shelterRef)
  .errors({ ...registryErrors, ILLEGAL_TRANSITION: apiErrors.ILLEGAL_TRANSITION });

export const registrySheltersContract = {
  list: kabinet
    .$meta(registry)
    .input(
      z.strictObject({
        search: z.string().trim().min(1).max(200).nullable(),
        status: VerificationStatusSchema.nullable(),
        cursor: KabinetCursorSchema.nullable(),
        limit: kabinetPageSizeSchema,
      }),
    )
    .output(
      z.object({
        items: z.array(RegistryShelterRowViewSchema).readonly(),
        nextCursor: KabinetCursorSchema.nullable(),
        counts: countsBy(VERIFICATION_STATUSES),
      }),
    )
    .errors({
      UNAUTHENTICATED: apiErrors.UNAUTHENTICATED,
      FORBIDDEN: apiErrors.FORBIDDEN,
      INVALID_CURSOR: apiErrors.INVALID_CURSOR,
    }),
  byId: registryShelter.input(shelterRef).errors(registryErrors),
  /**
   * S2 collects S4's sections in one form (H2-1); the shelter starts
   * `pending`. The output adds what became of the first admin's invitation
   * email, so S2 can show it (IN-E7).
   */
  create: kabinet
    .$meta(registry)
    .output(CreatedShelterViewSchema)
    .input(
      z.strictObject({
        // RUI4-F2: the shared rule, trimmed, required, at most 100 characters.
        displayName: ShelterDisplayNameInputSchema,
        /** The shelter's city, required on its own: the address is optional. */
        cityId: CityIdSchema,
        /** Absent and null both mean none. */
        description: ShelterDescriptionInputSchema.optional(),
        /** Null: added later through `updateVerifiedData`; approval waits for it. */
        legalEntity: ShelterLegalEntitySchema.nullable(),
        /**
         * Without `cityId`: the address is in the shelter's city by construction. No point either
         * (P0-6): nothing reads one, so the handler stores null.
         */
        exactAddress: ExactAddressSchema.omit({ cityId: true, coordinates: true }).nullable(),
        contact: ShelterContactInputSchema,
        evidence: z.array(EvidenceItemInputSchema).readonly(),
        firstAdmin: z.strictObject({ name: humanName, email: z.email() }),
      }),
    )
    .errors({
      UNAUTHENTICATED: apiErrors.UNAUTHENTICATED,
      FORBIDDEN: apiErrors.FORBIDDEN,
      INVALID_EVIDENCE: apiErrors.INVALID_EVIDENCE,
      EVIDENCE_LIMIT_REACHED: apiErrors.EVIDENCE_LIMIT_REACHED,
      // Its first admin may already have a role: a shelter, an operator grant, or a live invitation elsewhere (RG-T10).
      ADDRESS_HAS_A_ROLE: apiErrors.ADDRESS_HAS_A_ROLE,
    }),
  /**
   * The locked fields: legal entity or premises, one per call, each audited. Premises are an
   * address or, for an initiative only, foster homes (owner, 2026-11-24); a form other than an
   * initiative while in foster homes is `PREMISES_NEEDS_ADDRESS` (D5).
   */
  updateVerifiedData: registryShelter
    .input(
      z.strictObject({
        shelterId: ShelterIdSchema,
        expectedVersion,
        change: z.discriminatedUnion("field", [
          z.strictObject({ field: z.literal("legal_entity"), next: ShelterLegalEntitySchema }),
          z.strictObject({
            field: z.literal("premises"),
            next: z.discriminatedUnion("kind", [
              // No point (P0-6): the handler stores null, so a stored one goes on the next save.
              z.strictObject({
                kind: z.literal("address"),
                address: ExactAddressSchema.omit({ coordinates: true }),
              }),
              z.strictObject({ kind: z.literal("foster_homes") }),
            ]),
          }),
        ]),
      }),
    )
    .errors({
      ...registryErrors,
      CONFLICT: apiErrors.CONFLICT,
      PREMISES_NEEDS_ADDRESS: apiErrors.PREMISES_NEEDS_ADDRESS,
    }),
  /**
   * The public profile fields, each optional, each changed one its own
   * history line. `displayName` is the rename (R-UI 4; RU-Q8's option A,
   * "`displayName` in `updateProfile` plus a `display_name_changed` history
   * kind", which Oleksii's answer 8 accepted, verbatim: "Yes: rename as
   * R-UI 4, with a history line."), checked by the same rule as create's
   * (`ShelterDisplayNameInputSchema`: trimmed, then required, at most 100
   * characters, RUI4-F2), so a name S2 accepts is a name a rename accepts and
   * the other way round. Only the operator renames: no `shelter.*` input
   * carries a name.
   */
  updateProfile: registryShelter
    .input(
      z
        .strictObject({
          shelterId: ShelterIdSchema,
          expectedVersion,
          displayName: ShelterDisplayNameInputSchema.optional(),
          contact: ShelterContactInputSchema.optional(),
          /** Undefined = unchanged, null = clear. */
          description: ShelterDescriptionInputSchema.optional(),
          /** The weekly «непідтверджені картки» email: undefined = unchanged. */
          weeklyReminder: z.enum(["on", "off"]).optional(),
        })
        .refine(
          (input) =>
            input.displayName !== undefined ||
            input.contact !== undefined ||
            input.description !== undefined ||
            input.weeklyReminder !== undefined,
          { message: "Nothing to update" },
        ),
    )
    .errors({ ...registryErrors, CONFLICT: apiErrors.CONFLICT }),
  /** «Видалити притулок»: the dialog's live counts when it opens (owner, 2026-11-20). */
  deletionCounts: kabinet
    .$meta(registry)
    .input(shelterRef)
    .output(ShelterDeletionCountsSchema)
    .errors(registryErrors),
  /**
   * Deletes the shelter and everything of it, for good (owner, 2026-11-20: any shelter). Carries
   * the name as typed (trimmed, then compared exactly) and the counts the dialog showed; the
   * server re-checks both under its lock and answers `counts_changed` or `name_mismatch` instead.
   */
  delete: kabinet
    .$meta(registry)
    .input(
      z.strictObject({
        shelterId: ShelterIdSchema,
        typedName: z.string().max(200),
        counts: ShelterDeletionCountsSchema,
      }),
    )
    .output(ShelterDeletionResultSchema)
    .errors(registryErrors),
};

export const registryVerificationContract = {
  startReview: verificationMove,
  approve: registryShelter.input(shelterRef).errors({
    ...registryErrors,
    ILLEGAL_TRANSITION: apiErrors.ILLEGAL_TRANSITION,
    VERIFIED_DATA_MISSING: apiErrors.VERIFIED_DATA_MISSING,
    EVIDENCE_INSUFFICIENT: apiErrors.EVIDENCE_INSUFFICIENT,
  }),
  reinstate: verificationMove,
  /** The note is required here (H2-4) and shown to the shelter verbatim (K5). */
  reject: registryShelter
    .input(
      z.strictObject({
        shelterId: ShelterIdSchema,
        reason: z.strictObject({ code: OfferedRejectionCodeSchema, note: OperatorNoteSchema }),
      }),
    )
    .errors({ ...registryErrors, ILLEGAL_TRANSITION: apiErrors.ILLEGAL_TRANSITION }),
  suspend: registryShelter
    .input(
      z.strictObject({
        shelterId: ShelterIdSchema,
        reason: z.strictObject({ code: OfferedSuspensionCodeSchema, note: OperatorNoteSchema }),
      }),
    )
    .errors({ ...registryErrors, ILLEGAL_TRANSITION: apiErrors.ILLEGAL_TRANSITION }),
  resubmit: registryShelter
    .input(
      z.strictObject({
        shelterId: ShelterIdSchema,
        evidence: z.array(EvidenceItemInputSchema).readonly(),
      }),
    )
    .errors({
      ...registryErrors,
      ILLEGAL_TRANSITION: apiErrors.ILLEGAL_TRANSITION,
      INVALID_EVIDENCE: apiErrors.INVALID_EVIDENCE,
      EVIDENCE_LIMIT_REACHED: apiErrors.EVIDENCE_LIMIT_REACHED,
    }),
  /**
   * Appends evidence while pending or under review. Not a verification move:
   * no status change, so it is not an FSM event and has no ILLEGAL_TRANSITION.
   * Duplicates are dropped (same kind and key field, `evidenceDuplicateKey`),
   * so a repeat call is idempotent. Operator only; the shelter never sees it.
   */
  addEvidence: registryShelter
    .input(
      z.strictObject({
        shelterId: ShelterIdSchema,
        evidence: z
          .array(EvidenceItemInputSchema)
          .min(1)
          .max(MAX_EVIDENCE_ITEMS_PER_ADD)
          .readonly(),
      }),
    )
    .errors({
      ...registryErrors,
      INVALID_EVIDENCE: apiErrors.INVALID_EVIDENCE,
      EVIDENCE_NOT_EDITABLE: apiErrors.EVIDENCE_NOT_EDITABLE,
      EVIDENCE_LIMIT_REACHED: apiErrors.EVIDENCE_LIMIT_REACHED,
    }),
};

/**
 * Listing before verification (owner, 2026-11-04), operator only and beside the verification
 * moves: not FSM events. Allow records a written note for the second period; a third is refused.
 */
export const registryEarlyListingContract = {
  allow: registryShelter
    .input(
      z.strictObject({
        shelterId: ShelterIdSchema,
        note: OperatorNoteSchema.optional(),
      }),
    )
    .errors({ ...registryErrors, EARLY_LISTING_REFUSED: apiErrors.EARLY_LISTING_REFUSED }),
  revoke: registryShelter
    .input(shelterRef)
    .errors({ ...registryErrors, EARLY_LISTING_REFUSED: apiErrors.EARLY_LISTING_REFUSED }),
};

/**
 * The operator decides on the proposal they read (RG-Q12, Oleksii): the
 * version they read travels with the decision, and anything newer (a
 * re-proposal, a cancellation, any other write) is CONFLICT, the same rule
 * every S4 form follows.
 */
const donationDecision = z.strictObject({ shelterId: ShelterIdSchema, expectedVersion });

export const registryDonationContract = {
  /** The queue's deferred send carries a key (`DecisionKeySchema`); S4's direct click needs none. */
  approve: registryShelter
    .input(donationDecision.extend({ idempotencyKey: DecisionKeySchema.optional() }))
    .errors({
      ...registryErrors,
      CONFLICT: apiErrors.CONFLICT,
      DONATION_LINK_REFUSED: apiErrors.DONATION_LINK_REFUSED,
    }),
  reject: registryShelter
    .input(donationDecision)
    .errors({ ...registryErrors, CONFLICT: apiErrors.CONFLICT }),
  /**
   * Takes the live link away (and any waiting proposal with it) for a reason the shelter reads.
   * Versioned like the decisions: the operator removes the link they read.
   */
  remove: registryShelter
    .input(
      z.strictObject({
        shelterId: ShelterIdSchema,
        expectedVersion,
        reason: z.strictObject({ code: DonationRemovalCodeSchema, note: OperatorNoteSchema }),
      }),
    )
    .errors({ ...registryErrors, CONFLICT: apiErrors.CONFLICT }),
};

const adminRef = z.strictObject({ shelterId: ShelterIdSchema, adminId: ShelterAdminIdSchema });

export const registryAdminsContract = {
  invite: kabinet
    .$meta(registry)
    .input(z.strictObject({ shelterId: ShelterIdSchema, name: humanName, email: z.email() }))
    // The admin plus this call's email outcome, which S4 shows directly (IN-E7).
    .output(InvitedAdminViewSchema)
    .errors({ ...registryErrors, ADDRESS_HAS_A_ROLE: apiErrors.ADDRESS_HAS_A_ROLE }),
  /**
   * A resend can revive an expired invitation, so it is checked like a new
   * one (review of ee847a2, finding 1): an address that meanwhile holds a
   * role elsewhere is refused, never handed a second live invitation.
   */
  resendInvite: kabinet
    .$meta(registry)
    .input(adminRef)
    .output(
      z.object({
        invitationEmail: EmailSendOutcomeSchema,
        invitationReminder: InvitationReminderSchema,
      }),
    )
    .errors({ ...registryErrors, ADDRESS_HAS_A_ROLE: apiErrors.ADDRESS_HAS_A_ROLE }),
  remove: kabinet.$meta(registry).input(adminRef).output(emptyOutput).errors(registryErrors),
  /**
   * Which of the shelter's admin and invited addresses the email provider
   * has blocked (Oleksii, 2026-10-14, answer 4), read when S4 loads. A read:
   * it changes nothing, and unblocking stays manual in the provider (IN-E7).
   */
  blockedAddresses: kabinet
    .$meta(registry)
    .input(shelterRef)
    .output(BlockedAddressesViewSchema)
    .errors(registryErrors),
};

export const registryHistoryContract = {
  list: kabinet
    .$meta(registry)
    .input(
      z.strictObject({
        shelterId: ShelterIdSchema,
        cursor: KabinetCursorSchema.nullable(),
        limit: kabinetPageSizeSchema,
      }),
    )
    .output(
      z.object({
        items: z.array(HistoryEntryViewSchema).readonly(),
        nextCursor: KabinetCursorSchema.nullable(),
        /** The names (nominative) of the cities this page's `city_changed` lines name, by id. */
        cities: z.record(z.string(), z.string().min(1)),
      }),
    )
    .errors({ ...registryErrors, INVALID_CURSOR: apiErrors.INVALID_CURSOR }),
};

/**
 * Exported but not mounted in `registryContract`: mounting needs handlers, and
 * `implement(registryContract)` refuses a contract it cannot serve in full.
 * Deciding the same report twice to the same outcome is a success (a double
 * click); any other move off a decided report is ILLEGAL_TRANSITION.
 */
const reportDecisionSchema = z.enum(["resolved", "dismissed"]);

export const registryReportsContract = {
  list: kabinet
    .$meta(registry)
    .input(z.strictObject({ cursor: KabinetCursorSchema.nullable(), limit: kabinetPageSizeSchema }))
    .output(
      z.object({
        items: z.array(ReportGroupViewSchema).readonly(),
        nextCursor: KabinetCursorSchema.nullable(),
        openTotal: z.int().min(0),
      }),
    )
    .errors({
      UNAUTHENTICATED: apiErrors.UNAUTHENTICATED,
      FORBIDDEN: apiErrors.FORBIDDEN,
      INVALID_CURSOR: apiErrors.INVALID_CURSOR,
    }),
  setStatus: kabinet
    .$meta(registry)
    .input(z.strictObject({ id: ReportIdSchema, status: reportDecisionSchema }))
    .output(z.object({ id: ReportIdSchema, status: reportDecisionSchema }))
    .errors({ ...registryErrors, ILLEGAL_TRANSITION: apiErrors.ILLEGAL_TRANSITION }),
};

export const registrySupportContract = {
  /** A read-only view of one shelter's kabinet; every write inside it is FORBIDDEN. */
  enter: kabinet.$meta(registry).input(shelterRef).output(emptyOutput).errors(registryErrors),
};

export const kabinetSessionContract = {
  exitSupport: kabinet
    .$meta(supportExit)
    .input(empty)
    .output(emptyOutput)
    .errors({ UNAUTHENTICATED: apiErrors.UNAUTHENTICATED, FORBIDDEN: apiErrors.FORBIDDEN }),
};

/**
 * The invitation link's one write (PW-2, `docs/shelter-passwords.md` §4.2): sets the invitee's
 * password and signs them in. The token is the credential, so no session is needed. Every reason
 * the link can't be used is one `INVITE_UNUSABLE` (Oleksii, PW-2 Q1); a password the policy
 * refuses is `PASSWORD_REJECTED`, and leaves the link usable. The address is always the
 * invitation's, never one the request sends. The password is only ever hashed: it is never
 * logged, echoed or returned.
 */
export const kabinetInvitationContract = {
  acceptWithPassword: kabinet
    .$meta(invitationLink)
    .input(
      z.strictObject({
        token: z.string().min(1).max(256),
        // The policy decides the length (§3); this only bounds the body. 128 characters of up to
        // 4 UTF-16 units each (a grapheme the policy counts once can be longer still, and is then
        // refused as too long by Better Auth's second line, PW1-D17).
        password: z.string().max(1024),
      }),
    )
    .output(z.object({ kind: z.enum(["signed_in", "password_set"]) }))
    .errors({
      INVITE_UNUSABLE: apiErrors.INVITE_UNUSABLE,
      PASSWORD_REJECTED: apiErrors.PASSWORD_REJECTED,
      RATE_LIMITED: apiErrors.RATE_LIMITED,
      RATE_LIMITER_UNAVAILABLE: apiErrors.RATE_LIMITER_UNAVAILABLE,
      FORBIDDEN: apiErrors.FORBIDDEN,
    }),
};

/**
 * The place search behind the operator's city picker (nationwide N2). A kabinet POST like every
 * other call, so it sits behind the session, the same-origin check and the kabinet's per-user and
 * per-IP limits; a public GET would have needed a hole in the pre-launch gate. The query is capped,
 * the answer is capped (`PLACE_SEARCH_MAX_RESULTS`), and `regionBias` ranks an oblast first
 * without ever filtering.
 */
const PlaceSearchInputSchema = z.strictObject({
  query: z.string().max(PLACE_SEARCH_MAX_QUERY_LENGTH),
  regionBias: RegionIdSchema.nullable(),
});

export const registryCitiesContract = {
  search: kabinet
    .$meta(registry)
    .input(PlaceSearchInputSchema)
    .output(PlaceSearchResultSchema)
    .errors({ UNAUTHENTICATED: apiErrors.UNAUTHENTICATED, FORBIDDEN: apiErrors.FORBIDDEN }),
};

/**
 * The same place search for a shelter's own kabinet (owner, 2026-11-18): «Де зараз тварина» picks
 * a settlement with it. A read, so a support view may search too; a per-user limit of its own
 * beside the kabinet's (`RATE_LIMITED`).
 */
export const shelterCitiesContract = {
  search: kabinet
    .$meta(shelterRead)
    .input(PlaceSearchInputSchema)
    .output(PlaceSearchResultSchema)
    .errors({ ...shelterScopedErrors, RATE_LIMITED: apiErrors.RATE_LIMITED }),
};

// ─── registry.applications (self-registration, 2026-11-18) ──────────────────

const applicationDecision = { shelterId: ShelterIdSchema, expectedVersion };

/**
 * «Схвалити й підтвердити» (owner, 2026-12-22): a registered form only, so an initiative, which
 * needs a reference or an ongoing-work record (§6 a′), has no input here. The legal name is also
 * the ЄДР entry's name; the registration date is a calendar day, as evidence dates are.
 */
const QueueLegalEntityInputSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("registered_ngo"),
    legalName: z.string().trim().min(1).max(EVIDENCE_NAME_MAX_LENGTH),
    edrpou: EdrpouSchema,
    registeredOn: CalendarDateSchema,
  }),
  z.strictObject({
    kind: z.literal("sole_proprietor"),
    legalName: z.string().trim().min(1).max(EVIDENCE_NAME_MAX_LENGTH),
    edrpou: EdrpouSchema,
  }),
]);

/**
 * The operator's queue (§3). Decisions are conditional on the status read (`WHERE status =
 * 'application'`), so a second tab or a double click answers `already_decided`; the version
 * travels with the decision like every S4 form, so an applicant's edit since is CONFLICT.
 */
export const registryApplicationsContract = {
  list: kabinet
    .$meta(registry)
    .input(empty)
    .output(ApplicationsQueueViewSchema)
    .errors(registryErrors),
  /** «Схвалити»: to `pending` with the first early-listing period (P0-1 (A)). */
  accept: kabinet
    .$meta(registry)
    .input(z.strictObject({ ...applicationDecision, idempotencyKey: DecisionKeySchema }))
    .output(ApplicationDecisionResultSchema)
    .errors({ ...registryErrors, CONFLICT: apiErrors.CONFLICT }),
  /**
   * Accept, start the review, record the legal data, the premises and two evidence items, and
   * approve, as one compare-and-set write with the history lines the separate steps write. The
   * only mail is the «verified» one. The evidence must meet `approvalGaps`: `openSourcesChecked`
   * false (or an application with no link) leaves the open-sources item out, so it is refused.
   */
  acceptAndVerify: kabinet
    .$meta(registry)
    .input(
      z.strictObject({
        ...applicationDecision,
        idempotencyKey: DecisionKeySchema,
        legalEntity: QueueLegalEntityInputSchema,
        street: z.string().trim().min(1).max(EVIDENCE_ADDRESS_MAX_LENGTH),
        openSourcesChecked: z.boolean(),
      }),
    )
    .output(ApplicationDecisionResultSchema)
    .errors({
      ...registryErrors,
      CONFLICT: apiErrors.CONFLICT,
      VERIFIED_DATA_MISSING: apiErrors.VERIFIED_DATA_MISSING,
      EVIDENCE_INSUFFICIENT: apiErrors.EVIDENCE_INSUFFICIENT,
    }),
  /** «Відхилити» with a preset reason (A5); «Інше» needs its text. */
  reject: kabinet
    .$meta(registry)
    .input(z.strictObject({ ...applicationDecision, reason: ApplicationRejectionReasonSchema }))
    .output(ApplicationDecisionResultSchema)
    .errors({ ...registryErrors, CONFLICT: apiErrors.CONFLICT }),
};
