import { z } from "zod";

/**
 * A calendar date with no time of day (`YYYY-MM-DD`): what a date input
 * yields, and what a person means by "the day it arrived". Kept as a string
 * at the boundary so no time zone can shift it by a day on the way in.
 */
export const CalendarDateSchema = z.iso.date();
export type CalendarDate = z.infer<typeof CalendarDateSchema>;

export {
  calendarDateFromParts,
  KYIV_TIME_ZONE,
  kyivCalendarDateOf,
} from "./kyiv-calendar-date";

/**
 * The instant a calendar date from the form is stored as: UTC midnight of
 * that date. Not every stored instant is one (seeded birth dates carry a time
 * of day), so a stored instant is read back as a date through
 * `kyivCalendarDateOf`. UTC midnight's Kyiv date is the same date (Kyiv is
 * ahead of UTC all year), so `kyivCalendarDateOf` gives this one back
 * unchanged.
 */
export const instantOfCalendarDate = (date: CalendarDate): Date =>
  new Date(`${date}T00:00:00.000Z`);

/**
 * The same day `years` years earlier, as a date string. Compared as a string
 * against other ISO dates, which sort like the dates they name, so a 29
 * February with no counterpart (`1998-02-29`) still bounds correctly: the
 * 28th falls before it, the 1st of March after.
 */
export const calendarDateYearsBefore = (date: CalendarDate, years: number): string => {
  const [year, rest] = [date.slice(0, 4), date.slice(4)];
  return `${String(Number(year) - years).padStart(4, "0")}${rest}`;
};

/** A calendar month (`YYYY-MM`): when a document was issued, where the day does not matter. */
export const YearMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export type YearMonth = z.infer<typeof YearMonthSchema>;

/** The month a calendar date falls in. */
export const yearMonthOf = (date: CalendarDate): YearMonth => date.slice(0, 7);

const monthIndex = (month: YearMonth): number =>
  Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;

/** Whole months from `from` to `to`; negative when `from` is later. */
export const monthsBetween = (from: YearMonth, to: YearMonth): number =>
  monthIndex(to) - monthIndex(from);

/** The month `months` before `month`. */
export const yearMonthMonthsBefore = (month: YearMonth, months: number): YearMonth => {
  const index = monthIndex(month) - months;
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
};
