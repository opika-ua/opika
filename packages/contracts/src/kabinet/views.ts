import {
  AnimalIdSchema,
  AnimalLocationSchema,
  AnimalPhotoSchema,
  CityIdSchema,
  CitySchema,
  ContactChannelSchema,
  DraftAnimalSchema,
  DUPLICATE_SIGNAL_KINDS,
  EmailStatusSchema,
  FreshnessSchema,
  FunnelEventKindSchema,
  LISTING_KINDS,
  ListedAnimalSchema,
  MAX_ANIMAL_PHOTOS,
  OrganisationKindSchema,
  PHOTO_SOURCE_ORIGINS,
  PhotoFramingSchema,
  PublishGapSchema,
  RegionIdSchema,
  ReportIdSchema,
  ReportKindSchema,
  ShelterAdminIdSchema,
  ShelterFacingHistoryItemSchema,
  ShelterFacingVerificationSchema,
  ShelterHistoryEntrySchema,
  ShelterIdSchema,
  type ShelterLegalEntity,
  ShelterSchema,
  VerificationStatusSchema,
} from "@opika/domain";
import { z } from "zod";

/**
 * Kabinet views (H2 S3 addendum §3). All built with `pick`, never `omit`, and
 * never `PublicShelterView` with extras bolted on: a field added to a domain
 * object reaches no kabinet screen until someone decides it should. No view
 * carries a reveal or view count (commitment #2); a contract test pins
 * each view's exact key list.
 */

/*
 * The animal views are a union of two `pick`s with one field list (F-B1,
 * decision taken T2): a draft's view may carry a null size, age or
 * description, and a listed animal's may not, so the K3 form receives the
 * same typed union the domain has, and `pick` stays the only builder. Zod
 * can't `pick` from a union, hence one list applied to each half.
 */

/**
 * K2 row: inventory only. `freshness` is null for listings an adopter can't
 * see. `age` is there so the row's meta line can print the card's age word
 * (K2 copy sheet P3); a draft's is null until the shelter gives one, and
 * `publishGaps` then names it. No `first_published_at`, not even as a flag:
 * that column is a delete guard and never leaves the server (HS-Q11).
 */
const ANIMAL_ROW_FIELDS = {
  id: true,
  name: true,
  species: true,
  sex: true,
  size: true,
  age: true,
  listing: true,
  lastUpdatedAt: true,
} as const;
const animalRowExtras = {
  coverPhoto: AnimalPhotoSchema.nullable(),
  freshness: FreshnessSchema.nullable(),
  publishGaps: z.array(PublishGapSchema).readonly(),
};
export const KabinetAnimalRowViewSchema = z.union([
  DraftAnimalSchema.pick(ANIMAL_ROW_FIELDS).extend(animalRowExtras),
  ListedAnimalSchema.pick(ANIMAL_ROW_FIELDS).extend(animalRowExtras),
]);
export type KabinetAnimalRowView = z.infer<typeof KabinetAnimalRowViewSchema>;

/** K3: every field the edit form shows, listed explicitly. */
const ANIMAL_VIEW_FIELDS = {
  id: true,
  name: true,
  species: true,
  sex: true,
  size: true,
  coatLength: true,
  age: true,
  description: true,
  photos: true,
  temperament: true,
  colour: true,
  medicalNotes: true,
  vaccination: true,
  spayNeuter: true,
  documentReadiness: true,
  listing: true,
  publicLocation: true,
  createdAt: true,
  lastUpdatedAt: true,
  version: true,
} as const;
/**
 * What a crop is cut from: `kept` (its object key, for the owning shelter's admin only; a
 * `detail_variant` origin only zooms), `variants_only` (an older photo: `{storageKey}/detail.webp`)
 * or `withheld` (a support view never receives a source key, owner's condition 2).
 */
export const PhotoCropSourceViewSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("kept"),
    objectKey: z.string().min(1),
    origin: z.enum(PHOTO_SOURCE_ORIGINS),
    width: z.int().positive(),
    height: z.int().positive(),
  }),
  z.object({ kind: z.literal("variants_only") }),
  z.object({ kind: z.literal("withheld") }),
]);
export type PhotoCropSourceView = z.infer<typeof PhotoCropSourceViewSchema>;

