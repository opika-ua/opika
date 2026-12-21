import { REGIONS } from "@opika/db";
import { animalRepo, cityRepo, galleryRepo, shelterRepo } from "@opika/db/repos";
import { citySlugAliases } from "@opika/db/schema";
import { makeAnimal, makeCity, makeShelter } from "@opika/db/test";
import type { CityId, ShelterVerification } from "@opika/domain";
import { render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { anonymousRouterClient } from "../../../../api/server-client";
import { createTestHarness, type TestHarness } from "../../../../api/test-harness";
import { loadCityPage } from "../../../../features/gallery/city-page-load";
import { EmptyCityScreen, readEmptyCity } from "../../../../features/gallery/EmptyCityScreen";
import { WithMockRouter } from "../../../../features/gallery/test-router";
import { buildSitemapEntries } from "../../../../seo/sitemap-entries";
import { galleryCanonicalOf, readGallery, renderGallery } from "../../page";

let h: TestHarness;

beforeAll(async () => {
  h = await createTestHarness();
});
afterAll(async () => {
  await h.cleanup();
});
beforeEach(async () => {
  await h.truncate();
});

const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);
const EVIDENCE = { items: [], submittedAt: daysAgo(30) };
const PENDING: ShelterVerification = {
  status: "pending",
  submittedAt: daysAgo(3),
  evidence: EVIDENCE,
};
const PAUSED: ShelterVerification = {
  status: "paused",
  verifiedAt: daysAgo(30),
  verifiedBy: "m0000000-0000-4000-8000-000000000001" as never,
  pausedAt: daysAgo(2),
  pausedBy: { kind: "moderator", moderatorId: "m0000000-0000-4000-8000-000000000001" as never },
  reason: { code: "relocation", note: null },
  evidence: EVIDENCE,
};

async function seedCity(slug: string, uk: string, extra: Parameters<typeof makeCity>[0] = {}) {
  const city = makeCity({
    slug: slug as never,
    name: { uk, en: { text: slug, provenance: "human" } },
    ...extra,
  });
  await cityRepo(h.db).insert(city);
  return city.id;
}

async function seedShelter(cityId: CityId, extra: Parameters<typeof makeShelter>[0] = {}) {
  const shelter = makeShelter({
    publicLocation: {
      precision: "fuzzed_address",
      cityId,
      district: null,
      approximate: { center: { lat: 50.51, lng: 30.79 }, precisionMetres: 1000 } as never,
    },
    ...extra,
  });
  await shelterRepo(h.db).insert(shelter);
  return shelter.id;
}

const load = (slug: string) => loadCityPage(slug, anonymousRouterClient(h.db));

