import type { CalendarDate } from "./calendar-date";

/**
 * Kyiv's calendar date of an instant, with no zod: `core` re-exports it for client code
 * (the seasonal header decor among it). `calendar-date.ts` re-exports it for everyone else.
 */

/**
 * The day the people using the site live in. Every shelter is in one
 * Ukrainian oblast, so "today" and "in the future" are Kyiv's calendar, not
 * UTC's: at 01:00 in Kyiv the UTC date is still yesterday.
 */
export const KYIV_TIME_ZONE = "Europe/Kyiv";

let kyivDateFormat: Intl.DateTimeFormat | undefined;

/**
 * Kyiv's year, month and day of an instant, read by `calendarDateFromParts`.
 * Built on first use, not at module load, because this module ships in the
 * kabinet's client bundle: a browser whose time-zone data predates the 2022
 * rename knows only `Europe/Kiev` and would throw while loading the module.
 * The two names are the same zone.
 */
const kyivFormat = (): Intl.DateTimeFormat => {
  if (kyivDateFormat === undefined) {
    const options = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
    try {
      kyivDateFormat = new Intl.DateTimeFormat("en-CA", { ...options, timeZone: KYIV_TIME_ZONE });
    } catch {
      kyivDateFormat = new Intl.DateTimeFormat("en-CA", { ...options, timeZone: "Europe/Kiev" });
    }
  }
  return kyivDateFormat;
};

/**
 * The ISO date (`YYYY-MM-DD`) a formatter's year, month and day parts name.
 * Never `format()`'s string: that follows the locale's pattern, which ICU
 * versions have changed (`en-CA` among them), and this runs in whatever
 * browser opens the form.
 */
export const calendarDateFromParts = (
  format: Pick<Intl.DateTimeFormat, "formatToParts">,
  instant: Date,
): CalendarDate => {
  const parts = format.formatToParts(instant);
  const part = (type: "year" | "month" | "day", length: number): string => {
    const value = parts.find((candidate) => candidate.type === type)?.value;
    if (value === undefined) throw new Error(`The formatted date has no ${type}`);
    return value.padStart(length, "0");
  };
  return `${part("year", 4)}-${part("month", 2)}-${part("day", 2)}`;
};

/** The calendar date an instant falls on in Kyiv. */
export const kyivCalendarDateOf = (instant: Date): CalendarDate =>
  calendarDateFromParts(kyivFormat(), instant);