/** One entry per photo, in the photos' order: its frame (`attention` if never cropped) and its source. */
export const KabinetPhotoCropViewSchema = z.object({
  storageKey: z.string().min(1),
  framing: PhotoFramingSchema,
  source: PhotoCropSourceViewSchema,
});
export type KabinetPhotoCropView = z.infer<typeof KabinetPhotoCropViewSchema>;

const animalViewExtras = {
  photoCrops: z.array(KabinetPhotoCropViewSchema).max(MAX_ANIMAL_PHOTOS).readonly(),
  /** «Де зараз тварина», read from `publicLocation` by `animalLocationOf` (§12.2). */
  location: AnimalLocationSchema,
};
export const KabinetDraftAnimalViewSchema =
  DraftAnimalSchema.pick(ANIMAL_VIEW_FIELDS).extend(animalViewExtras);
export const KabinetListedAnimalViewSchema =
  ListedAnimalSchema.pick(ANIMAL_VIEW_FIELDS).extend(animalViewExtras);
export const KabinetAnimalViewSchema = z.union([
  KabinetDraftAnimalViewSchema,
  KabinetListedAnimalViewSchema,
]);
export type KabinetDraftAnimalView = z.infer<typeof KabinetDraftAnimalViewSchema>;
export type KabinetListedAnimalView = z.infer<typeof KabinetListedAnimalViewSchema>;
export type KabinetAnimalView = KabinetDraftAnimalView | KabinetListedAnimalView;

/**
 * Whether the operator lets this shelter's cards be public before verification, as the shelter
 * is told: it may see the end date (N13), the public never does. Derived at read from the stored
 * permission and the status: `ended` once the period ran out while the review is still open, so
 * the shelter can tell it from never allowed; `none` if never allowed, cleared, or the status moved on.
 */
export const KabinetEarlyListingSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  /** `daysLeft` rounds up, so the last partial day reads as one (owner, P0-1 reminder). */
  z.object({ kind: z.literal("running"), expiresAt: z.date(), daysLeft: z.int().min(1) }),
  z.object({ kind: z.literal("ended"), endedAt: z.date() }),
]);
export type KabinetEarlyListing = z.infer<typeof KabinetEarlyListingSchema>;

/**
 * How the shelter came to be. A self-registered shelter carries whether its registrant confirmed
 * the address, for the «Підтвердіть email» banner (A3) and the approval gate (D1).
 */
export const ShelterRegistrationViewSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("operator") }),
  z.object({
    source: z.literal("self_registration"),
    appliedAt: z.date(),
    email: EmailStatusSchema,
  }),
]);
export type ShelterRegistrationView = z.infer<typeof ShelterRegistrationViewSchema>;

/**
 * K4: what a shelter sees of itself. Legal entity and premises appear
 * read-only in the locked block; verification is the shelter-facing projection
 * (no evidence, no moderator ids). `version` goes out so a write can send back
 * what it read.
 */
export const KabinetShelterViewSchema = ShelterSchema.pick({
  id: true,
  displayName: true,
  description: true,
  organisationKind: true,
  legalEntity: true,
  premises: true,
  contact: true,
  donation: true,
  pendingDonation: true,
  logo: true,
  version: true,
}).extend({
  /** The shelter's city on its own, since the address that used to carry it may be missing. */
  cityId: CityIdSchema,
  verification: ShelterFacingVerificationSchema,
  earlyListing: KabinetEarlyListingSchema,
  registration: ShelterRegistrationViewSchema,
});
export type KabinetShelterView = z.infer<typeof KabinetShelterViewSchema>;

/**
 * S1 row. `animalCount` is inventory, which is allowed; it is not engagement.
 *
 * `admins` and `donationPending` (Oleksii, R-UI answer 2, verbatim: "Yes: add
 * the admins count (signed in / invited) and the donationPending flag to the
 * list row, in one query (no N+1)."). `admins` counts as S4's admin list
 * does: `joined` is the members, `invited` every address with a pending
 * invitation and no membership, expired invitations included (S4 offers a
 * resend for those), each address once. `donationPending` says why a verified
 * shelter can sort first: a proposed link is waiting for the operator's
 * decision (the list's rank already counts it).
 */