describe("/tvaryny/misto/{slug}: indexed only with an indexable animal (SEO B3), empty otherwise", () => {
  it("answers for a city with a verified shelter's listed animal", async () => {
    const brovary = await seedCity("brovary", "Бровари");
    const shelter = await seedShelter(brovary);
    await animalRepo(h.db).insert(makeAnimal({ shelterId: shelter, species: "cat" }), brovary);

    const result = await load("brovary");
    expect(result).toMatchObject({ kind: "city", city: { slug: "brovary" }, species: ["cat"] });
  });

  it("is not found for an unknown slug and a legacy id; a known city with no animal is empty", async () => {
    const irpin = await seedCity("irpin", "Ірпінь");
    const brovary = await seedCity("brovary", "Бровари");
    const shelter = await seedShelter(brovary);
    await animalRepo(h.db).insert(makeAnimal({ shelterId: shelter }), brovary);

    expect(await load("atlantis")).toEqual({ kind: "not_found" });
    expect(await load("irpin")).toMatchObject({
      kind: "empty",
      city: { id: irpin, slug: "irpin" },
    });
    // An id was never a city page address, with or without animals.
    expect(await load(brovary)).toEqual({ kind: "not_found" });
    expect(await load(irpin)).toEqual({ kind: "not_found" });
  });

  it("is empty when the only animals belong to an early-listed or a paused shelter", async () => {
    const early = await seedCity("bucha", "Буча");
    const paused = await seedCity("obukhiv", "Обухів");
    const earlyShelter = await seedShelter(early, {
      verification: PENDING,
      earlyListingSince: daysAgo(2),
    });
    const pausedShelter = await seedShelter(paused, { verification: PAUSED });
    await animalRepo(h.db).insert(makeAnimal({ shelterId: earlyShelter }), early);
    await animalRepo(h.db).insert(makeAnimal({ shelterId: pausedShelter }), paused);

    expect(await load("bucha")).toMatchObject({ kind: "empty", city: { slug: "bucha" } });
    expect(await load("obukhiv")).toMatchObject({ kind: "empty", city: { slug: "obukhiv" } });
  });

  it("an animal fostered in another city puts up that city's page, not only its shelter's", async () => {
    const kyiv = await seedCity("kyiv", "Київ");
    const irpin = await seedCity("irpin", "Ірпінь");
    const shelter = await seedShelter(kyiv);
    await animalRepo(h.db).insert(makeAnimal({ shelterId: shelter }), irpin);

    expect(await load("irpin")).toMatchObject({ kind: "city", city: { slug: "irpin" } });
    expect(await load("kyiv")).toMatchObject({ kind: "empty", city: { slug: "kyiv" } });
  });

  it("a former slug of a city with a page is moved to the current slug", async () => {
    const brovary = await seedCity("brovary-kyivska", "Бровари");
    const shelter = await seedShelter(brovary);
    await animalRepo(h.db).insert(makeAnimal({ shelterId: shelter }), brovary);
    await h.db
      .insert(citySlugAliases)
      .values({ slug: "brovary", cityId: brovary, reason: "legacy" });

    expect(await load("brovary")).toEqual({
      kind: "moved",
      slug: "brovary-kyivska",
      speciesPages: new Set(),
    });
  });
});

