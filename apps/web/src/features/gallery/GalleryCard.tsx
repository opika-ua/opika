import type { FeedCardView } from "@opika/contracts";
import type { FeedFilters, GallerySort } from "@opika/domain";
import { ukPublic as uk } from "@opika/i18n/public";
import { freshnessLabel } from "@opika/ui";
import Link from "next/link";
import { Badge } from "../../ui/Badge";
import { cx } from "../../ui/cx";
import { MetaLine } from "../../ui/MetaLine";
import { Photo } from "../../ui/Photo";
import { cardFactsParts, isReserved } from "./card-text";
import { animalPageHref, type CitySlugsById } from "./filter-url";

/**
 * The gallery-v3 card (Figma `euz4JGfpToY31VJY7ppVj9`, node `58:1617`) - a
 * new component, not a restyle of `AnimalCard.tsx` in place: that component
 * is shared with the shelter page (`ShelterPageScreen.tsx`) and the saved
 * page (`SavedPageScreen.tsx`), neither of which is in this redesign's
 * scope ("the gallery page and the header, nothing else"). Mutating it
 * would have re-skinned two pages this PR was never asked to touch.
 * `AnimalCard.tsx` and its test are untouched by this PR.
 *
 * Same accessibility contract as `AnimalCard`: one `<a>` per animal, no
 * nested interactive elements (the pill below is a non-interactive
 * `<span>`, owner decision #2). No `aria-label`: the name comes from the visible content (WCAG
 * 2.5.3), plus the city as screen-reader-only text; the aria-hidden pill stays out of it.
 *
 * Two layouts of one DOM (`layout`): on a phone the text sits under the photo with the freshness as
 * a species-coloured dot plus its words; from `tablet` the same dot and words sit in a page-coloured
 * chip on the photo, and the gallery keeps the Figma panel over it. The pill is decorative and exists only in that panel.
 */

/**
 * `sizes` per layout (page padding 16px phone / 24px tablet / 56px desktop, content capped at 1400).
 * Phone: two columns with a 12px gap, so a column is `(100vw - 32 - 12) / 2` = `50vw - 22px`.
 * Tablet: the gallery keeps two columns (16px gap, `50vw - 32px`); the shelter page uses three
 * (`33.4vw - 26px`, rounded up). Desktop: four columns, 30px gap, fluid `25vw - 50.5px` until the
 * 1400 cap binds at 1512px, then a flat 328px.
 */
export const CARD_SIZES = {
  responsive:
    "(max-width:599px) calc(50vw - 22px),(max-width:1023px) calc(50vw - 32px),(max-width:1511px) calc(25vw - 50.5px),328px",
  stacked:
    "(max-width:599px) calc(50vw - 22px),(max-width:1023px) calc(34vw - 26px),(max-width:1511px) calc(25vw - 50.5px),328px",
} as const;

// Sets `--dot`, the species dot at every width.
const SPECIES = { dog: "gcard-dog", cat: "gcard-cat" } as const;

interface GalleryCardProps {
  card: FeedCardView;
  /** Pre-resolved by the caller (from `cityLabels`) - the card never fetches. */
  cityName: string | null;
  priority?: boolean;
  /** The photo is in the first visible row: loaded now, but not preloaded (that is `priority`). */
  eager?: boolean;
  /**
   * `responsive` (the gallery): the text sits under the photo on a phone and in a panel over it
   * from `tablet`. `stacked` (the shelter page): under the photo at every width.
   */
  layout?: "responsive" | "stacked";
  /**
   * Pet card PR 5, decision B: the gallery's own current filter and sort,
   * carried on every card's own href so the overlay (opened by clicking this
   * link) can ask `animals.neighbours` for the right walk through the same
   * result set this card is part of - not threaded for any reason of this
   * card's own.
   */
  filters: FeedFilters;
  sort: GallerySort;
  citySlugs: CitySlugsById;
  /** The saved page lays a bookmark button over the photo's top-right corner: the badges leave it free. */
  cornerControl?: boolean;
}

export function GalleryCard({
  card,
  cityName,
  priority = false,
  eager = false,
  layout = "responsive",
  filters,
  sort,
  citySlugs,
  cornerControl = false,
}: GalleryCardProps) {
  const photo = card.primaryPhoto;
  const reserved = isReserved(card.listingKind);
  const facts = cardFactsParts(card);
  const stacked = layout === "stacked";

  return (
    <Link
      href={animalPageHref(card.id, filters, sort, citySlugs)}
      // Off: the overlay's prefetch per visible card would eat proxy.ts's per-IP budget.
      prefetch={false}
      data-testid="animal-card"
      className={stacked ? "gcard-st" : "gcard"}
    >
      <Photo
        src={photo?.storageKey ?? null}
        alt=""
        sizes={CARD_SIZES[layout]}
        aspect={stacked ? "portrait" : "cardStacked"}
        priority={priority}
        eager={eager}
        className={stacked ? "rounded-card tablet:rounded-none" : ""}
      />
      {/* `contents` on a phone: the badge floats on the photo, the freshness joins the text column
          (order-last). From `tablet` the same two elements sit in one row on the photo. */}
      <div className={stacked ? "contents" : cornerControl ? "gcard-badges-saved" : "gcard-badges"}>
        <span
          data-testid="freshness-badge"
          className={
            stacked
              ? cx("gcard-fresh-st", SPECIES[card.species])
              : cx("gcard-fresh", SPECIES[card.species])
          }
        >
          {freshnessLabel(card.freshness)}
        </span>
        {/* Phone: one top-left stack. The card's top-left corner is the photo's (no padding above
            it), so this anchors to the photo; a bottom anchor landed on the freshness line. */}
        <div className="absolute top-2 left-2 flex flex-col items-start gap-1 tablet:contents">
          {reserved && (
            <span data-testid="reserved-badge" className="contents">
              <Badge tone="ink">{uk.reserved.badge}</Badge>
            </span>
          )}{" "}
          {card.shelter.verification === "listed_before_verification" && (
            <span data-testid="under-review-badge" className="contents">
              <Badge tone="neutral">{uk.underReview.card}</Badge>
            </span>
          )}
        </div>
      </div>

      <div className={stacked ? "gcard-info-st" : "gcard-info"}>
        <span data-testid="card-name" className={stacked ? "gcard-name-st" : "gcard-name"}>
          {card.name}
        </span>
        <MetaLine parts={facts} size="caption" testId="card-meta" />
        {cityName && <span className="sr-only">{`, ${cityName}`}</span>}
        {!stacked && (
          <span aria-hidden="true" data-nosnippet="" className="gcard-pill">
            {uk.feed.adoptPill}
          </span>
        )}
      </div>
    </Link>
  );
}