export const RegistryShelterRowViewSchema = ShelterSchema.pick({
  id: true,
  displayName: true,
  createdAt: true,
}).extend({
  status: VerificationStatusSchema,
  cityId: CityIdSchema,
  animalCount: z.int().nonnegative(),
  admins: z.object({ joined: z.int().nonnegative(), invited: z.int().nonnegative() }),
  donationPending: z.boolean(),
});
export type RegistryShelterRowView = z.infer<typeof RegistryShelterRowViewSchema>;

export const ShelterAdminViewSchema = z.object({
  id: ShelterAdminIdSchema,
  name: z.string().min(1),
  email: z.email(),
  invite: z.discriminatedUnion("status", [
    z.object({ status: z.literal("pending"), expiresAt: z.date() }),
    z.object({ status: z.literal("accepted") }),
  ]),
});
export type ShelterAdminView = z.infer<typeof ShelterAdminViewSchema>;

/**
 * Why an email was not handed to the provider for delivery. Provider-neutral
 * names: the provider's own codes are mapped in the app's email module.
 */
export const EMAIL_BLOCK_REASONS = [
  "unsubscribed",
  "hard_bounce",
  "spam_complaint",
  "admin_blocked",
] as const;

/**
 * What became of one operator-triggered invitation email (IN-E7, Oleksii,
 * 2026-10-14: "the operator UI shows the send result directly"). The
 * operator typed the address, so reporting it leaks nothing.
 *
 * `sent` means the provider accepted it, not that it reached an inbox: no
 * provider can say that synchronously. Its `blockCheck` says whether the
 * block list was actually read first: `clear` means the address was looked
 * up and isn't on it; `unknown` means the lookup failed, timed out, or the
 * list was too long to read, and the email went anyway (IN-E11). A provider
 * accepts a send to a blocked address and then drops it (IN-E7), so `unknown`
 * is exactly the case where `sent` may not arrive, and the operator is told
 * so rather than shown a plain `sent`. `blocked` means the provider holds the
 * address on its block list, so nothing was sent; `failed` means the provider
 * refused or didn't answer (`provider_error`), or the text was still a
 * placeholder in production (`copy_pending`, IN-Q5). The invitation itself is
 * written either way; a resend retries the email.
 */
export const EmailSendOutcomeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("sent"), blockCheck: z.enum(["clear", "unknown"]) }),
  z.object({ kind: z.literal("blocked"), reason: z.enum(EMAIL_BLOCK_REASONS) }),
  z.object({ kind: z.literal("failed"), reason: z.enum(["provider_error", "copy_pending"]) }),
]);
export type EmailSendOutcome = z.infer<typeof EmailSendOutcomeSchema>;

/**
 * After an invitation email is handed to the provider, the operator is
 * reminded to tell the shelter personally (IN-E6/IN-E13): the delivery test's
 * invite landed in Gmail's Promotions tab, so a volunteer may never see it
 * unless someone says where to look. `text` is the app's catalogue string
 * with the sending address filled in, so the operator can paste it as is.
 *
 * Present on every `sent`, `blockCheck: "unknown"` included: the email did
 * go, and an unchecked send is the case most in need of a personal word.
 * Null when nothing was sent (`blocked`, `failed`): there is nothing to point
 * the shelter at.
 */
export const InvitationReminderSchema = z
  .object({ kind: z.literal("tell_personally"), text: z.string().min(1) })
  .nullable();
export type InvitationReminder = z.infer<typeof InvitationReminderSchema>;

/** `registry.admins.invite`: the admin, plus what became of this call's email and the reminder that follows a send. */
export const InvitedAdminViewSchema = ShelterAdminViewSchema.extend({
  invitationEmail: EmailSendOutcomeSchema,
  invitationReminder: InvitationReminderSchema,
});
export type InvitedAdminView = z.infer<typeof InvitedAdminViewSchema>;

