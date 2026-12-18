import type { CalendarDate } from "@opika/domain";
import { kyivCalendarDateOf } from "@opika/domain/core";

/**
 * The temporary holiday decor (Santa hats, garland, snow). It switches itself off by date, so it
 * needs no deploy to disappear; deleting this folder and its three mount points removes it for good.
 */
export type SeasonalTheme =
  | { kind: "none" }
  // Inclusive at both ends, on Kyiv's calendar.
  | { kind: "winter"; from: CalendarDate; until: CalendarDate };

export type SeasonalKind = SeasonalTheme["kind"];

export const WINTER_2026: SeasonalTheme = {
  kind: "winter",
  from: "2026-12-20",
  until: "2027-01-14",
};

/** The one theme the site carries; set to `{ kind: "none" }` to switch everything off early. */
export const CURRENT_THEME: SeasonalTheme = WINTER_2026;

/** ISO dates sort like the days they name, so the window is a string comparison. */
export const activeThemeOn = (theme: SeasonalTheme, today: CalendarDate): SeasonalKind => {
  if (theme.kind === "none") return "none";
  return theme.from <= today && today <= theme.until ? theme.kind : "none";
};

type Env = Readonly<Record<string, string | undefined>>;

/**
 * TEST-ONLY override of "today", so the harness can render the decor on any date. Inert on Vercel
 * (the harness's `next start` runs with NODE_ENV "production", so that cannot be the guard), as
 * `gallery/test-only-failure.ts`. Absent in the browser, where `process.env` has no such key.
 */
export const SEASONAL_TODAY_ENV = "OPIKA_TEST_SEASONAL_TODAY";

export const seasonalTodayOf = (env: Env, now: Date): CalendarDate => {
  const override = env[SEASONAL_TODAY_ENV];
  if (
    !env.VERCEL &&
    !env.VERCEL_ENV &&
    override !== undefined &&
    /^\d{4}-\d{2}-\d{2}$/.test(override)
  ) {
    return override;
  }
  return kyivCalendarDateOf(now);
};

/** The clock a decor component reads; a parameter, so tests pin it. */
export type Clock = () => Date;

const systemClock: Clock = () => new Date();

/** What the decor components ask: which theme is on right now. */
export const seasonalKindNow = (
  clock: Clock = systemClock,
  env: Env = process.env,
  theme: SeasonalTheme = CURRENT_THEME,
): SeasonalKind => activeThemeOn(theme, seasonalTodayOf(env, clock()));
