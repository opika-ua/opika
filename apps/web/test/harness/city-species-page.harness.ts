/**
 * SEO round 4: a city × species landing page against a real server and the seeded corpus. In the
 * seed Brovary has well over 5 verified shelters' dogs and a single cat, so its dogs have a page
 * and its cats have none. Flows only, found by role, text and the served `<head>`.
 */

import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { openRoute } from "./harness";
import { DESKTOP } from "./viewports";

// TEST-NET-2, a fixed address of its own: `proxy.ts` rate-limits these pages per IP.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.133" } });

const CITY_PAGE = "/tvaryny/misto/brovary";
const DOGS_PAGE = `${CITY_PAGE}/vyd/sobaky`;
const CARD = "[data-testid='animal-card']";
const CANONICAL = "link[rel='canonical']";

test("the dogs' page answers with its heading, the city row's title and its own canonical", async ({
  page,
}) => {
  const response = await page.goto(DOGS_PAGE);
  expect(response?.status()).toBe(200);
  await page.locator(CARD).first().waitFor({ state: "visible" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Собаки шукають дім: Бровари");
  expect(await page.title()).toMatch(/^Взяти собаку з притулку – Бровари( – Opika)?$/u);
  await expect(page.locator(CANONICAL)).toHaveAttribute(
    "href",
    /\/tvaryny\/misto\/brovary\/vyd\/sobaky$/,
  );
});

test("below the threshold, for an unknown species or an unknown city, there is no page: a 404", async ({
  page,
}) => {
  for (const path of [
    `${CITY_PAGE}/vyd/koty`,
    `${CITY_PAGE}/vyd/khomiaky`,
    "/tvaryny/misto/atlantis/vyd/sobaky",
  ]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
  }
});

test("the city page with one species that has a page canonicalises to it, the page number kept", async ({
  page,
}) => {
  await page.goto(`${CITY_PAGE}?vyd=dog&sort=longest_waiting&stor=2`);
  await expect(page.locator(CANONICAL)).toHaveAttribute(
    "href",
    /\/tvaryny\/misto\/brovary\/vyd\/sobaky\?stor=2$/,
  );
  // The cats have no page there: the city page stays the canonical.
  await page.goto(`${CITY_PAGE}?vyd=cat`);
  await expect(page.locator(CANONICAL)).toHaveAttribute("href", /\/tvaryny\/misto\/brovary$/);
});

test("the city page's dogs switch leads to the dogs' page", async ({ page }) => {
  await openRoute(page, CITY_PAGE, DESKTOP, { readySelector: CARD });
  await page.getByTestId("species-dog").click();
  await page.waitForURL((url) => url.pathname === DOGS_PAGE && url.search === "");
});

/** Every breadcrumb item of the page the browser is on: positions from 1, each URL answering 200. */
async function expectBreadcrumbItemsAnswer(
  page: Page,
  request: APIRequestContext,
  expectedPaths: readonly string[],
) {
  const lists = (await page.locator('script[type="application/ld+json"]').allTextContents())
    .map((text) => JSON.parse(text))
    .filter((entry) => entry["@type"] === "BreadcrumbList");
  expect(lists).toHaveLength(1);
  const items = lists[0].itemListElement as { position: number; item: string }[];
  expect(items.map((i) => i.position)).toEqual(items.map((_, index) => index + 1));
  expect(items.map((i) => new URL(i.item).pathname)).toEqual(expectedPaths);
  for (const { item } of items) {
    const response = await request.get(new URL(item).pathname, { maxRedirects: 0 });
    expect(response.status(), item).toBe(200);
  }
}

test("the dogs' page's breadcrumbs are gallery > city > dogs, and every item answers 200", async ({
  page,
  request,
}) => {
  await page.goto(DOGS_PAGE);
  await expectBreadcrumbItemsAnswer(page, request, ["/", CITY_PAGE, DOGS_PAGE]);
});