describe("/tvaryny/misto/{slug}: a known city with no animal (owner, 2026-12-21)", () => {
  const LVIV_OBLAST = REGIONS.find((region) => region.slug === "lvivska")?.id;
  const KYIV_CITY = REGIONS.find((region) => region.slug === "kyiv")?.id;

  async function renderEmpty(slug: string) {
    const result = await load(slug);
    if (result.kind !== "empty") throw new Error(`expected the empty page, got ${result.kind}`);
    const reads = await readEmptyCity(result.city, anonymousRouterClient(h.db));
    if (reads.kind !== "reads") throw new Error(`expected the reads, got ${reads.kind}`);
    render(
      <WithMockRouter>
        <EmptyCityScreen city={result.city} reads={reads} kabinetSignedIn={false} />
      </WithMockRouter>,
    );
  }

  it("a former slug of an empty city is moved to the current slug", async () => {
    const irpin = await seedCity("irpin-kyivska", "Ірпінь");
    await h.db.insert(citySlugAliases).values({ slug: "irpin", cityId: irpin, reason: "legacy" });

    expect(await load("irpin")).toEqual({
      kind: "moved",
      slug: "irpin-kyivska",
      speciesPages: new Set(),
    });
  });

  it("shows the line, the oblast and gallery links, and only the oblast's cities with a page", async () => {
    await seedCity("irpin", "Ірпінь");
    const brovary = await seedCity("brovary", "Бровари");
    const lviv = await seedCity("lviv", "Львів", { regionId: LVIV_OBLAST as never });
    const bucha = await seedCity("bucha", "Буча");
    await animalRepo(h.db).insert(makeAnimal({ shelterId: await seedShelter(brovary) }), brovary);
    await animalRepo(h.db).insert(makeAnimal({ shelterId: await seedShelter(lviv) }), lviv);
    // Visible in the gallery but no page: an early-listed shelter's animal.
    const early = await seedShelter(bucha, {
      verification: PENDING,
      earlyListingSince: daysAgo(2),
    });
    await animalRepo(h.db).insert(makeAnimal({ shelterId: early }), bucha);

    await renderEmpty("irpin");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Ірпінь");
    expect(screen.getByText("Зараз тут немає тварин, які шукають дім.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Тварини області: Київська" }).getAttribute("href"),
    ).toBe("/?obl=kyivska");
    expect(screen.getByRole("link", { name: "Усі тварини" }).getAttribute("href")).toBe("/");
    const nearby = within(screen.getByRole("navigation", { name: "Міста" }));
    expect(nearby.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/tvaryny/misto/brovary",
    ]);
  });

  /** The heading's own block: the H1 and, when the name needs one, the qualifier line under it. */
  const headingBlock = () => {
    const block = screen.getByRole("heading", { level: 1 }).parentElement;
    if (block === null) throw new Error("the heading has no parent");
    return block;
  };

  it("the H1 is the bare name; the oblast the title adds is a line of its own under it", async () => {
    await seedCity("vyshneve", "Вишневе", { nameScope: "unique_in_region" });

    await renderEmpty("vyshneve");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Вишневе");
    const qualifier = screen.getByText("Київська обл.");
    const line = screen.getByText("Зараз тут немає тварин, які шукають дім.");
    expect(qualifier).not.toBe(line);
    expect(headingBlock().contains(qualifier)).toBe(true);
    expect(headingBlock().contains(line)).toBe(false);
  });

  it("a namesake inside its oblast gets the raion and the oblast on that line", async () => {
    await seedCity("vyshneve-buchanskyi", "Вишневе", {
      nameScope: "unique_in_district",
      district: { uk: "Бучанський район" },
    });

    await renderEmpty("vyshneve-buchanskyi");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Вишневе");
    expect(headingBlock().textContent).toBe("ВишневеБучанський р-н, Київська обл.");
    expect(screen.getByText("Бучанський р-н, Київська обл.")).toBeTruthy();
  });

  it("a name unique in Ukraine still gets the oblast line, though the title adds none", async () => {
    await seedCity("irpin", "Ірпінь", { nameScope: "unique_in_ukraine" });

    await renderEmpty("irpin");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Ірпінь");
    expect(headingBlock().textContent).toBe("ІрпіньКиївська обл.");
  });

  it("has no oblast link and no qualifier line for a city that is its own region", async () => {
    await seedCity("kyiv", "Київ", {
      kind: "special_status_city",
      nameScope: "unique_in_region",
      regionId: KYIV_CITY as never,
    });

    await renderEmpty("kyiv");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Київ");
    expect(headingBlock().textContent).toBe("Київ");
    expect(screen.queryByTestId("empty-city-region")).toBeNull();
    expect(screen.getByRole("link", { name: "Усі тварини" }).getAttribute("href")).toBe("/");
  });

  it("leaves the cities block out when no city of the oblast has a page", async () => {
    await seedCity("irpin", "Ірпінь");
    const lviv = await seedCity("lviv", "Львів", { regionId: LVIV_OBLAST as never });
    await animalRepo(h.db).insert(makeAnimal({ shelterId: await seedShelter(lviv) }), lviv);

    await renderEmpty("irpin");

    expect(screen.queryByRole("navigation", { name: "Міста" })).toBeNull();
  });

  it("is never in the sitemap; the city with animals is", async () => {
    await seedCity("irpin", "Ірпінь");
    const brovary = await seedCity("brovary", "Бровари");
    await animalRepo(h.db).insert(makeAnimal({ shelterId: await seedShelter(brovary) }), brovary);

    expect((await load("irpin")).kind).toBe("empty");
    const entries = await buildSitemapEntries(true, {
      animals: async () => [],
      cities: () => galleryRepo(h.db).cityPages({ now: new Date() }),
      speciesCounts: async () => ({ dog: 0, cat: 0 }),
      showcaseIndexable: async () => false,
      photoBaseUrl: undefined,
    });
    const cityPaths = entries
      .map((entry) => new URL(entry.url).pathname)
      .filter((path) => path.startsWith("/tvaryny/misto/"));
    expect(cityPaths).toEqual(["/tvaryny/misto/brovary"]);
  });
});

