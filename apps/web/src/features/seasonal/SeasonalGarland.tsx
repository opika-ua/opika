import { type Clock, seasonalKindNow } from "./season";
import "./seasonal.css";

/**
 * A pixel garland hanging 4px up under the header. It is mounted INSIDE the sticky `<header>` and
 * positioned off the header's own bottom edge, so it follows the scroll and the header's height
 * (64 or 72px, or taller if the row ever grows), shifts no content, and sits at the header's
 * z-index, under the popovers (40) and sheets (50). Plain component: `SiteHeader` also renders in
 * the client `global-error`.
 */
export function SeasonalGarland({ clock }: { clock?: Clock }) {
  if (seasonalKindNow(clock) === "none") return null;
  return (
    <div data-testid="seasonal-garland" aria-hidden="true" className="seasonal-garland">
      <span className="seasonal-garland-twinkle" />
    </div>
  );
}
