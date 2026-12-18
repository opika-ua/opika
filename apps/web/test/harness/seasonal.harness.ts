/**
 * The holiday decor, with the window pinned open (`OPIKA_TEST_SEASONAL_TODAY` in playwright.config.ts).
 * Behaviour only: the decor is where it belongs and nowhere else, takes no click or focus, and
 * pushes nothing sideways. Set SEASONAL_SHOTS_DIR to also save the review screenshots (390, 1440).
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { noSidewaysScroll, openRoute } from "./harness";
import type { Viewport } from "./viewports";

const SHOTS_DIR = process.env["SEASONAL_SHOTS_DIR"];

const VIEWPORTS: readonly Viewport[] = [
  { name: "360x740", width: 360, height: 740 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1440x900", width: 1440, height: 900 },
];

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.66" } });

const CARD = "[data-testid='animal-card']";
const DECOR = "[data-testid^='seasonal-']";

test.describe("holiday decor", () => {
  for (const viewport of VIEWPORTS) {
    test(`${viewport.name}: the gallery wears it all, and it takes no click`, async ({ page }) => {
      await openRoute(page, "/", viewport, { readySelector: CARD });
      for (const id of ["seasonal-garland", "seasonal-logo-hats", "seasonal-mascot-hat"]) {
        await expect(page.getByTestId(id).first(), id).toBeAttached();
      }
      await expect(page.getByTestId("seasonal-snow")).toBeAttached();
      // The cat on «дім» is the one wearing the hat.
      await expect(
        page.locator("[data-mascot='cat-lie'] [data-testid='seasonal-mascot-hat']"),
      ).toHaveCount(1);
      expect(await noSidewaysScroll(page), "no sideways scroll").toBe(true);

      const decor = page.locator(DECOR);
      for (const node of await decor.all()) {
        await expect(node).toHaveAttribute("aria-hidden", "true");
      }
      expect(
        await decor.evaluateAll(
          (nodes) =>
            nodes.flatMap((node) => [...node.querySelectorAll("a, button, input, [tabindex]")])
              .length,
        ),
        "nothing focusable inside the decor",
      ).toBe(0);
      // What sits under the heading and the first card is the page, never the decor.
      for (const target of [page.locator("h1").first(), page.locator(CARD).first()]) {
        await target.scrollIntoViewIfNeeded();
        expect(
          await target.evaluate((node) => {
            const box = node.getBoundingClientRect();
            const hit = document.elementFromPoint(
              box.left + box.width / 2,
              box.top + box.height / 2,
            );
            return hit?.closest("[data-testid^='seasonal-']") != null;
          }),
        ).toBe(false);
      }

      if (SHOTS_DIR) {
        mkdirSync(SHOTS_DIR, { recursive: true });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: join(SHOTS_DIR, `gallery-${viewport.name}.png`) });
      }
    });
  }

  test("the 404's mascot wears no hat and gets no snow", async ({ page }) => {
    await openRoute(page, "/no-such-page", VIEWPORTS[1] as Viewport, { readySelector: "main" });
    await expect(page.locator("[data-mascot]").first()).toBeAttached();
    await expect(page.getByTestId("seasonal-mascot-hat")).toHaveCount(0);
    await expect(page.getByTestId("seasonal-snow")).toHaveCount(0);
  });

  for (const viewport of VIEWPORTS) {
    test(`${viewport.name}: the dog filter's lying dog wears the hat too`, async ({ page }) => {
      await openRoute(page, "/?vyd=dog", viewport, { readySelector: CARD });
      await expect(
        page.locator("[data-mascot='dog-lie'] [data-testid='seasonal-mascot-hat']"),
      ).toHaveCount(1);
      if (SHOTS_DIR) {
        mkdirSync(SHOTS_DIR, { recursive: true });
        await page.screenshot({ path: join(SHOTS_DIR, `gallery-dogs-${viewport.name}.png`) });
      }
    });
  }
});
