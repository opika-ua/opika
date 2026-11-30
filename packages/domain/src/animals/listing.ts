import { z } from "zod";
import { kyivCalendarDateOf } from "../primitives/calendar-date";

/**
 * Why an animal left the feed, kept distinct from the fact that it did.
 * "Adopted" is the outcome the product exists for and deserves to be
 * distinguishable in analytics from a listing that was simply pulled.
 */
export const WithdrawalCodeSchema = z.enum([
  "adopted_elsewhere",
  "transferred",
  "deceased",
  "listing_error",
  "other",
]);
export type WithdrawalCode = z.infer<typeof WithdrawalCodeSchema>;

/**
 * A code plus an optional note, the same shape as the three verification
 * reasons (H2-12). K2 takes a withdrawal through the reason dialog (N15),
 * whose note the row then shows («Знято … · «причина»»). The code alone
 * couldn't hold what a shelter wrote. `note` is the escape hatch that keeps
 * `other` usable without reopening the enum. Rows written before H2 keep
 * their code with `note: null` (H2-13).
 */
export const WithdrawalReasonSchema = z.object({
  code: WithdrawalCodeSchema,
  note: z.string().min(1).nullable(),
});
export type WithdrawalReason = z.infer<typeof WithdrawalReasonSchema>;

/**
 * What «Ще шукає»'s 8-second «Скасувати» needs to put back (H2-16 → B,
 * S3-Q1 → A). Oleksii, verbatim: "The undo restores the previous
 * last_confirmed_at exactly (store it, don't recompute)." `confirm` writes it
 * and every other event clears it. `confirmedAt` here is the confirmation it
 * belongs to, so a later write can be told apart from the one being undone.
 */
export const UndoableConfirmationSchema = z.object({
  previousConfirmedAt: z.date(),
  confirmedAt: z.date(),
});
export type UndoableConfirmation = z.infer<typeof UndoableConfirmationSchema>;

/**
 * Each state carries the instant it was entered, so "how long has this been
 * reserved" is answerable without a separate event log.
 *
 * `reserved` additionally carries `publishedAt` forward from the state it came
 * from - the same shape, and the same reason, as `suspended` carrying
 * `priorStatus` in the shelter verification FSM. Without it `reserved` would
 * mean both "just became unavailable" (`since`) and "has been available, and
 * waiting, since some earlier date", and a sort named longest-waiting needs
 * the second meaning. A reservation falling through must not have reset the
 * animal's wait clock in the meantime.
 *
 * `confirmedAt` (H2) is when the shelter last said this animal is still
 * looking: set on publishing, and again by each «Ще шукає» / «Ще
 * домовляються». It is what freshness measures. It lives on the two
 * variants an adopter can see, not on `Animal`, so "a draft that was
 * confirmed on some date" cannot be written down at all. Editing a listing
 * never touches it: that is `Animal.lastUpdatedAt`, which is edit time, and a
 * typo fix must not make a four-month-old card read as fresh.
 */
export const DraftListingSchema = z.object({ kind: z.literal("draft") });

const PublishedListingSchema = z.object({
  kind: z.literal("published"),
  publishedAt: z.date(),
  confirmedAt: z.date(),
  undoable: UndoableConfirmationSchema.nullable(),
});

const ReservedListingSchema = z.object({
  kind: z.literal("reserved"),
  since: z.date(),
  publishedAt: z.date(),
  confirmedAt: z.date(),
  undoable: UndoableConfirmationSchema.nullable(),
});

/** What a shelter picks for an adopted animal: on the «Уже вдома» page or not. */
export const SHOWCASE_CHOICES = ["shown", "hidden"] as const;
export const ShowcaseChoiceSchema = z.enum(SHOWCASE_CHOICES);
export type ShowcaseChoice = z.infer<typeof ShowcaseChoiceSchema>;

/**
 * Whether an adopted animal is on the public «Уже вдома» page (owner, 2026-11-30: shown by
 * default, the shelter can hide it at any time). `since` is when it was last shown, the page's
 * ordering key; no public view carries it, as on a first show it is the exact adoption instant.
 */
export const AdoptedShowcaseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("hidden") }),
  z.object({ kind: z.literal("shown"), since: z.date() }),
]);
export type AdoptedShowcase = z.infer<typeof AdoptedShowcaseSchema>;

const AdoptedListingSchema = z.object({
  kind: z.literal("adopted"),
  adoptedAt: z.date(),
  showcase: AdoptedShowcaseSchema,
});

const WithdrawnListingSchema = z.object({
  kind: z.literal("withdrawn"),
  withdrawnAt: z.date(),
  reason: WithdrawalReasonSchema,
});

/**
 * Every state a listing reaches only through `publish`, which is what makes an
 * animal "listed" (F-B1): each was complete enough to publish once, so the
 * animal union (`ListedAnimalSchema`) requires every listing fact on these and
 * allows one missing on a draft alone.
 */
export const NonDraftListingSchema = z.discriminatedUnion("kind", [
  PublishedListingSchema,
  ReservedListingSchema,
  AdoptedListingSchema,
  WithdrawnListingSchema,
]);
export type NonDraftListing = z.infer<typeof NonDraftListingSchema>;

