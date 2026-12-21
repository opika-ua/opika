import {
  AgeBucketSchema,
  AnimalSexSchema,
  AnimalSpeciesSchema,
  CityIdSchema,
  DEFAULT_GALLERY_SORT,
  EVERYONE_SCOPE,
  FeedFilterDimensionSchema,
  FeedFiltersSchema,
  GalleryScopeSchema,
  GallerySortSchema,
  RegionIdSchema,
  ShelterIdSchema,
  SizeBucketSchema,
} from "@opika/domain";
import { oc } from "@orpc/contract";
import { z } from "zod";
import { apiErrors } from "../errors";
import { FeedCardViewSchema } from "../views/animal";
import { CityLabelViewSchema, ShelterSummaryViewSchema } from "../views/shelter";
import { galleryPageSchema, galleryPageSizeSchema } from "./pagination";

const countSchema = z.int().nonnegative();

/**
 * The gallery sends a page number, needs totals to draw page links at all, and
 * is identical for every visitor so it can be server-rendered and crawled.
 */
export const GalleryListInputSchema = z.object({
  filters: FeedFiltersSchema,
  sort: GallerySortSchema.default(DEFAULT_GALLERY_SORT),
  page: galleryPageSchema,
  pageSize: galleryPageSizeSchema,
  /**
   * `{ kind: "shelter" }` lists one shelter's animals for its public page.
   * Defaults to everyone, so every caller that predates the shelter page sends
   * exactly what it sent before. A shelter that isn't publicly listed (unknown,
   * unverified, suspended, paused) gets an empty page that doesn't say why:
   * the reason is the shelter's, and `shelters.byId` has already answered
   * `NOT_FOUND` for it on the page that asks.
   */
  scope: GalleryScopeSchema.default(EVERYONE_SCOPE),
});

export const GalleryListOutputSchema = z.object({
  /**
   * The same view the deck's cards use. The gallery card needs no field the
   * deck card does not already project through `pick`, so a second view schema
   * would be a second thing to keep in step with `AnimalSchema`.
   */
  items: z.array(FeedCardViewSchema).readonly(),

  /**
   * The cities the page's cards are in, one label each: views carry only a `cityId`, and the page
   * names the place from here instead of from a settlement list.
   */
  cityLabels: z.array(CityLabelViewSchema).readonly(),

  /**
   * Every animal matching the filters, not just this page, and truthful past
   * the navigable bound: the surface must never report finding fewer animals
   * than it found.
   */
  totalMatching: countSchema,

  /** Distinct shelters across the whole match set - the second half of the
   * result line, and a genuinely different aggregate from `totalMatching`. */
  totalShelters: countSchema,

  /** Pages that can actually be navigated to, which is `totalMatching` capped
   * at the navigable bound and divided by `pageSize`. Zero when nothing
   * matches. */
  totalPages: countSchema,

  /**
   * The page actually served, which is not always the page requested: a link
   * shared before some animals were adopted resolves to the last real page
   * rather than to an error or a silent bounce to the start, and a page past
   * the navigable bound resolves to the deepest page that bound permits.
   * Never greater than `totalPages` unless nothing matches at all.
   *
   * Sent rather than left for the caller to recompute from `page` and
   * `totalPages`. The caller has to *say* which page it is showing and which
   * one was asked for, and a clamp re-derived on the client is a second
   * implementation of a server rule that can disagree with it.
   */
  page: z.int().positive(),
});

export const galleryListContract = oc
  .input(GalleryListInputSchema)
  .output(GalleryListOutputSchema)
  .errors({
    RATE_LIMITED: apiErrors.RATE_LIMITED,
  });

/**
 * How many more animals dropping one filter would show.
 *
 * A list rather than one nullable field per dimension, because the answer only
 * exists for a dimension the caller actually constrained - there is no "remove
 * the size filter" suggestion to make when no size filter is applied, and a
 * null meaning "not applicable" is a shape that invites being rendered as
 * "+0". The dimension names are `FeedFilters`' own, so acting on a suggestion
 * is a typed edit to the filter set rather than a mapping table.
 */
export const GalleryRelaxationSchema = z.object({
  dimension: FeedFilterDimensionSchema,
  /** `withoutThisDimension - current`. Always the *gain*, never the total. */
  additional: countSchema,
});
export type GalleryRelaxation = z.infer<typeof GalleryRelaxationSchema>;

export const GalleryRelaxationCountsInputSchema = z.object({
  filters: FeedFiltersSchema,
  /** The list's sort: one sort lists fewer cards than the other, so the counts follow it. */
  sort: GallerySortSchema.default(DEFAULT_GALLERY_SORT),
  /** As on `gallery.list`: one shelter's animals for its page, everyone by default. */
  scope: GalleryScopeSchema.default(EVERYONE_SCOPE),
});

