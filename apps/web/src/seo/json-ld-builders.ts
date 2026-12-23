import { OPERATOR_CONTACT, SITE_ORIGIN, WORDMARK, WORDMARK_CYRILLIC } from "../brand";
import { GALLERY_PATH } from "../features/chrome/gallery-path";
import { SHELTERS_INDEX_PATH } from "../features/shelters/shelters-index-path";
import { LOGO_ICON } from "../pwa";

export type JsonLdObject = Readonly<Record<string, unknown>>;

export type Crumb = { readonly name: string; readonly path: string };

/** Absolute URL for a site path; JSON-LD consumers reject relative URLs. */
export function absoluteUrl(path: string): string {
  return new URL(path, SITE_ORIGIN).toString();
}

/** Only profiles the owner has supplied the exact URL for (2026-11-18); never a guessed one. */
export const ORGANIZATION_SAME_AS = ["https://www.instagram.com/opika.ua/"] as const;

/** The other names people know the site by, the same on WebSite and Organization. */
const ALTERNATE_NAMES = [WORDMARK_CYRILLIC, new URL(SITE_ORIGIN).host] as const;

/** Google reads the site name from this on the home page (the gallery, at `/`). */
export function webSiteJsonLd(): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: WORDMARK,
    alternateName: [...ALTERNATE_NAMES],
    url: absoluteUrl("/"),
  };
}

export function organizationJsonLd(): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: WORDMARK,
    alternateName: [...ALTERNATE_NAMES],
    url: absoluteUrl("/"),
    logo: absoluteUrl(LOGO_ICON.src),
    email: OPERATOR_CONTACT.email,
    sameAs: [...ORGANIZATION_SAME_AS],
  };
}

/** Google's preferred image for a result: the photo itself, since the og:image card carries text. */
export function animalPageJsonLd(animalId: string, photoUrl: string): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    url: absoluteUrl(`/tvaryny/${animalId}`),
    primaryImageOfPage: photoUrl,
  };
}

/** Positions are 1-based and follow the array order, as schema.org requires. */
export function breadcrumbListJsonLd(crumbs: readonly Crumb[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

/** A city's landing page as a breadcrumb level: its name as the page headings print it, and its path. */
export type CityCrumb = { readonly name: string; readonly path: string };

/**
 * The trail gallery > city > animal. The city level is left out when the caller has no city page
 * for it (a city with no indexable animal has none), so no item ever points at a 404.
 */
export function galleryTrail(
  galleryName: string,
  city: CityCrumb | null,
  animal: { readonly id: string; readonly name: string } | null,
): readonly Crumb[] {
  return [
    { name: galleryName, path: GALLERY_PATH },
    ...(city ? [city] : []),
    ...(animal ? [{ name: animal.name, path: `/tvaryny/${animal.id}` }] : []),
  ];
}

export function animalBreadcrumbs(
  galleryName: string,
  animal: { readonly id: string; readonly name: string },
  city: CityCrumb | null = null,
): JsonLdObject {
  return breadcrumbListJsonLd(galleryTrail(galleryName, city, animal));
}

export function cityBreadcrumbs(galleryName: string, city: CityCrumb): JsonLdObject {
  return breadcrumbListJsonLd(galleryTrail(galleryName, city, null));
}

/**
 * The trail gallery > city > city × species page. The last level is the page's own heading, as on
 * a species page; the page exists only while its city page does, so no item points at a 404.
 */
export function citySpeciesBreadcrumbs(
  galleryName: string,
  city: CityCrumb,
  page: Crumb,
): JsonLdObject {
  return breadcrumbListJsonLd([...galleryTrail(galleryName, city, null), page]);
}

/** The trail gallery > species page; the species level is the page's own heading, as on a city page. */
export function speciesTrail(
  galleryName: string,
  species: { readonly name: string; readonly path: string },
): readonly Crumb[] {
  return [{ name: galleryName, path: GALLERY_PATH }, species];
}

export function speciesBreadcrumbs(
  galleryName: string,
  species: { readonly name: string; readonly path: string },
): JsonLdObject {
  return breadcrumbListJsonLd(speciesTrail(galleryName, species));
}

/**
 * The trail gallery > shelters > shelter. The gallery stays the root, as on the animal and city
 * trails; the shelters level is left out (`sheltersName` null) when `/prytulky` would answer 404.
 */
export function shelterTrail(
  galleryName: string,
  sheltersName: string | null,
  shelter: { readonly id: string; readonly displayName: string },
): readonly Crumb[] {
  return [
    { name: galleryName, path: GALLERY_PATH },
    ...(sheltersName === null ? [] : [{ name: sheltersName, path: SHELTERS_INDEX_PATH }]),
    { name: shelter.displayName, path: `/prytulky/${shelter.id}` },
  ];
}

export function shelterBreadcrumbs(
  galleryName: string,
  sheltersName: string | null,
  shelter: { readonly id: string; readonly displayName: string },
): JsonLdObject {
  return breadcrumbListJsonLd(shelterTrail(galleryName, sheltersName, shelter));
}

/** The trail gallery > «Уже вдома»: the page hangs off the gallery, as the city and species pages do. */
export function showcaseBreadcrumbs(galleryName: string, page: CityCrumb): JsonLdObject {
  return breadcrumbListJsonLd([{ name: galleryName, path: GALLERY_PATH }, page]);
}

/** `<` escaped so a name containing `</script>` cannot end the script element early. */
export function serializeJsonLd(data: JsonLdObject): string {
  return JSON.stringify(data).replace(/</g, () => "\\u003c");
}
