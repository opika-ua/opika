/**
 * BR-7 against a real server: every public page's og:image and twitter:image point at a route that
 * answers a 1200x630 PNG, and the site card and the per-animal card are reachable by anyone.
 */

import { expect, test } from "@playwright/test";
import { openRoute } from "./harness";
import { DETAIL_DESKTOP } from "./viewports";

const CARD = "[data-testid='animal-card']";
// TEST-NET-3: this file's own request budget, apart from the other specs' addresses.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.41" } });

function pngSize(bytes: Buffer): { width: number; height: number } {
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test("an animal page's preview tags point at a 1200x630 PNG that renders", async ({ page }) => {
  await openRoute(page, "/", DETAIL_DESKTOP, { readySelector: CARD });
  const href = await page.locator(CARD).first().getAttribute("href");
  await page.goto(href as string);

  const meta = (selector: string) => page.locator(selector).first().getAttribute("content");
  const ogImage = await meta("meta[property='og:image']");
  const twitterImage = await meta("meta[name='twitter:image']");
  expect(await meta("meta[name='twitter:card']")).toBe("summary_large_image");
  expect(await meta("meta[property='og:image:width']")).toBe("1200");
  expect(await meta("meta[property='og:image:height']")).toBe("630");
  expect(ogImage).toContain("/opengraph-image");
  expect(twitterImage).toContain("/opengraph-image");

  // The tag carries the public origin; the test server answers on its own host.
  const path = new URL(ogImage as string).pathname + new URL(ogImage as string).search;
  const response = await page.request.get(path);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
  const body = await response.body();
  expect(pngSize(body)).toEqual({ width: 1200, height: 630 });
  // A seeded animal has a photo, so this is well beyond the few KB of an empty card.
  expect(body.length).toBeGreaterThan(50_000);
});

// A page's own `openGraph` once dropped the root's file-based image: every public page type is checked.
test("every public page type previews with a 1200x630 PNG in og:image and twitter:image", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openRoute(page, "/", DETAIL_DESKTOP, { readySelector: CARD });
  const animal = (await page.locator(CARD).first().getAttribute("href")) as string;
  await page.goto(animal);
  const shelter = (await page
    .locator("a[href^='/prytulky/']")
    .first()
    .getAttribute("href")) as string;

  const checked = new Set<string>();
  for (const route of [
    "/",
    "/?stor=2",
    "/uzhe-vdoma",
    "/pro",
    "/prytulkam",
    "/prytulky",
    "/polityka-konfidentsiinosti",
    "/tvaryny/misto/brovary",
    "/tvaryny/misto/brovary/vyd/sobaky",
    "/tvaryny/vyd/sobaky",
    shelter,
    animal,
  ]) {
    await page.goto(route);
    const meta = (selector: string) => page.locator(selector).first().getAttribute("content");
    const ogImage = await meta("meta[property='og:image']");
    expect(ogImage, route).toContain("/opengraph-image");
    expect(await meta("meta[name='twitter:image']"), route).toBe(ogImage);
    expect(await meta("meta[name='twitter:card']"), route).toBe("summary_large_image");
    // A page that sets its own `robots` drops the root's, the large thumbnail with it.
    expect(await meta("meta[name='robots']"), route).toBe("index, follow, max-image-preview:large");

    const url = new URL(ogImage as string);
    const path = url.pathname + url.search;
    if (checked.has(path)) continue;
    checked.add(path);
    const response = await page.request.get(path);
    expect(response.status(), route).toBe(200);
    expect(response.headers()["content-type"], route).toBe("image/png");
    expect(pngSize(await response.body()), route).toEqual({ width: 1200, height: 630 });
  }
});

// og:url once named nothing: it must be the page's own canonical, absolute, on every public page type.
test("every public page type's og:url is its canonical link, absolute", async ({ page }) => {
  await openRoute(page, "/", DETAIL_DESKTOP, { readySelector: CARD });
  const animal = (await page.locator(CARD).first().getAttribute("href")) as string;
  await page.goto(animal);
  const shelter = (await page
    .locator("a[href^='/prytulky/']")
    .first()
    .getAttribute("href")) as string;

  for (const route of [
    "/",
    "/?stor=2",
    "/?vyd=dog",
    "/pro",
    "/prytulkam",
    "/prytulky",
    "/polityka-konfidentsiinosti",
    "/tvaryny/misto/brovary",
    "/tvaryny/misto/brovary/vyd/sobaky",
    "/tvaryny/vyd/sobaky",
    shelter,
    animal,
  ]) {
    await page.goto(route);
    const canonical = await page.locator("link[rel='canonical']").getAttribute("href");
    const ogUrl = await page.locator("meta[property='og:url']").first().getAttribute("content");
    expect(canonical, route).toMatch(/^https:\/\//);
    expect(ogUrl, route).toBe(canonical);
  }
});

test("the site card renders and an unknown animal falls back to a card, with no cookie", async ({
  playwright,
  baseURL,
}) => {
  const anonymous = await playwright.request.newContext({
    baseURL: baseURL as string,
    extraHTTPHeaders: { "x-forwarded-for": "203.0.113.41" },
    storageState: { cookies: [], origins: [] },
  });
  const site = await anonymous.get("/opengraph-image");
  expect(site.status()).toBe(200);
  expect(pngSize(await site.body())).toEqual({ width: 1200, height: 630 });
  // Step 14 BR-7: the per-animal image is public with its page (an unknown id still answers a card).
  const missing = await anonymous.get(
    "/tvaryny/00000000-0000-4000-8000-000000000000/opengraph-image",
  );
  expect(missing.status()).toBe(200);
  expect(pngSize(await missing.body())).toEqual({ width: 1200, height: 630 });
  await anonymous.dispose();
});
