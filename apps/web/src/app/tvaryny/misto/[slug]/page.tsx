import { type AnimalSpecies, type SpeciesPhrase, speciesPhrase } from "@opika/domain";
import { fillTemplate, placeName, uk } from "@opika/i18n";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { anonymousRouterClient } from "../../../../api/server-client";
import { titled } from "../../../../brand";
import { kabinetSessionCookiePresent } from "../../../../features/chrome/kabinet-signed-in";
import { RateLimitedScreen } from "../../../../features/chrome/RateLimitedScreen";
import { type CityPageLoad, loadCityPage } from "../../../../features/gallery/city-page-load";
import { EmptyCityScreen, readEmptyCity } from "../../../../features/gallery/EmptyCityScreen";
import {
  cityPageCanonicalPath,
  cityPagePath,
  NO_PLACE_IDS,
  parseGalleryQuery,
  type SearchParams,
  soleSpeciesOf,
  withQuery,
} from "../../../../features/gallery/filter-url";
import { JsonLd } from "../../../../seo/json-ld";
import { cityBreadcrumbs } from "../../../../seo/json-ld-builders";
import { pagedTitle, seoMetadata } from "../../../../seo/page-metadata";
import { REGISTRY_HAS_NO_REAL_SHELTERS } from "../../../../seo-flags";
import {
  LINK_PREVIEW_DESCRIPTION,
  truncateDescription,
  withoutTrailingPeriod,
} from "../../../../seo-text";
import { renderGallery } from "../../page";

/** Live listing data, like `/tvaryny`: prerendering would bake in a stale snapshot. */
export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

/** `generateMetadata` and the page both need the load; `cache` shares one per request. */
const loadOnce = cache((slug: string) => loadCityPage(slug));

/**
 * A city's landing page (SEO B3): the gallery filtered to the city, other filters available, while
 * the city has a listed animal of an indexable shelter. A known city without one gets the empty
 * page (200, noindex); an unknown slug is Next's 404.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SearchParams>;
}) {
  const { slug } = await params;
  const [load, rawSearchParams, kabinetSignedIn] = await Promise.all([
    loadOnce(slug),
    searchParams,
    kabinetSessionCookiePresent(),
  ]);
  switch (load.kind) {
    case "not_found":
      return notFound();
    case "rate_limited":
      return <RateLimitedScreen />;
    case "empty": {
      const reads = await readEmptyCity(load.city);
      if (reads.kind === "rate_limited") return <RateLimitedScreen />;
      return <EmptyCityScreen city={load.city} reads={reads} kabinetSignedIn={kabinetSignedIn} />;
    }
    case "moved":
      // The former slug's 308 keeps the visitor's filters, sort and page.
      return permanentRedirect(withQuery(cityPagePath(load.slug), rawSearchParams));
    case "city":
      return (
        <>
          <JsonLd
            data={cityBreadcrumbs(uk.feed.galleryTitle, {
              name: placeName(load.city),
              path: cityPagePath(load.city.slug),
            })}
          />
          {
            await renderGallery(anonymousRouterClient(), rawSearchParams, kabinetSignedIn, {
              city: load.city,
              speciesPages: load.speciesPages,
            })
          }
        </>
      );
  }
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [load, rawSearchParams] = await Promise.all([loadOnce(slug), searchParams]);
  return cityPageMetadataOf(
    load,
    parseGalleryQuery(rawSearchParams, NO_PLACE_IDS).page,
    soleSpeciesOf(rawSearchParams),
  );
}

/**
 * Exported so a test can read the metadata of each load result without a database. `querySpecies`:
 * the one species the query names; with its city × species page, that page is the canonical.
 */
export function cityPageMetadataOf(
  load: CityPageLoad,
  page: number,
  querySpecies: AnimalSpecies | null = null,
): Metadata {
  if (load.kind === "rate_limited") return { robots: { index: false, follow: false } };
  // Kept out of the index (owner, 2026-12-21), its links followed; canonical to itself, no page number.
  if (load.kind === "empty") {
    const { title, description } = citySeoText(placeName(load.city), { kind: "none" });
    return {
      ...seoMetadata(title, description, cityPagePath(load.city.slug)),
      robots: { index: false, follow: true },
    };
  }
  if (load.kind !== "city") return {};
  const { title, description } = citySeoText(
    placeName(load.city),
    speciesPhrase(load.species),
    page,
  );
  const canonicalSpecies =
    querySpecies !== null && load.speciesPages.has(querySpecies) ? querySpecies : null;
  return seoMetadata(
    title,
    description,
    cityPageCanonicalPath(load.city.slug, page, canonicalSpecies),
  );
}

/** Exported for its table test: handoff B2's city row, before the metadata shape. */
export function citySeoText(
  cityName: string,
  phrase: SpeciesPhrase,
  page = 1,
): { title: string; description: string } {
  // The empty city page (noindex): the heading stands in for the species.
  if (phrase.kind === "none") {
    return {
      title: titled(fillTemplate(uk.cityPage.heading, { city: cityName })),
      description: LINK_PREVIEW_DESCRIPTION,
    };
  }
  const subject = fillTemplate(uk.seo.city.title, {
    species: uk.seo.speciesPhrase.accusative[phrase.key],
    city: cityName,
  });
  const title = pagedTitle(subject, page);
  if (REGISTRY_HAS_NO_REAL_SHELTERS) return { title, description: uk.demo.bannerNotice };
  const description = fillTemplate(uk.seo.city.description, {
    species: uk.seo.speciesPhrase.capitalised[phrase.key],
    city: withoutTrailingPeriod(cityName),
  });
  return { title, description: truncateDescription(description) };
}
