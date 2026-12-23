import type { CityLabelView } from "@opika/contracts";
import { uk } from "@opika/i18n";
import { withSite } from "../../seo/page-metadata";
import { LinkButton } from "../../ui/Button";
import { Container } from "../../ui/Container";
import { Heading } from "../../ui/Heading";
import { Pagination } from "../../ui/Pagination";
import { Text } from "../../ui/Text";
import { GALLERY_PATH } from "../chrome/gallery-path";
import { PublicSiteFooter } from "../chrome/PublicSiteFooter";
import { SiteHeader } from "../chrome/SiteHeader";
import { ShowcaseCard } from "./ShowcaseCard";
import type { ShowcaseListed } from "./showcase-load";
import { showcasePageHref } from "./showcase-path";

/** Cards in the first row load at once; the rest wait for the scroll. Four columns from desktop. */
const FIRST_ROW = 4;

/**
 * `/uzhe-vdoma`: the adopted animals their shelters show, newest first, in the shelter page's
 * stacked card grid. Plain links and numbered pages (`?stor=`), so it works without JS.
 */
export function ShowcaseScreen({
  listed,
  kabinetSignedIn,
}: {
  listed: ShowcaseListed;
  kabinetSignedIn: boolean;
}) {
  const cities = new Map<string, CityLabelView>(listed.cityLabels.map((city) => [city.id, city]));
  return (
    <div className="site-page bg-page">
      <SiteHeader kabinetSignedIn={kabinetSignedIn} />
      <Container as="main" className="flex flex-col gap-6 pt-10 pb-10 desktop:pb-14">
        <Heading level={1} look="display-l" className="desktop:text-display-xl">
          {uk.showcase.heading}
        </Heading>
        <Text look="lead" className="max-w-180">
          {withSite(uk.showcase.intro)}
        </Text>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-4 tablet:grid-cols-3 tablet:gap-4 desktop:grid-cols-4 desktop:gap-7.5">
          {listed.animals.map((card, index) => (
            <li key={card.id} className="flex flex-col">
              <ShowcaseCard
                card={card}
                city={cities.get(card.cityId) ?? null}
                eager={listed.page === 1 && index < FIRST_ROW}
              />
            </li>
          ))}
        </ul>
        <div data-nosnippet="" className="contents">
          <Pagination
            className="mt-6"
            page={listed.page}
            totalPages={listed.totalPages}
            hrefFor={showcasePageHref}
            navLabel={uk.pagination.navLabel}
            prevLabel={uk.pagination.prev}
            nextLabel={uk.pagination.next}
            pageLabel={uk.pagination.pageLabel}
            currentLabel={uk.pagination.current}
            ofTotalLabel={uk.pagination.ofTotal.replace("{total}", String(listed.totalPages))}
          />
        </div>
        {/* Not a dead end, least of all with one animal: on to the ones still looking. */}
        <LinkButton
          variant="secondary"
          href={GALLERY_PATH}
          prefetch={false}
          className="mt-4 self-start"
          data-testid="showcase-more"
        >
          {uk.showcase.more}
        </LinkButton>
      </Container>
      <PublicSiteFooter />
    </div>
  );
}
