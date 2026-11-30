import {
  MIN_INDEXED_SHOWCASE_ANIMALS,
  type ShowcaseListInputSchema,
  type ShowcaseListOutputSchema,
} from "@opika/contracts";
import { showcaseRepo } from "@opika/db/repos";
import { showcaseMonthOf } from "@opika/domain";
import type { z } from "zod";
import type { AppContext } from "../context";
import { cityLabelOf } from "./city-labels";
import { answersHomeFound } from "./home-found-page";

type ShowcaseListInput = z.infer<typeof ShowcaseListInputSchema>;
type ShowcaseListOutput = z.infer<typeof ShowcaseListOutputSchema>;

/**
 * The «Уже вдома» page: one statement for the cards with their shelter and city. The adoption
 * instant becomes its month here and goes no further; the same for every visitor.
 */
export async function showcaseList(
  input: ShowcaseListInput,
  context: AppContext,
): Promise<ShowcaseListOutput> {
  const page = await showcaseRepo(context.db).list({
    page: input.page,
    pageSize: input.pageSize,
    now: context.now,
  });
  if (page.totalShown === 0) return { kind: "empty" };

  const cities = new Map(page.rows.flatMap(({ city }) => (city ? [[city.id, city] as const] : [])));
  return {
    kind: "listed",
    indexable: page.totalShown >= MIN_INDEXED_SHOWCASE_ANIMALS,
    animals: page.rows.map((row) => ({
      id: row.id,
      name: row.name,
      species: row.species,
      primaryPhoto: row.primaryPhoto,
      shelter: row.shelter,
      cityId: row.cityId,
      adoptedMonth: showcaseMonthOf(row.listing.adoptedAt),
      // The animal page's own rule, so a card never leads to a 404; every shelter here is open.
      link: { kind: answersHomeFound(row, true, context.now) ? "animal" : "shelter" },
    })),
    cityLabels: [...cities.values()].map(cityLabelOf),
    totalPages: page.totalPages,
    page: page.page,
  };
}
