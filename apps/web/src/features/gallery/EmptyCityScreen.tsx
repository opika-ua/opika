import type { CityLabelView } from "@opika/contracts";
import { NO_FILTERS } from "@opika/domain";
import { fillTemplate, isOwnRegion, placeHint, uk } from "@opika/i18n";
import { pageRefusalOf } from "../../api/page-refusal";
import { anonymousRouterClient } from "../../api/server-client";
import { LinkButton } from "../../ui/Button";
import { Container } from "../../ui/Container";
import { Heading } from "../../ui/Heading";
import { Mascot } from "../../ui/Mascot";
import { Panel } from "../../ui/Panel";
import { Text } from "../../ui/Text";
import { GALLERY_PATH } from "../chrome/gallery-path";
import { PublicSiteFooter } from "../chrome/PublicSiteFooter";
import { SiteHeader } from "../chrome/SiteHeader";
import { type CityLink, CityLinks, cityLinksOf } from "./CityLinks";
import { regionGalleryHref } from "./filter-url";

/** The procedures the empty city page reads; a test passes the database-backed client. */
export type EmptyCityClient = Pick<ReturnType<typeof anonymousRouterClient>, "regions" | "gallery">;

export type EmptyCityReads =
  | {
      kind: "reads";
      region: { readonly label: string; readonly href: string } | null;
      /** Cities of the same oblast that have a page. */
      nearby: readonly CityLink[];
    }
  | { kind: "rate_limited" };

/** Existing reads only: the oblasts constant and the facet counts' cities (`hasPage` is the sitemap's rule). */
export async function readEmptyCity(
  city: CityLabelView,
  client: EmptyCityClient = anonymousRouterClient(),
): Promise<EmptyCityReads> {
  try {
    const [regions, facetCounts] = await Promise.all([
      client.regions.list({}),
      client.gallery.facetCounts({ filters: NO_FILTERS }),
    ]);
    // Kyiv and Sevastopol are their own region: «Тварини області: Київ» would name no oblast.
    const region = isOwnRegion(city)
      ? undefined
      : regions.find((entry) => entry.id === city.regionId);
    const sameRegion = facetCounts.cities.filter((entry) => entry.label.regionId === city.regionId);
    return {
      kind: "reads",
      region: region ? { label: region.label, href: regionGalleryHref(region) } : null,
      nearby: cityLinksOf(sameRegion, city.id),
    };
  } catch (error) {
    if (pageRefusalOf(error) === "rate_limited") return { kind: "rate_limited" };
    throw error;
  }
}

/**
 * A known city with no listed animal (owner, 2026-12-21): the city heading, one calm line, the way
 * to its oblast and to the gallery, and the oblast's cities that have a page. Noindex, never in
 * the sitemap; the indexed page comes back with the first animal.
 */
export function EmptyCityScreen({
  city,
  reads,
  kabinetSignedIn,
}: {
  city: CityLabelView;
  reads: Extract<EmptyCityReads, { kind: "reads" }>;
  kabinetSignedIn: boolean;
}) {
  // Always the oblast (plus the raion for a namesake), owner 2026-12-21; none for Kyiv and Sevastopol.
  const placeQualifier = isOwnRegion(city) ? null : (placeHint(city) ?? city.regionShort);
  return (
    <div className="site-page bg-page">
      <SiteHeader kabinetSignedIn={kabinetSignedIn} current="animals" />
      <Container as="main" className="flex flex-col gap-8 pt-10 pb-10 desktop:gap-13 desktop:pb-14">
        <Panel padding="lg" className="flex flex-col items-start gap-8 py-12">
          <div className="flex flex-col gap-3">
            <Mascot kind="cat" pose="lie" size={48} className="self-start" />
            {/* The bare name keeps the heading short at 320 px (owner, 2026-12-21); the title keeps the qualifier. */}
            <hgroup className="flex min-w-0 flex-col gap-1">
              <Heading level={1} look="display-l" className="min-w-0 break-words text-pretty">
                {city.name}
              </Heading>
              {placeQualifier && <Text className="text-ink-2 text-pretty">{placeQualifier}</Text>}
            </hgroup>
            <Text look="lead" className="text-ink-2 text-pretty">
              {uk.cityPage.empty.line}
            </Text>
          </div>
          <div className="flex w-full flex-col gap-2 tablet:w-auto tablet:flex-row tablet:flex-wrap">
            {reads.region && (
              <LinkButton href={reads.region.href} data-testid="empty-city-region">
                {fillTemplate(uk.cityPage.empty.regionLink, { region: reads.region.label })}
              </LinkButton>
            )}
            <LinkButton variant="secondary" href={GALLERY_PATH} data-testid="empty-city-gallery">
              {uk.detail.notFound.action}
            </LinkButton>
          </div>
        </Panel>
        <CityLinks cities={reads.nearby} />
      </Container>
      <PublicSiteFooter />
    </div>
  );
}
