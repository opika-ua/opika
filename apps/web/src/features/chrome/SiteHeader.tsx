import { ukPublic as uk } from "@opika/i18n/public";
import Link from "next/link";
import { WORDMARK } from "../../brand";
import { Container } from "../../ui/Container";
import { Icon } from "../../ui/Icon";
import { KabinetEntryLink } from "../kabinet/KabinetEntryLink";
import { SavedButton } from "../likes/SavedButton";
import { SeasonalGarland } from "../seasonal/SeasonalGarland";
import { SeasonalLogoHats } from "../seasonal/SeasonalLogoHats";
import { audienceOf } from "./audience";
import { BrandLogo } from "./BrandLogo";
import { GALLERY_PATH } from "./gallery-path";
import { MobileNavMenu } from "./MobileNavMenu";

/**
 * The one header, on every user-facing surface. Built from the kit: `Container` for width and gutters,
 * `Sheet` (via `MobileNavMenu`) for the hamburger drawer below `desktop:`, the token set for the
 * rest. 72px tall from desktop, 64 below; every link keeps a 48px hit area. The inline nav starts
 * at `desktop` (1024), the burger drawer below it.
 */

/** The product's name (`brand.ts`, the one constant), re-exported for the wordmark's readers. */
export { WORDMARK };

/**
 * Which nav entry is the current page (orange underline, `aria-current`); the saved page fills the
 * bookmark, and the pages before sign-in fill «Кабінет притулку».
 */
export type NavCurrent = "animals" | "forShelters" | "about" | "saved" | "kabinet";

export interface SiteHeaderProps {
  /**
   * Suppresses the link on the wordmark when this *is* the gallery. A link to
   * the page you are already on is a WCAG 2.4.4-adjacent annoyance and a
   * wasted Tab stop; `aria-current` on a self-link is the alternative and is
   * worse here, because the wordmark is not navigation the user is choosing
   * between.
   */
  readonly wordmarkIsCurrentPage?: boolean;
  /**
   * Whether the kabinet session cookie is present (a UI hint, never security). It only picks where
   * «Кабінет притулку» leads; the header looks the same for everyone. No default: every caller
   * decides this from its own request, via `kabinetSessionCookiePresent()`
   * (`kabinet-signed-in.ts`), so an omission cannot go unnoticed.
   */
  readonly kabinetSignedIn: boolean;
  /** The page this header is on. Omit on pages that are none of the entries. */
  readonly current?: NavCurrent;
}

/**
 * Bare text links, no pill (Figma `58:1698`): the 48px hit area is vertical (`min-h-target`) with
 * no horizontal padding, so the row's gap stays text-edge to text-edge as in the frame.
 */
const NAV_LINK_CLASS =
  "inline-flex min-h-target shrink-0 items-center whitespace-nowrap text-body-l font-semibold " +
  "text-ink transition-colors duration-(--duration-quick) hover:text-accent-text focus-ring";
/** The current page: the orange underline of the frame. */
const CURRENT_INLINE = "underline decoration-accent decoration-2 underline-offset-8";
/** In the drawer a row is full width with a hairline under it; the current one takes the accent text colour. */
const MENU_ROW_CLASS = `${NAV_LINK_CLASS} w-full border-line border-b`;
const CURRENT_ROW = "text-accent-text!";
/** The kabinet entry is a button, so its current look is the saved button's: filled ink. */
const CURRENT_KABINET = "bg-ink! text-on-ink!";

/** The logo plus its holiday hats, which sit over the image box and vanish outside the season. */
function Logo() {
  return (
    <span className="relative inline-flex">
      <BrandLogo />
      <SeasonalLogoHats />
    </span>
  );
}

/** `sr-only`: the logo image is decorative and already draws the word, this keeps the accessible name. */
function WordmarkText() {
  return <span className="sr-only">{WORDMARK}</span>;
}

const ENTRIES = [
  { key: "animals", href: GALLERY_PATH, testId: "nav-animals", label: uk.nav.animals },
  { key: "forShelters", href: "/prytulkam", testId: "nav-for-shelters", label: uk.nav.forShelters },
  { key: "about", href: "/pro", testId: "nav-about", label: uk.nav.about },
] as const;

/**
 * The nav, written once and rendered twice (inline from `desktop:`, in the drawer below it). Both
 * copies are in the DOM at once, so the drawer's links get their own ids. The saved entry is for
 * everyone and shows itself (`SavedButton`); the kabinet entry is `KabinetEntry`, outside the list.
 */
