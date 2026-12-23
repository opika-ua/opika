/**
 * What Google may quote from a page (owner, 2026-12-23): `data-nosnippet` keeps navigation, filters
 * and the footer out, and never covers the heading, the cards or the result count. Read from the
 * served HTML, as a crawler gets it, and on the tags Google honours only: div, span and section.
 */

import { expect, type Page, test } from "@playwright/test";

// TEST-NET-2, a fixed address of its own: `proxy.ts` rate-limits `/` pages per IP.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.186" } });

type Part = {
  readonly label: string;
  readonly css: string;
  /** Only the elements whose text starts with this. */
  readonly startsWith?: string;
  /** How many must be in the HTML; at least one when absent. */
  readonly count?: number;
};

type Reading = { readonly found: number; readonly text: string[]; readonly quotable: string[] };

async function readServed(page: Page, route: string, parts: readonly Part[]) {
  const response = await page.request.get(route);
  expect(response.status(), route).toBe(200);
  return page.evaluate(
    ({ html, parts }) => {
      const honoured = "div[data-nosnippet], span[data-nosnippet], section[data-nosnippet]";
      const doc = new DOMParser().parseFromString(html, "text/html");
      for (const el of doc.querySelectorAll("script, style, template")) el.remove();
      const quotable = (el: Element): string => {
        if (el.closest(honoured)) return "";
        const copy = el.cloneNode(true) as Element;
        for (const marked of copy.querySelectorAll(honoured)) marked.remove();
        return (copy.textContent ?? "").trim();
      };
      const readings: Record<string, Reading> = {};
      for (const part of parts) {
        const found = [...doc.querySelectorAll(part.css)].filter((el) =>
          (el.textContent ?? "").trim().startsWith(part.startsWith ?? ""),
        );
        readings[part.label] = {
          found: found.length,
          text: found.map((el) => (el.textContent ?? "").trim()),
          quotable: found.map(quotable),
        };
      }
      const ignored = [...doc.querySelectorAll("[data-nosnippet]")].filter(
        (el) => !el.matches(honoured),
      );
      return { readings, ignoredOn: ignored.map((el) => el.tagName) };
    },
    { html: await response.text(), parts: [...parts] },
  );
}

/** Soft assertions: one run names every part that is wrong, not only the first. */
async function expectSnippetRules(
  page: Page,
  route: string,
  closed: readonly Part[],
  open: readonly Part[],
) {
  const { readings, ignoredOn } = await readServed(page, route, [...closed, ...open]);
  expect.soft(ignoredOn, `${route}: data-nosnippet on a tag Google ignores`).toEqual([]);
  for (const part of [...closed, ...open]) {
    const reading = readings[part.label] as Reading;
    const where = `${route}: ${part.label}`;
    if (part.count === undefined) expect.soft(reading.found, where).toBeGreaterThan(0);
    else expect.soft(reading.found, where).toBe(part.count);
    expect.soft(reading.text.join(""), `${where} has text`).not.toBe("");
    const wanted = closed.includes(part) ? reading.text.map(() => "") : reading.text;
    expect.soft(reading.quotable, where).toEqual(wanted);
  }
}

const HEADING: Part = { label: "h1", css: "h1", count: 1 };

const CHROME: readonly Part[] = [
  { label: "skip link", css: "[data-testid='skip-link']", count: 1 },
  { label: "header", css: "[data-testid='site-header']", count: 1 },
  { label: "footer", css: "footer", count: 1 },
  // Streamed: with a cold cache it sits outside the footer (`ShowcaseFooterLink.test.tsx`).
  { label: "«Уже вдома» link", css: "a[href='/uzhe-vdoma']", count: 1 },
];

const SPECIES_SWITCH: Part = {
  label: "species switch, both copies",
  css: "[data-testid^='species-toggle']",
  count: 2,
};
const CONTROLS: readonly Part[] = [
  { label: "«Фільтри» trigger", css: "[data-testid='filter-sheet-trigger']", count: 1 },
  { label: "filter sheet", css: "[data-testid='filter-sheet']", count: 1 },
  { label: "sort, both copies", css: "nav[aria-label='Сортування']", count: 2 },
  { label: "desktop selectors", css: "[data-testid='gallery-filter-dropdowns']", count: 1 },
];

const PAGINATION: readonly Part[] = [
  { label: "«Перейти до сторінок»", css: "a[href='#pagination']", count: 1 },
  { label: "pagination", css: "#pagination", count: 1 },
];

