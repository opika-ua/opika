import { describe, expect, it } from "vitest";
import {
  activeThemeOn,
  SEASONAL_TODAY_ENV,
  seasonalKindNow,
  seasonalTodayOf,
  WINTER_2026,
} from "./season";

describe("activeThemeOn", () => {
  it("is on from the first day of the window to the last, inclusive, and off either side", () => {
    expect(activeThemeOn(WINTER_2026, "2026-12-19")).toBe("none");
    expect(activeThemeOn(WINTER_2026, "2026-12-20")).toBe("winter");
    expect(activeThemeOn(WINTER_2026, "2026-12-31")).toBe("winter");
    expect(activeThemeOn(WINTER_2026, "2027-01-01")).toBe("winter");
    expect(activeThemeOn(WINTER_2026, "2027-01-14")).toBe("winter");
    expect(activeThemeOn(WINTER_2026, "2027-01-15")).toBe("none");
  });

  it("is off whatever the date when the theme is none", () => {
    expect(activeThemeOn({ kind: "none" }, "2026-12-25")).toBe("none");
  });
});

describe("seasonalKindNow", () => {
  const at = (iso: string) => () => new Date(iso);

  it("reads the day on Kyiv's calendar, not UTC's", () => {
    // 22:30 UTC on the 19th is 00:30 on the 20th in Kyiv (UTC+2 in winter).
    expect(seasonalKindNow(at("2026-12-19T22:30:00Z"), {})).toBe("winter");
    expect(seasonalKindNow(at("2026-12-19T21:59:00Z"), {})).toBe("none");
    // 22:00 UTC on the 14th is already the 15th in Kyiv: the decor is gone.
    expect(seasonalKindNow(at("2027-01-14T21:59:00Z"), {})).toBe("winter");
    expect(seasonalKindNow(at("2027-01-14T22:00:00Z"), {})).toBe("none");
  });

  it("takes the harness's date override, but never on Vercel or when malformed", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    expect(seasonalTodayOf({ [SEASONAL_TODAY_ENV]: "2026-12-24" }, now)).toBe("2026-12-24");
    expect(seasonalTodayOf({ [SEASONAL_TODAY_ENV]: "2026-12-24", VERCEL: "1" }, now)).toBe(
      "2026-06-01",
    );
    expect(
      seasonalTodayOf({ [SEASONAL_TODAY_ENV]: "2026-12-24", VERCEL_ENV: "production" }, now),
    ).toBe("2026-06-01");
    expect(seasonalTodayOf({ [SEASONAL_TODAY_ENV]: "soon" }, now)).toBe("2026-06-01");
  });
});