function NavLinks({
  current,
  layout,
}: {
  current: NavCurrent | undefined;
  layout: "inline" | "menu";
}) {
  const menu = layout === "menu";
  const suffix = menu ? "-menu" : "";
  return (
    <>
      {ENTRIES.map((entry) => {
        const isCurrent = current === entry.key;
        const state = menu ? (isCurrent ? CURRENT_ROW : "") : isCurrent ? CURRENT_INLINE : "";
        return (
          <Link
            key={entry.key}
            href={entry.href}
            // Not prefetched: the gallery is charged to the visitor's per-IP budget (`proxy.ts`).
            {...(entry.key === "animals" ? { prefetch: false } : {})}
            aria-current={isCurrent ? "page" : undefined}
            data-testid={`${entry.testId}${suffix}`}
            className={`${menu ? MENU_ROW_CLASS : NAV_LINK_CLASS} ${state}`}
          >
            {entry.label}
          </Link>
        );
      })}
      {/* Everyone has the «Кабінет» button after it now, so the separator always shows. */}
      {menu ? null : <span aria-hidden="true" className="h-6 w-px shrink-0 bg-line" />}
      <SavedButton
        layout={menu ? "row" : "button"}
        current={current === "saved"}
        testId={`nav-saved${suffix}`}
        rowClassName={`${MENU_ROW_CLASS} ${current === "saved" ? CURRENT_ROW : ""}`}
      />
    </>
  );
}

/**
 * Signed in → the kabinet, otherwise its sign-in page; a plain <a>, a full document load (#509).
 * Current is `aria-current="true"`, not "page": it marks the section, and on most of its pages
 * (forgot, new password, the email links) the link leads somewhere else.
 */
function KabinetEntry({
  to,
  testId,
  className,
  current,
}: {
  to: "home" | "signIn";
  testId: string;
  className: string;
  current: boolean;
}) {
  return (
    <KabinetEntryLink
      to={to}
      data-testid={testId}
      aria-current={current ? "true" : undefined}
      className={current ? `${className} ${CURRENT_KABINET}` : className}
    >
      <Icon name="user" size="md" />
      {uk.nav.kabinetEntry}
    </KabinetEntryLink>
  );
}

export function SiteHeader({
  wordmarkIsCurrentPage = false,
  kabinetSignedIn,
  current,
}: SiteHeaderProps) {
  const entry = audienceOf(kabinetSignedIn) === "shelter" ? "home" : "signIn";
  const inKabinet = current === "kabinet";
  return (
    // The element carries the sticky fill (the overlay rule in globals.css turns it transparent);
    // `Container` inside carries the width. Sticky because the header must follow the scroll.
    // `noSnippet` on the inside div: Google ignores it on a <header>, and a wrapper would end the stick.
    <header data-testid="site-header" className="sticky top-0 z-(--z-header) bg-page">
      <Container
        noSnippet
        className="flex min-h-(--sticky-header-h) items-center gap-3 desktop:gap-4 py-2 tablet:py-0"
      >
        {wordmarkIsCurrentPage ? (
          <span data-testid="site-wordmark" className="inline-flex items-center">
            <Logo />
            <WordmarkText />
          </span>
        ) : (
          // Not prefetched: the gallery is charged to the visitor's per-IP budget (`proxy.ts`).
          <Link
            href={GALLERY_PATH}
            prefetch={false}
            data-testid="site-wordmark"
            className="inline-flex min-h-target items-center rounded-field focus-ring"
          >
            <Logo />
            <WordmarkText />
          </Link>
        )}

        <span className="flex-1" />

        {/* Named, because the pagination nav is the other landmark of its kind on the gallery. */}
        <nav aria-label={WORDMARK} className="hidden desktop:flex items-center gap-8">
          <NavLinks current={current} layout="inline" />
        </nav>

        {/* Outline, not filled (owner, 2026-11-19): most visitors want animals, not a sign-in.
            Here from desktop; below it, the last item in the menu. */}
        <KabinetEntry to={entry} testId="nav-kabinet" className="nav-kabinet" current={inKabinet} />

        <MobileNavMenu
          footer={
            <KabinetEntry
              to={entry}
              testId="nav-kabinet-menu"
              className="nav-kabinet-row"
              current={inKabinet}
            />
          }
        >
          <NavLinks current={current} layout="menu" />
        </MobileNavMenu>
      </Container>
      <SeasonalGarland />
    </header>
  );
}