describe("/tvaryny: the heading", () => {
  it("is named «Шукають дім»: the mascot perched on «дім» is hidden, the word is not", async () => {
    const brovary = await seedCity("brovary", "Бровари");
    await animalRepo(h.db).insert(makeAnimal({ shelterId: await seedShelter(brovary) }), brovary);

    render(<WithMockRouter>{await renderGallery(anonymousRouterClient(h.db), {})}</WithMockRouter>);

    const heading = screen.getByRole("heading", { level: 1, name: "Шукають дім" });
    expect(heading.querySelector("svg[aria-hidden='true']")).not.toBeNull();
  });
});

describe("a page past the last one (owner, 2026-11-27)", () => {
  /** 25 animals: two pages of 24. */
  async function twoPages() {
    const brovary = await seedCity("brovary", "Бровари");
    const shelterId = await seedShelter(brovary);
    await animalRepo(h.db).insertMany(
      Array.from({ length: 25 }, () => ({ animal: makeAnimal({ shelterId }), cityId: brovary })),
    );
    return brovary;
  }

  it("?stor=99 is a redirect to the last page, the other params kept in their order", async () => {
    await twoPages();
    const client = anonymousRouterClient(h.db);
    expect(await readGallery(client, { stor: "99" })).toEqual({
      kind: "redirect",
      href: "/?stor=2",
    });
    expect(await readGallery(client, { vyd: "dog", stor: "99", utm: "x" })).toEqual({
      kind: "redirect",
      href: "/?vyd=dog&stor=2&utm=x",
    });
    // The last page itself is served, not redirected.
    expect((await readGallery(client, { stor: "2" })).kind).toBe("reads");
  });

  it("the redirect is a 308; a city page's stays on the city page, and page 1 drops «stor»", async () => {
    await twoPages();
    const client = anonymousRouterClient(h.db);
    await expect(renderGallery(client, { stor: "99" })).rejects.toMatchObject({
      digest: expect.stringMatching(/^NEXT_REDIRECT;replace;\/\?stor=2;308;/),
    });
    const result = await load("brovary");
    if (result.kind !== "city") throw new Error(`expected the city, got ${result.kind}`);
    // No cat matches on the city page: its only page is page 1, so «stor» goes and «vyd» stays.
    expect(await readGallery(client, { stor: "99", vyd: "cat" }, { city: result.city })).toEqual({
      kind: "redirect",
      href: "/tvaryny/misto/brovary?vyd=cat",
    });
  });
});

describe("/tvaryny/misto/{slug}: the page body", () => {
  it("shows the heading, the approved intro and the city's gallery, its links staying on the city page", async () => {
    const brovary = await seedCity("brovary", "Бровари");
    const kyiv = await seedCity("kyiv", "Київ");
    const shelter = await seedShelter(brovary);
    await animalRepo(h.db).insertMany([
      {
        animal: makeAnimal({ shelterId: shelter, name: "Мурчик", species: "cat" }),
        cityId: brovary,
      },
      { animal: makeAnimal({ shelterId: shelter, name: "Бровко" }), cityId: kyiv },
    ]);
    const result = await load("brovary");
    if (result.kind !== "city") throw new Error(`expected the city, got ${result.kind}`);

    const element = await renderGallery(
      anonymousRouterClient(h.db),
      // A city page ignores a place param in its own query: the city comes from the path.
      { misto: "kyiv", vyd: "cat" },
      false,
      { city: result.city },
    );
    render(<WithMockRouter>{element}</WithMockRouter>);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Шукають дім: Бровари");
    expect(
      screen.getByText(
        "Тварини з притулків і від волонтерів із міста Бровари. Оберіть тварину й напишіть напряму – контакти на кожній картці.",
      ),
    ).toBeTruthy();
    const grid = within(screen.getByTestId("gallery-grid"));
    expect(grid.getAllByRole("link").map((link) => link.textContent)).toEqual([
      expect.stringContaining("Мурчик"),
    ]);
    // Another filter keeps the visitor on the city page; «all species» drops only the species.
    const dogs = screen.getAllByTestId("species-dog")[0];
    const any = screen.getAllByTestId("species-any")[0];
    expect(dogs?.getAttribute("href")).toBe("/tvaryny/misto/brovary?vyd=dog");
    expect(any?.getAttribute("href")).toBe("/tvaryny/misto/brovary");
  });
});