/**
 * `registry.admins.blockedAddresses` (Oleksii, 2026-10-14, answer 4: "The
 * registry screen shows Brevo-blocked addresses by querying Brevo's
 * blocked-contacts API when the screen loads."): which of one shelter's
 * admin and invited addresses the provider holds on its block list, so the
 * operator sees a volunteer who can no longer receive sign-in emails before
 * she has to write in.
 *
 * Three answers, and an empty list belongs to only one of them:
 * - `checked`: the whole list was read; `blocked` is every match, and an
 *   empty one really means none of these addresses is blocked.
 * - `incomplete`: the list is longer than the pages read (Oleksii: "on
 *   hitting the cap, return a typed "incomplete" result, not a partial "none
 *   blocked""). `blockedSoFar` is what the read pages showed; anyone else may
 *   still be blocked.
 * - `unknown`: the list couldn't be read (Oleksii: "If Brevo is unreachable or
 *   errors, return a typed "unknown", never an empty list."), or the
 *   configured provider has no list to read (`unsupported_provider`), or
 *   it filters on a list of its own that isn't read (`provider_suppresses`:
 *   the provider drops mail to suppressed addresses, so "unknown" here does
 *   not mean "unfiltered").
 *
 * `asOf` is when the list was read: it is cached for a few minutes, so a
 * just-unblocked address may still show until then.
 */
const BlockedAddressSchema = z.object({ email: z.email(), reason: z.enum(EMAIL_BLOCK_REASONS) });
export const BlockedAddressesViewSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("checked"),
    asOf: z.date(),
    blocked: z.array(BlockedAddressSchema).readonly(),
  }),
  z.object({
    kind: z.literal("incomplete"),
    asOf: z.date(),
    blockedSoFar: z.array(BlockedAddressSchema).readonly(),
  }),
  z.object({
    kind: z.literal("unknown"),
    why: z.enum(["provider_error", "timed_out", "unsupported_provider", "provider_suppresses"]),
  }),
]);
export type BlockedAddressesView = z.infer<typeof BlockedAddressesViewSchema>;

/**
 * Listing before verification as the operator reads it (operator only). Derived at read with the
 * request's clock: `running` carries whole days left and whether the reminder window has begun,
 * `lapsed` the instant it ran out. `periodsUsed` counts earlier allowances from history, so the
 * panel knows when a note is needed (the second) and when the third is refused.
 */
export const RegistryEarlyListingSchema = z.object({
  state: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("none") }),
    z.object({
      kind: z.literal("running"),
      expiresAt: z.date(),
      daysLeft: z.int().min(1),
      remind: z.boolean(),
    }),
    z.object({ kind: z.literal("lapsed"), expiredAt: z.date() }),
  ]),
  periodsUsed: z.int().nonnegative(),
});
export type RegistryEarlyListing = z.infer<typeof RegistryEarlyListingSchema>;

/** S3/S4: operator-only, the full record including evidence and moderator ids. */
export const RegistryShelterViewSchema = ShelterSchema.pick({
  id: true,
  displayName: true,
  description: true,
  organisationKind: true,
  legalEntity: true,
  publicLocation: true,
  premises: true,
  contact: true,
  donation: true,
  pendingDonation: true,
  verification: true,
  freshnessReminderOffAt: true,
  createdAt: true,
  lastUpdatedAt: true,
  version: true,
}).extend({
  admins: z.array(ShelterAdminViewSchema).readonly(),
  earlyListing: RegistryEarlyListingSchema,
});
export type RegistryShelterView = z.infer<typeof RegistryShelterViewSchema>;

/**
 * `registry.shelters.create`: the record, plus what became of the first
 * admin's invitation email. Null when no invitation was written (the
 * first admin's address was taken by a race after the pre-check), which the
 * empty `admins` list already shows.
 */
export const CreatedShelterViewSchema = RegistryShelterViewSchema.extend({
  firstAdminInvitationEmail: EmailSendOutcomeSchema.nullable(),
  /** Null with the outcome above, and whenever that outcome isn't `sent`. */
  firstAdminInvitationReminder: InvitationReminderSchema,
});
export type CreatedShelterView = z.infer<typeof CreatedShelterViewSchema>;