/** The same five variants as before F-B1, now named so the animal union can refer to them. */
export const AnimalListingStateSchema = z.discriminatedUnion("kind", [
  DraftListingSchema,
  PublishedListingSchema,
  ReservedListingSchema,
  AdoptedListingSchema,
  WithdrawnListingSchema,
]);
export type AnimalListingState = z.infer<typeof AnimalListingStateSchema>;

/**
 * Feed eligibility as data, not only as a predicate.
 *
 * A query builder cannot call a TypeScript function, so persistence would
 * otherwise hand-write `IN ('published','reserved')` with no link back to
 * this file - and adding a listing state later would update the predicate while
 * the SQL kept the old list, silently. The `satisfies` makes that a build
 * failure instead.
 *
 * A reserved animal stays visible deliberately: a reservation can fall through,
 * and hiding it immediately would empty the feed faster than shelters refill it.
 */
export const DISCOVERABLE_LISTING_KINDS = [
  "published",
  "reserved",
] as const satisfies readonly AnimalListingState["kind"][];

/** The two listing states an adopter can see. */
export type DiscoverableListing = Extract<
  AnimalListingState,
  { kind: (typeof DISCOVERABLE_LISTING_KINDS)[number] }
>;

export const isDiscoverable = (listing: AnimalListingState): listing is DiscoverableListing =>
  (DISCOVERABLE_LISTING_KINDS as readonly string[]).includes(listing.kind);

/**
 * When the animal became available to adopters - the value a "longest waiting"
 * ordering sorts on, and `null` for any listing that is not offering the animal
 * to anyone.
 *
 * Deliberately *not* `lastUpdatedAt`: that is edit time, so a shelter fixing a
 * typo would make a dog that has waited four months read as freshly available.
 * Equally deliberately not `reserved.since`, which is when the animal stopped
 * being available - sorting on it would rank the longest-waiting animal in the
 * corpus as the newest the moment someone provisionally spoke for it, and
 * reserved animals stay in the feed precisely because reservations fall
 * through.
 *
 * `null` for `draft`, `adopted` and `withdrawn` because those are not in
 * `DISCOVERABLE_LISTING_KINDS`: no surface that reads this value can show
 * them, so any timestamp here would be a number that exists only to be
 * misread. Persistence stores this in a partial index restricted to the
 * discoverable kinds, so the null costs nothing there either.
 *
 * Mirrors `ageAnchorOf`: a pure derivation persistence writes into an indexed
 * column, so the sort key and the domain state cannot disagree.
 */
export const waitAnchorOf = (listing: AnimalListingState): Date | null => {
  switch (listing.kind) {
    case "published":
      return listing.publishedAt;
    case "reserved":
      // The whole point of `reserved` carrying `publishedAt`: continuous with
      // the `published` state it came from, so the transition does not move
      // the animal in this ordering at all.
      return listing.publishedAt;
    case "draft":
    case "adopted":
    case "withdrawn":
      return null;
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled variant; unreachable at runtime */
    default: {
      const unreachable: never = listing;
      return unreachable;
    }
  }
};

/** The showcase built from a shelter's choice at `at`. */
export const showcaseOf = (choice: ShowcaseChoice, at: Date): AdoptedShowcase =>
  choice === "shown" ? { kind: "shown", since: at } : { kind: "hidden" };

/**
 * When the animal was last put on the «Уже вдома» page, `null` when it isn't there. Mirrors
 * `waitAnchorOf`: persistence writes it into `showcase_since`, so the page's ordering key and the
 * domain state cannot disagree.
 */
export const showcaseAnchorOf = (listing: AnimalListingState): Date | null =>
  listing.kind === "adopted" && listing.showcase.kind === "shown" ? listing.showcase.since : null;

/**
 * The year and month (1–12) of an adoption on Kyiv's calendar: all the page says about when,
 * never the day (owner, 2026-11-30).
 */
export const showcaseMonthOf = (adoptedAt: Date): { year: number; month: number } => {
  const [year, month] = kyivCalendarDateOf(adoptedAt).split("-").map(Number);
  /* v8 ignore next 3 -- kyivCalendarDateOf always returns YYYY-MM-DD */
  if (year === undefined || month === undefined) {
    throw new Error("showcaseMonthOf: not a calendar date");
  }
  return { year, month };
};

/**
 * When the shelter last confirmed the animal is still looking - what
 * freshness measures, what the deck's keyset and the gallery's `freshest`
 * sort order on, and `null` for any listing no adopter can see.
 *
 * Mirrors `waitAnchorOf`: a pure derivation persistence writes into an
 * indexed column (`last_confirmed_at`), so the sort key and the domain state
 * cannot disagree.
 */
export const confirmationAnchorOf = (listing: AnimalListingState): Date | null => {
  switch (listing.kind) {
    case "published":
    case "reserved":
      return listing.confirmedAt;
    case "draft":
    case "adopted":
    case "withdrawn":
      return null;
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled variant; unreachable at runtime */
    default: {
      const unreachable: never = listing;
      return unreachable;
    }
  }
};