describe("/?misto=: keeps working, its links lead to the city page when it exists", () => {
  it("renders the filtered gallery (no redirect), and its one-city links go to the city page", async () => {
    const brovary = await seedCity("brovary", "Бровари");
    const shelter = await seedShelter(brovary);
    await animalRepo(h.db).insert(makeAnimal({ shelterId: shelter, name: "Мурчик" }), brovary);

    const element = await renderGallery(anonymousRouterClient(h.db), { misto: "brovary" });
    render(<WithMockRouter>{element}</WithMockRouter>);

    const grid = within(screen.getByTestId("gallery-grid"));
    expect(grid.getByRole("link").textContent).toContain("Мурчик");
    expect(screen.getAllByTestId("species-cat")[0]?.getAttribute("href")).toBe(
      "/tvaryny/misto/brovary?vyd=cat",
    );
  });

  it("its canonical is the city page with the page number when the city has one, «/tvaryny» otherwise", async () => {
    const brovary = await seedCity("brovary", "Бровари");
    const bucha = await seedCity("bucha", "Буча");
    // 25 in Brovary: two real pages, since a page past the last one now redirects.
    const shelterId = await seedShelter(brovary);
    await animalRepo(h.db).insertMany(
      Array.from({ length: 25 }, () => ({ animal: makeAnimal({ shelterId }), cityId: brovary })),
    );
    const early = await seedShelter(bucha, {
      verification: PENDING,
      earlyListingSince: daysAgo(2),
    });
    await animalRepo(h.db).insert(makeAnimal({ shelterId: early }), bucha);
    const canonicalOf = async (searchParams: Record<string, string>) =>
      galleryCanonicalOf(await readGallery(anonymousRouterClient(h.db), searchParams));

    // 25 dogs in Brovary: its dogs' page exists, so one city and dogs alone go there (round 4).
    expect(await canonicalOf({ misto: "brovary", vyd: "dog", stor: "2" })).toBe(
      "/tvaryny/misto/brovary/vyd/sobaky?stor=2",
    );
    // No cat there: no cats' page, so the city page.
    expect(await canonicalOf({ misto: "brovary", vyd: "cat" })).toBe("/tvaryny/misto/brovary");
    expect(await canonicalOf({ misto: "brovary" })).toBe("/tvaryny/misto/brovary");
    expect(await canonicalOf({ misto: "bucha" })).toBe("/");
    expect(await canonicalOf({ misto: "brovary,bucha" })).toBe("/");
    // 25 dogs of a verified shelter: the dogs' page exists, so one species alone goes there.
    expect(await canonicalOf({ vyd: "dog", stor: "2" })).toBe("/tvaryny/vyd/sobaky?stor=2");
    // The plain list's pages are each their own (a non-default sort: filter-url.test).
    expect(await canonicalOf({ stor: "2" })).toBe("/?stor=2");
    expect(await canonicalOf({})).toBe("/");
  });

  it("a city whose only shelter is early-listed has no page, so its links keep «?misto=»", async () => {
    const bucha = await seedCity("bucha", "Буча");
    const shelter = await seedShelter(bucha, {
      verification: PENDING,
      earlyListingSince: daysAgo(2),
    });
    await animalRepo(h.db).insert(makeAnimal({ shelterId: shelter }), bucha);

    const element = await renderGallery(anonymousRouterClient(h.db), { misto: "bucha" });
    render(<WithMockRouter>{element}</WithMockRouter>);

    expect(screen.getAllByTestId("species-cat")[0]?.getAttribute("href")).toBe(
      "/?misto=bucha&vyd=cat",
    );
  });
});