/** Operator-only. Already shape-only in S2b; the history table ships with its writers. */
export const HistoryEntryViewSchema = ShelterHistoryEntrySchema;

/**
 * A line of the shelter's own history (RG-Q8): the domain projection, with no
 * evidence and no moderator ids, the operator shown by display name. A
 * contract test pins every variant's key set.
 */
export const ShelterHistoryItemViewSchema = ShelterFacingHistoryItemSchema;
export type ShelterHistoryItemView = z.infer<typeof ShelterHistoryItemViewSchema>;

/**
 * One settlement offered by the operator's place search (nationwide N2). Built with `pick`, like
 * every public view: the code, the centroid, the scope and the occupation rule stay in the
 * database. `hromada` is set only where the name needs it to be told apart from a namesake in the
 * same raion (`name_scope = shared_in_district`), so the picker never prints more than it must.
 */
export const PlaceOptionViewSchema = CitySchema.pick({
  id: true,
  kind: true,
  slug: true,
  nameScope: true,
}).extend({
  name: z.string().min(1),
  district: z.string().min(1).nullable(),
  hromada: z.string().min(1).nullable(),
  region: z.object({ id: RegionIdSchema, ukShort: z.string().min(1) }),
});
export type PlaceOptionView = z.infer<typeof PlaceOptionViewSchema>;

/** `too_short` is an answer, not an error: the picker shows its hint instead of an empty list. */
export const PLACE_SEARCH_MAX_QUERY_LENGTH = 80;
export const PLACE_SEARCH_MAX_RESULTS = 20;
export const PlaceSearchResultSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("too_short") }),
  z.object({
    kind: z.literal("results"),
    places: z.array(PlaceOptionViewSchema).max(PLACE_SEARCH_MAX_RESULTS).readonly(),
  }),
]);
export type PlaceSearchResult = z.infer<typeof PlaceSearchResultSchema>;

/** One open report as the operator reads it. Nothing about who sent it exists to show. */
export const ReportRowViewSchema = z.object({
  id: ReportIdSchema,
  kind: ReportKindSchema,
  comment: z.string().nullable(),
  createdAt: z.date(),
});

/** The operator queue is grouped by animal: one card, its open reports, oldest first. */
export const ReportGroupViewSchema = z.object({
  animal: z.object({
    id: AnimalIdSchema,
    name: z.string(),
    listingKind: z.enum(LISTING_KINDS),
  }),
  shelter: z.object({ id: ShelterIdSchema, displayName: z.string() }),
  openCount: z.int().min(1),
  reports: z.array(ReportRowViewSchema).readonly(),
});

// ─── The operator's application queue (self-registration, §3) ───────────────

/**
 * One application card, everything on the card itself (operator only). `link` is shown in full
 * with `rel="noopener noreferrer nofollow"` and never fetched by the server (§11.3); null when the
 * row has none, so that card says so instead of failing the whole queue.
 */
export const ApplicationQueueItemViewSchema = z.object({
  shelterId: ShelterIdSchema,
  version: z.int().nonnegative(),
  name: z.string().min(1),
  /** Read-only for the operator; null on a row written before registration asked for it. */
  organisationKind: OrganisationKindSchema.nullable(),
  cityId: CityIdSchema,
  appliedAt: z.date(),
  link: z.url({ protocol: /^https$/ }).nullable(),
  /** Null when the registrant left the optional contact field empty. */
  contact: ContactChannelSchema.nullable(),
  email: z.email(),
  emailStatus: EmailStatusSchema,
  duplicates: z
    .array(
      z.object({
        kind: z.enum(DUPLICATE_SIGNAL_KINDS),
        shelterId: ShelterIdSchema,
        shelterName: z.string().min(1),
      }),
    )
    .readonly(),
  drafts: z.object({ animals: z.int().nonnegative(), photos: z.int().nonnegative() }),
});
export type ApplicationQueueItemView = z.infer<typeof ApplicationQueueItemViewSchema>;