const CITIES: Part = { label: "«Міста»", css: "[data-testid='city-links']", count: 1 };
const PILL: Part = { label: "«Познайомитися»", css: "a > div > span", startsWith: "Познайомитися" };
const CHIPS: Part = {
  label: "active filter chips",
  css: "[data-testid='active-filter-chips']",
  count: 1,
};

const CARD_TEXT: readonly Part[] = [
  { label: "card name", css: "[data-testid='card-name']" },
  { label: "card facts", css: "[data-testid='card-meta']" },
  { label: "card freshness", css: "[data-testid='freshness-badge']" },
];
/** Two copies in the gallery (the phone's line, the live region); a filtered shelter page adds desktop's. */
const countLines = (count: number): Part => ({
  label: "result count, every copy",
  css: "p, span[aria-live='polite']",
  startsWith: "Знайдено",
  count,
});
const COUNT = countLines(2);

for (const route of ["/", "/?stor=2", "/tvaryny/vyd/sobaky"]) {
  test(`${route}: only the heading, the count and the cards can be quoted`, async ({ page }) => {
    await expectSnippetRules(
      page,
      route,
      [...CHROME, SPECIES_SWITCH, ...CONTROLS, ...PAGINATION, CITIES, PILL],
      [HEADING, COUNT, ...CARD_TEXT],
    );
  });
}

test("a city page: the organisations block can be quoted, the filter chips cannot", async ({
  page,
}) => {
  await expectSnippetRules(
    page,
    "/tvaryny/misto/brovary",
    [...CHROME, SPECIES_SWITCH, ...CONTROLS, CITIES, PILL],
    [
      HEADING,
      COUNT,
      ...CARD_TEXT,
      { label: "organisations", css: "[data-testid='city-organisations']", count: 1 },
    ],
  );
  await expectSnippetRules(page, "/?vik=adult&rozmir=medium", [CHIPS], [HEADING, COUNT]);
});

async function hrefsOn(page: Page, route: string, prefix: string): Promise<string[]> {
  const html = await (await page.request.get(route)).text();
  const found = html.match(new RegExp(`(?<=href=")${prefix}[0-9a-f-]{36}(?=")`, "g")) ?? [];
  return [...new Set(found)];
}

test("a shelter page: its name, facts and cards can be quoted, its controls cannot", async ({
  page,
}) => {
  const [shelter] = await hrefsOn(page, "/prytulky", "/prytulky/");
  await expectSnippetRules(
    page,
    shelter as string,
    [...CHROME, ...CONTROLS, ...PAGINATION],
    [
      HEADING,
      { label: "trust line", css: "[data-testid='shelter-trust-line']", count: 1 },
      { label: "animals heading", css: "h2", startsWith: "Шукають дім" },
      ...CARD_TEXT,
    ],
  );
  // This shelter lists large dogs only: the cards prove the filtered page is not an empty one.
  await expectSnippetRules(
    page,
    `${shelter}?rozmir=large`,
    [CHIPS],
    [HEADING, countLines(3), ...CARD_TEXT],
  );
});

test("an animal page: the same shelter's other animals cannot be quoted, the animal can", async ({
  page,
}) => {
  const [animal] = await hrefsOn(page, "/", "/tvaryny/");
  await expectSnippetRules(
    page,
    animal as string,
    [
      ...CHROME,
      { label: "same shelter", css: "section:has([data-testid='animal-card'])", count: 1 },
    ],
    [
      HEADING,
      { label: "facts", css: "[data-testid='animal-meta']", count: 1 },
      { label: "story", css: "h2", startsWith: "Моя історія", count: 1 },
      { label: "story text", css: "main h2 + p" },
      { label: "shelter link", css: "main a[href^='/prytulky/']" },
    ],
  );
  // The buttons stay quotable, so their words must not run together either.
  await page.goto(animal as string);
  await expect(page.getByTestId("action-bar")).toHaveText(/Дати сімʼю\s+Поділитись/u);
});

for (const route of [
  "/prytulky",
  "/prytulkam",
  "/pro",
  "/polityka-konfidentsiinosti",
  "/uzhe-vdoma",
]) {
  test(`${route}: the header and the footer cannot be quoted, the page can`, async ({ page }) => {
    await expectSnippetRules(page, route, CHROME, [
      HEADING,
      { label: "main", css: "main", count: 1 },
    ]);
  });
}
