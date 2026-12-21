import type { CityLabelView } from "@opika/contracts";
import { MAX_CITY_TOKEN_LENGTH } from "@opika/contracts/constants";
import type { AnimalSpecies } from "@opika/domain";
import { pageRefusalOf } from "../../api/page-refusal";
import { anonymousRouterClient } from "../../api/server-client";
import { citySpeciesPagePath } from "./filter-url";
import { citySpeciesWithPages, speciesOfSlug } from "./species-pages";

/** The procedures the city page reads; a test passes a stub of just these. */
export type CityPageClient = Pick<ReturnType<typeof anonymousRouterClient>, "cities">;

/**
 * What `/tvaryny/misto/{slug}` can show (SEO B3). `moved`: a former slug of a city that has a
 * page, answered with a 308 to the current one. `not_found`: an unknown slug, a legacy id (never
 * a city page address), or a city with no listed animal of an indexable shelter (no thin pages).
 * `speciesPages`: the city's city × species pages (`citySpeciesWithPages`), for its routes and links.
 */
export type CityPageLoad =
  | {
      kind: "city";
      city: CityLabelView;
      species: readonly AnimalSpecies[];
      speciesPages: ReadonlySet<AnimalSpecies>;
    }
  | { kind: "moved"; slug: string; speciesPages: ReadonlySet<AnimalSpecies> }
  | { kind: "not_found" }
  | { kind: "rate_limited" };

export async function loadCityPage(
  slug: string,
  client: CityPageClient = anonymousRouterClient(),
): Promise<CityPageLoad> {
  if (slug.length === 0 || slug.length > MAX_CITY_TOKEN_LENGTH) return { kind: "not_found" };
  try {
    const [resolved] = await client.cities.resolveTokens({ tokens: [slug] });
    const city = resolved?.city;
    if (!city || resolved.via === "id") return { kind: "not_found" };
    const [page] = await client.cities.withPages({ ids: [city.id] });
    if (!page) return { kind: "not_found" };
    const speciesPages = citySpeciesWithPages(page.speciesCounts);
    if (resolved.via === "alias") return { kind: "moved", slug: city.slug, speciesPages };
    return { kind: "city", city, species: page.species, speciesPages };
  } catch (error) {
    const refusal = pageRefusalOf(error);
    if (refusal) return { kind: refusal };
    throw error;
  }
}

/**
 * What `/tvaryny/misto/{slug}/vyd/{species}` can show: the city page's answer, narrowed to the
 * species. `moved` carries the page's address under the current slug. `not_found` also covers a
 * species slug that names none, and a city below the species' threshold (no thin pages).
 */
export type CitySpeciesPageLoad =
  | {
      kind: "page";
      city: CityLabelView;
      species: AnimalSpecies;
      speciesPages: ReadonlySet<AnimalSpecies>;
    }
  | { kind: "moved"; path: string }
  | { kind: "not_found" }
  | { kind: "rate_limited" };

export async function loadCitySpeciesPage(
  slug: string,
  speciesSlug: string,
  client: CityPageClient = anonymousRouterClient(),
): Promise<CitySpeciesPageLoad> {
  const species = speciesOfSlug(speciesSlug);
  if (species === null) return { kind: "not_found" };
  const load = await loadCityPage(slug, client);
  switch (load.kind) {
    case "city":
      return load.speciesPages.has(species)
        ? { kind: "page", city: load.city, species, speciesPages: load.speciesPages }
        : { kind: "not_found" };
    case "moved":
      return load.speciesPages.has(species)
        ? { kind: "moved", path: citySpeciesPagePath(load.slug, species) }
        : { kind: "not_found" };
    default:
      return load;
  }
}
