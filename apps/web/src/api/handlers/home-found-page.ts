import { type AnimalListingState, homeFoundPageOf } from "@opika/domain";

/**
 * Whether an animal's own page answers «Уже вдома» (owner, 2026-11-24): a recent adoption the
 * shelter shows (`homeFoundPageOf`), of a card that was once public, under a shelter open now.
 * One rule for `animals.byId` and the «Уже вдома» page's links, so a card never leads to a 404.
 */
export const answersHomeFound = (
  animal: { readonly listing: AnimalListingState; readonly everServedAt: Date | null },
  shelterOpen: boolean,
  now: Date,
): boolean =>
  homeFoundPageOf(animal.listing, now) === "show" && animal.everServedAt !== null && shelterOpen;