/** An accepted application still listed before verification: the 60-day reminder (P0-1). */
export const ListedUnverifiedItemViewSchema = z.object({
  shelterId: ShelterIdSchema,
  name: z.string().min(1),
  cityId: CityIdSchema,
  expiresAt: z.date(),
  daysLeft: z.int().min(1),
  remind: z.boolean(),
});
export type ListedUnverifiedItemView = z.infer<typeof ListedUnverifiedItemViewSchema>;

const LEGAL_ENTITY_KINDS = [
  "registered_ngo",
  "sole_proprietor",
  "unregistered_initiative",
] as const satisfies readonly ShelterLegalEntity["kind"][];

/** A proposed donation link waiting in the same block; decided with `registry.donation.*`. */
export const PendingDonationItemViewSchema = z.object({
  shelterId: ShelterIdSchema,
  name: z.string().min(1),
  version: z.int().nonnegative(),
  proposedUrl: z.url(),
  /**
   * The holder check S4 shows beside «Схвалити» (D3): who the account should belong to, and only
   * that (the legal or contact person's name). Null until a form is recorded; `name` null while the
   * form has no such name on file, and approval is refused then (`LEGAL_NAME_MISSING`).
   */
  legalEntity: z
    .object({ kind: z.enum(LEGAL_ENTITY_KINDS), name: z.string().min(1).nullable() })
    .nullable(),
});
export type PendingDonationItemView = z.infer<typeof PendingDonationItemViewSchema>;

/** The funnel's step counts over the window (§8), operator only, never shown to a shelter. */
export const FunnelCountsViewSchema = z.object({
  windowDays: z.int().positive(),
  counts: z
    .array(z.object({ kind: FunnelEventKindSchema, count: z.int().nonnegative() }))
    .readonly(),
});
export type FunnelCountsView = z.infer<typeof FunnelCountsViewSchema>;

/** «Заявки (N)»: oldest application first; a row that can't make a card is named by id only. */
export const ApplicationsQueueViewSchema = z.object({
  applications: z.array(ApplicationQueueItemViewSchema).readonly(),
  /** In the same oldest-first order; `appliedAt` null only if even that column can't be read. */
  unreadable: z
    .array(z.object({ shelterId: ShelterIdSchema, appliedAt: z.date().nullable() }))
    .readonly(),
  listedUnverified: z.array(ListedUnverifiedItemViewSchema).readonly(),
  pendingDonations: z.array(PendingDonationItemViewSchema).readonly(),
  funnel: FunnelCountsViewSchema,
});
export type ApplicationsQueueView = z.infer<typeof ApplicationsQueueViewSchema>;

/** A decision's outcome; a double click is `already_decided`, never a second write. */
export const ApplicationDecisionResultSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("decided"), status: VerificationStatusSchema }),
  z.object({ kind: z.literal("already_decided"), status: VerificationStatusSchema }),
  z.object({ kind: z.literal("email_unconfirmed") }),
]);
export type ApplicationDecisionResult = z.infer<typeof ApplicationDecisionResultSchema>;

/**
 * What the operator's «Видалити притулок» dialog shows when it opens (owner, 2026-11-20): every
 * card (drafts included), those the gallery shows now, and the admins. The deletion sends them
 * back and is refused if any differs under its lock.
 */
export const ShelterDeletionCountsSchema = z.object({
  animals: z.int().nonnegative(),
  published: z.int().nonnegative(),
  admins: z.int().nonnegative(),
});
export type ShelterDeletionCounts = z.infer<typeof ShelterDeletionCountsSchema>;

/**
 * The deletion's outcome. `counts_changed` carries the fresh counts, so the dialog opens again
 * with them; `name_mismatch` means the typed name is not the stored one (renamed meanwhile).
 */
export const ShelterDeletionResultSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("deleted"), name: z.string() }),
  z.object({ kind: z.literal("counts_changed"), counts: ShelterDeletionCountsSchema }),
  z.object({ kind: z.literal("name_mismatch") }),
]);
export type ShelterDeletionResult = z.infer<typeof ShelterDeletionResultSchema>;
