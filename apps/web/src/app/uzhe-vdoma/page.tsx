import { uk } from "@opika/i18n";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import type { ReactNode } from "react";
import { cache } from "react";
import { kabinetSessionCookiePresent } from "../../features/chrome/kabinet-signed-in";
import { RateLimitedScreen } from "../../features/chrome/RateLimitedScreen";
import { parsePageParam, type SearchParams } from "../../features/gallery/filter-url";
import { ShowcaseScreen } from "../../features/showcase/ShowcaseScreen";
import { loadShowcase, type ShowcaseLoad } from "../../features/showcase/showcase-load";
import { SHOWCASE_PATH, showcasePageHref } from "../../features/showcase/showcase-path";
import { JsonLd } from "../../seo/json-ld";
import { showcaseBreadcrumbs } from "../../seo/json-ld-builders";
import { pagedTitle, seoMetadata, withSite } from "../../seo/page-metadata";
import { REGISTRY_HAS_NO_REAL_SHELTERS } from "../../seo-flags";

/** Live data, like the gallery: a hide takes effect on the next request (owner, 2026-11-30). */
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<SearchParams> };

const pageOf = (searchParams: SearchParams): number => {
  const raw = searchParams.stor;
  return parsePageParam(Array.isArray(raw) ? raw[0] : raw);
};

/** `generateMetadata` and the page both need the load; `cache` shares one per request. */
const loadOnce = cache((page: number) => loadShowcase(page));

export default async function Page({ searchParams }: Props) {
  const page = pageOf(await searchParams);
  const [load, kabinetSignedIn] = await Promise.all([
    loadOnce(page),
    kabinetSessionCookiePresent(),
  ]);
  return renderShowcase(load, page, kabinetSignedIn);
}

/** The page body for a load result; exported so a test can render each state. */
export function renderShowcase(
  load: ShowcaseLoad,
  requestedPage: number,
  kabinetSignedIn: boolean,
): ReactNode {
  switch (load.kind) {
    case "not_found":
      return notFound();
    case "rate_limited":
      return <RateLimitedScreen />;
    case "listed":
      // A page past the end is served as the last one; its address says so (the gallery's 308).
      if (load.listed.page !== requestedPage) {
        return permanentRedirect(showcasePageHref(load.listed.page));
      }
      return (
        <>
          <JsonLd
            data={showcaseBreadcrumbs(uk.feed.galleryTitle, {
              name: uk.showcase.heading,
              path: SHOWCASE_PATH,
            })}
          />
          <ShowcaseScreen listed={load.listed} kabinetSignedIn={kabinetSignedIn} />
        </>
      );
  }
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = pageOf(await searchParams);
  return showcaseMetadataOf(await loadOnce(page), page);
}

/**
 * Noindex, follow until `MIN_INDEXED_SHOWCASE_ANIMALS` are shown (the server's `indexable`), so
 * search never gets a thin page; the sitemap leaves it out on the same answer. Exported so a test
 * can read each load's metadata without a database.
 */
export function showcaseMetadataOf(load: ShowcaseLoad, page: number): Metadata {
  if (load.kind === "rate_limited") return { robots: { index: false, follow: false } };
  if (load.kind !== "listed") return {};
  const metadata = seoMetadata(
    pagedTitle(uk.showcase.seoTitle, page),
    // D-2: no claim about real families over a demo corpus.
    REGISTRY_HAS_NO_REAL_SHELTERS ? uk.demo.bannerNotice : withSite(uk.showcase.seoDescription),
    showcasePageHref(page),
  );
  return load.listed.indexable ? metadata : { ...metadata, robots: { index: false, follow: true } };
}
