import { speciesPhrase } from "@opika/domain";
import { placeName, uk } from "@opika/i18n";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { anonymousRouterClient } from "../../../../../../api/server-client";
import { kabinetSessionCookiePresent } from "../../../../../../features/chrome/kabinet-signed-in";
import { RateLimitedScreen } from "../../../../../../features/chrome/RateLimitedScreen";
import {
  type CitySpeciesPageLoad,
  loadCitySpeciesPage,
} from "../../../../../../features/gallery/city-page-load";
import {
  cityPageCanonicalPath,
  cityPagePath,
  citySpeciesPagePath,
  NO_PLACE_IDS,
  parseGalleryQuery,
  type SearchParams,
  withQuery,
} from "../../../../../../features/gallery/filter-url";
import { citySpeciesPageHeading } from "../../../../../../features/gallery/species-page-text";
import { JsonLd } from "../../../../../../seo/json-ld";
import { citySpeciesBreadcrumbs } from "../../../../../../seo/json-ld-builders";
import { seoMetadata } from "../../../../../../seo/page-metadata";
import { renderGallery } from "../../../../page";
import { citySeoText } from "../../page";

/** Live listing data, like the city page: prerendering would bake in a stale snapshot. */
export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string; species: string }>;

/** `generateMetadata` and the page both need the load; `cache` shares one per request. */
const loadOnce = cache((slug: string, species: string) => loadCitySpeciesPage(slug, species));

/**
 * A city × species landing page (SEO round 4): the city page with the species fixed too. It exists
 * only while the city has `CITY_SPECIES_PAGE_MIN_ANIMALS` of that species; otherwise Next's 404.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SearchParams>;
}) {
  const { slug, species } = await params;
  const [load, rawSearchParams, kabinetSignedIn] = await Promise.all([
    loadOnce(slug, species),
    searchParams,
    kabinetSessionCookiePresent(),
  ]);
  switch (load.kind) {
    case "not_found":
      return notFound();
    case "rate_limited":
      return <RateLimitedScreen />;
    case "moved":
      // The former slug's 308 keeps the visitor's filters, sort and page, as the city page's does.
      return permanentRedirect(withQuery(load.path, rawSearchParams));
    case "page": {
      const cityName = placeName(load.city);
      return (
        <>
          <JsonLd
            data={citySpeciesBreadcrumbs(
              uk.feed.galleryTitle,
              { name: cityName, path: cityPagePath(load.city.slug) },
              {
                name: citySpeciesPageHeading(load.species, cityName),
                path: citySpeciesPagePath(load.city.slug, load.species),
              },
            )}
          />
          {
            await renderGallery(anonymousRouterClient(), rawSearchParams, kabinetSignedIn, {
              city: load.city,
              species: load.species,
              speciesPages: load.speciesPages,
            })
          }
        </>
      );
    }
  }
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const { slug, species } = await params;
  const [load, rawSearchParams] = await Promise.all([loadOnce(slug, species), searchParams]);
  return citySpeciesPageMetadataOf(load, parseGalleryQuery(rawSearchParams, NO_PLACE_IDS).page);
}

/** Exported for its test: the city page's approved title and description for one species, self-canonical. */
export function citySpeciesPageMetadataOf(load: CitySpeciesPageLoad, page: number): Metadata {
  if (load.kind === "rate_limited") return { robots: { index: false, follow: false } };
  if (load.kind !== "page") return {};
  const { title, description } = citySeoText(
    placeName(load.city),
    speciesPhrase([load.species]),
    page,
  );
  return seoMetadata(title, description, cityPageCanonicalPath(load.city.slug, page, load.species));
}
