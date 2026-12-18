import { type Clock, seasonalKindNow } from "./season";
import "./seasonal.css";

/**
 * Two hats over the header logo's cat and dog, drawn by `.seasonal-logo-hats` in seasonal.css.
 * Mount inside a `relative` box that is exactly the logo image; absolute, so nothing shifts.
 */
export function SeasonalLogoHats({ clock }: { clock?: Clock }) {
  if (seasonalKindNow(clock) === "none") return null;
  return (
    <span
      aria-hidden="true"
      data-testid="seasonal-logo-hats"
      className="seasonal-logo-hats pointer-events-none absolute inset-0 select-none"
    />
  );
}