export const GalleryRelaxationCountsOutputSchema = z.object({
  /** Matches under the filters exactly as given - the number the no-match
   * state is explaining, and the baseline every `additional` is measured
   * against. */
  current: countSchema,
  /** Ordered by `additional`, descending: the most useful suggestion first. */
  relaxations: z.array(GalleryRelaxationSchema).readonly(),
});

/**
 * Its own procedure rather than more fields on `gallery.list`, because it
 * answers the question that only arises when there is no page of results to
 * carry an answer on - and it is a different query, a single scan with one
 * `COUNT(*) FILTER (...)` per constrained dimension, not a reuse of the page
 * fetch.
 */
export const galleryRelaxationCountsContract = oc
  .input(GalleryRelaxationCountsInputSchema)
  .output(GalleryRelaxationCountsOutputSchema)
  .errors({
    RATE_LIMITED: apiErrors.RATE_LIMITED,
  });

export const GalleryFacetCountsInputSchema = z.object({
  filters: FeedFiltersSchema,
  /** The list's sort: one sort lists fewer cards than the other, so the counts follow it. */
  sort: GallerySortSchema.default(DEFAULT_GALLERY_SORT),
  /**
   * The same scope as `gallery.list`: `{ kind: "shelter" }` counts one shelter's animals only (its
   * page's filters). Defaults to everyone, so every caller that predates it is unchanged.
   */
  scope: GalleryScopeSchema.default(EVERYONE_SCOPE),
});

/**
 * Per option of each filter selector: how many animals would match if that
 * option alone were chosen on its dimension, with every other dimension's
 * filters as given. The dimension's own selection is ignored, so the counts
 * don't collapse as options are picked. Integers and option ids only.
 *
 * Species is a segmented control with no counts beside its options; `species` is there for a page that needs to know whether more than one is present.
 *
 * `cities` is every city that has a discoverable animal, and no other (the options are derived
 * from the animals, never from the settlement list), each with its label so a chip can print the
 * kind-aware name and tell two same-named settlements apart. Its `count` and `regions`' are the
 * matches with both location dimensions relaxed, so an oblast's count is the sum of its cities'.
 * `hasPage`: the city's landing page exists (a verified shelter's listed animal there, filters ignored).
 */
export const GalleryFacetCountsOutputSchema = z.object({
  cities: z
    .array(
      z.object({
        cityId: CityIdSchema,
        count: countSchema,
        label: CityLabelViewSchema,
        hasPage: z.boolean(),
      }),
    )
    .readonly(),
  regions: z.array(z.object({ regionId: RegionIdSchema, count: countSchema })).readonly(),
  ages: z.record(AgeBucketSchema, countSchema),
  sizes: z.record(SizeBucketSchema, countSchema),
  sexes: z.record(AnimalSexSchema, countSchema),
  /** The species switch's own counts (its choice ignored); a shelter page shows the switch only when both are above zero. */
  species: z.record(AnimalSpeciesSchema, countSchema),
  /**
   * Listed animals of verified shelters per species, filters and sort ignored: the species pages'
   * threshold. Required for every species (an enum-keyed record is exhaustive in Zod 4).
   */
  indexableBySpecies: z.record(AnimalSpeciesSchema, countSchema),
});
export type GalleryFacetCounts = z.infer<typeof GalleryFacetCountsOutputSchema>;

/** One grouped scan for all four selectors, read with the page that renders them. */
export const galleryFacetCountsContract = oc
  .input(GalleryFacetCountsInputSchema)
  .output(GalleryFacetCountsOutputSchema)
  .errors({
    RATE_LIMITED: apiErrors.RATE_LIMITED,
  });

/** The same filters, sort and scope as `gallery.list`: the counts are of its matches. */
export const GalleryOrganisationCountsInputSchema = GalleryFacetCountsInputSchema;

/**
 * Each shelter with a match, how many it has, most first and then by name: summed, the list's
 * `totalMatching`; counted, its `totalShelters`. The name only, picked like a card's.
 */
export const GalleryOrganisationCountsOutputSchema = z
  .array(
    z.object({
      shelterId: ShelterIdSchema,
      displayName: ShelterSummaryViewSchema.shape.displayName,
      count: z.int().positive(),
    }),
  )
  .readonly();
export type GalleryOrganisationCounts = z.infer<typeof GalleryOrganisationCountsOutputSchema>;

/** One grouped scan over `gallery.list`'s predicate: the city page's intro names its organisations. */
export const galleryOrganisationCountsContract = oc
  .input(GalleryOrganisationCountsInputSchema)
  .output(GalleryOrganisationCountsOutputSchema)
  .errors({
    RATE_LIMITED: apiErrors.RATE_LIMITED,
  });
