import type { CityLabelView, ShowcaseCardView } from "@opika/contracts";
import { DEFAULT_GALLERY_SORT, NO_FILTERS } from "@opika/domain";
import { fillTemplate, placeName, ukPublic as uk } from "@opika/i18n/public";
import Link from "next/link";
import { Badge } from "../../ui/Badge";
import { InlineList } from "../../ui/InlineList";
import { Photo } from "../../ui/Photo";
import { animalPageHref, type CitySlugsById } from "../gallery/filter-url";
import { CARD_SIZES } from "../gallery/GalleryCard";
import { shelterPagePath } from "../shelters/shelter-url";
import { homeMonthLabel } from "./home-month";

/** No gallery filters behind this page, so no city slugs to carry into the animal's link. */
const NO_CITY_SLUGS = new Map() as CitySlugsById;

/**
 * One animal on the «Уже вдома» page, composed from the gallery card's stacked layout (the shelter
 * page's): photo, name, shelter and town, the month it went home. One link, decided on the server
 * (`link`): the animal's own «Уже вдома» page while it answers, the shelter's page after. Not
 * prefetched: both pages charge the per-IP budget. «на перевірці» as on the gallery card.
 */
export function ShowcaseCard({
  card,
  city,
  eager = false,
}: {
  card: ShowcaseCardView;
  /** Pre-resolved by the page from `cityLabels`; the card never fetches. */
  city: CityLabelView | null;
  eager?: boolean;
}) {
  const href =
    card.link.kind === "animal"
      ? animalPageHref(card.id, NO_FILTERS, DEFAULT_GALLERY_SORT, NO_CITY_SLUGS)
      : shelterPagePath(card.shelter.id);
  const place = city ? [card.shelter.displayName, placeName(city)] : [card.shelter.displayName];
  return (
    <Link href={href} prefetch={false} data-testid="showcase-card" className="gcard-st">
      <Photo
        src={card.primaryPhoto.storageKey}
        alt=""
        sizes={CARD_SIZES.stacked}
        aspect="portrait"
        eager={eager}
        className="rounded-card"
      />
      {card.shelter.verification === "listed_before_verification" && (
        <span className="absolute top-2 left-2">
          <Badge tone="neutral">{uk.underReview.card}</Badge>
        </span>
      )}{" "}
      <span className="gcard-info-st">
        <span className="gcard-name-st">{card.name}</span>
        {/* The kit's row: its separator never starts or ends a line (owner, 2026-11-18). */}
        <InlineList items={place} className="text-caption text-ink-2" />
        <span className="text-caption text-ink-2">
          {fillTemplate(uk.showcase.homeSince, { month: homeMonthLabel(card.adoptedMonth) })}
        </span>
      </span>
    </Link>
  );
}
