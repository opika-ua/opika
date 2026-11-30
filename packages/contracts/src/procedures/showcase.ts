import { oc } from "@orpc/contract";
import { z } from "zod";
import { apiErrors } from "../errors";
import { CityLabelViewSchema } from "../views/shelter";
import { ShowcaseCardViewSchema } from "../views/showcase";
import { galleryPageSchema, galleryPageSizeSchema } from "./pagination";

const countSchema = z.int().nonnegative();

/**
 * Numbered pages like the gallery's, never a keyset cursor: a cursor would carry the ordering
 * key, which on a first show is the exact adoption instant (owner, 2026-11-30).
 */
export const ShowcaseListInputSchema = z.object({
  page: galleryPageSchema,
  pageSize: galleryPageSizeSchema,
});

/**
 * `empty` is the page's 404. `indexable` is measured on every shown animal, not this page,
 * against `MIN_INDEXED_SHOWCASE_ANIMALS`, on the server so the page and the sitemap agree.
 */
export const ShowcaseListOutputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("empty") }),
  z.object({
    kind: z.literal("listed"),
    indexable: z.boolean(),
    animals: z.array(ShowcaseCardViewSchema).readonly(),
    cityLabels: z.array(CityLabelViewSchema).readonly(),
    totalPages: countSchema,
    /** The page served, clamped to the last real one, as on `gallery.list`. */
    page: z.int().positive(),
  }),
]);

export const showcaseListContract = oc
  .input(ShowcaseListInputSchema)
  .output(ShowcaseListOutputSchema)
  .errors({
    RATE_LIMITED: apiErrors.RATE_LIMITED,
  });
