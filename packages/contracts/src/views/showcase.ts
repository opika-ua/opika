import {
  AnimalPhotoSchema,
  CityIdSchema,
  ListedAnimalSchema,
  PUBLIC_LISTING_LABELS,
  ShelterSchema,
} from "@opika/domain";
import { z } from "zod";

/**
 * A card on the «Уже вдома» page, built with `pick` like every public view. The month only, never
 * the adoption date, and nothing about the adopter, which the listing doesn't hold (owner,
 * 2026-11-30). The photo is required: an animal without one isn't on the page.
 */
export const ShowcaseCardViewSchema = ListedAnimalSchema.pick({
  id: true,
  name: true,
  species: true,
}).extend({
  primaryPhoto: AnimalPhotoSchema,
  /** The gallery's gate, so the gallery's label: an early-listed shelter is marked on every surface. */
  shelter: ShelterSchema.pick({ id: true, displayName: true }).extend({
    verification: z.enum(PUBLIC_LISTING_LABELS),
  }),
  /** The card's place as on the gallery card: the foster city, else the shelter's; named from `cityLabels`. */
  cityId: CityIdSchema,
  adoptedMonth: z.strictObject({ year: z.int(), month: z.int().min(1).max(12) }),
  /**
   * Where the card leads, decided on the server (`homeFoundPageOf`), so the page keeps no 90-day
   * rule: the animal's own «Уже вдома» page while it shows, the shelter's page after (owner, 2026-11-30).
   */
  link: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("animal") }),
    z.strictObject({ kind: z.literal("shelter") }),
  ]),
});
export type ShowcaseCardView = z.infer<typeof ShowcaseCardViewSchema>;
