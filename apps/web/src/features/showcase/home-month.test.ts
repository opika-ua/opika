import { fillTemplate, ukPublic as uk } from "@opika/i18n/public";
import { describe, expect, it } from "vitest";
import { homeMonthLabel } from "./home-month";

/**
 * Exact strings on purpose (owner, 2026-11-30): the label is cut from `formatToParts` of a full
 * date, so an ICU update that renames or reorders the parts must fail here, not read oddly on the page.
 */
describe("homeMonthLabel", () => {
  it("reads «Удома з листопада 2026»: the genitive month and the year, no day, no «р.»", () => {
    expect(
      fillTemplate(uk.showcase.homeSince, { month: homeMonthLabel({ year: 2026, month: 11 }) }),
    ).toBe("Удома з листопада 2026");
  });

  it.each([
    [{ year: 2027, month: 1 }, "січня 2027"],
    [{ year: 2026, month: 3 }, "березня 2026"],
    [{ year: 2026, month: 12 }, "грудня 2026"],
  ])("%o is «%s»", (adopted, label) => {
    expect(homeMonthLabel(adopted)).toBe(label);
  });
});
