import { AnimalPhotoSchema, CityIdSchema, ListedAnimalSchema, ShelterSchema } from "@opika/domain";
import { z } from "zod";

/**
 * A card on the «Вже вдома» page, built with `pick` like every public view. The month only, never
 * the adoption date, and nothing about the adopter, which the listing doesn't hold (owner,
 * 2026-11-30). The photo is required: an animal without one isn't on the page.
 */
export const ShowcaseCardViewSchema = ListedAnimalSchema.pick({
  id: true,
  name: true,
  species: true,
}).extend({
  primaryPhoto: AnimalPhotoSchema,
  shelter: ShelterSchema.pick({ id: true, displayName: true }),
  /** The card's place as on the gallery card: the foster city, else the shelter's; named from `cityLabels`. */
  cityId: CityIdSchema,
  adoptedMonth: z.strictObject({ year: z.int(), month: z.int().min(1).max(12) }),
});
export type ShowcaseCardView = z.infer<typeof ShowcaseCardViewSchema>;
