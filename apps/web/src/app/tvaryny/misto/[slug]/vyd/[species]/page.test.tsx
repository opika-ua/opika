import { animalRepo, cityRepo, shelterRepo } from "@opika/db/repos";
import { citySlugAliases } from "@opika/db/schema";
import { makeAnimal, makeCity, makeShelter } from "@opika/db/test";
import type { AnimalSpecies, CityId, ShelterId } from "@opika/domain";
import { render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { anonymousRouterClient } from "../../../../../../api/server-client";
import { createTestHarness, type TestHarness } from "../../../../../../api/test-harness";
import {
  loadCityPage,
  loadCitySpeciesPage,
} from "../../../../../../features/gallery/city-page-load";
import { WithMockRouter } from "../../../../../../features/gallery/test-router";
import { galleryCanonicalOf, readGallery, renderGallery } from "../../../../page";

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

async function seedCity(slug: string, uk: string) {
  const city = makeCity({
    slug: slug as never,
    name: { uk, en: { text: slug, provenance: "human" } },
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
      approximate: { center: { lat: 50.45, lng: 30.52 }, precisionMetres: 1000 } as never,
    },
    ...extra,
  });
  await shelterRepo(h.db).insert(shelter);
  return shelter.id;
}

async function seedAnimals(
  shelterId: ShelterId,
  cityId: CityId,
  species: AnimalSpecies,
  count: number,
  name = species === "cat" ? "Кицька" : "Пес",
) {
  await animalRepo(h.db).insertMany(
    Array.from({ length: count }, (_, i) => ({
      animal: makeAnimal({ shelterId, species, name: `${name} ${i + 1}` }),
      cityId,
    })),
  );
}

/** Kyiv: a verified shelter's 5 cats and 4 dogs, plus an early-listed shelter's dog (not indexable). */
async function kyivFiveCatsFourDogs() {
  const kyiv = await seedCity("kyiv", "Київ");
  const shelter = await seedShelter(kyiv, { displayName: "Притулок Київ" });
  await seedAnimals(shelter, kyiv, "cat", 5);
  await seedAnimals(shelter, kyiv, "dog", 4);
  const early = await seedShelter(kyiv, {
    displayName: "Ініціатива Рання",
    verification: {
      status: "pending",
      submittedAt: daysAgo(3),
      evidence: { items: [], submittedAt: daysAgo(30) },
    },
    earlyListingSince: daysAgo(2),
  });
  await seedAnimals(early, kyiv, "dog", 1, "Ранній");
  return { kyiv, shelter };
}

const load = (slug: string, species: string) =>
  loadCitySpeciesPage(slug, species, anonymousRouterClient(h.db));

describe("/tvaryny/misto/{city}/vyd/{species}: exists from 5 indexable animals of the species", () => {
  it("cats at 5 answer; dogs at 4 indexable (an early-listed fifth not counted) are not found", async () => {
    await kyivFiveCatsFourDogs();
    expect(await load("kyiv", "koty")).toMatchObject({
      kind: "page",
      city: { slug: "kyiv" },
      species: "cat",
    });
    expect(await load("kyiv", "sobaky")).toEqual({ kind: "not_found" });
  });

  it("the fifth verified dog puts up the dogs' page", async () => {
    const { kyiv, shelter } = await kyivFiveCatsFourDogs();
    await seedAnimals(shelter, kyiv, "dog", 1, "Сірко");
    expect(await load("kyiv", "sobaky")).toMatchObject({ kind: "page", species: "dog" });
  });

  it("an unknown species slug or an unknown city is not found", async () => {
    await kyivFiveCatsFourDogs();
    expect(await load("kyiv", "ptakhy")).toEqual({ kind: "not_found" });
    expect(await load("atlantis", "koty")).toEqual({ kind: "not_found" });
  });

  it("a known city with no animal is not found, though its city page answers empty", async () => {
    await kyivFiveCatsFourDogs();
    await seedCity("irpin", "Ірпінь");
    expect(await loadCityPage("irpin", anonymousRouterClient(h.db))).toMatchObject({
      kind: "empty",
    });
    expect(await load("irpin", "koty")).toEqual({ kind: "not_found" });
    expect(await load("irpin", "sobaky")).toEqual({ kind: "not_found" });
  });

  it("a former city slug moves to the current one", async () => {
    const { kyiv } = await kyivFiveCatsFourDogs();
    await h.db.insert(citySlugAliases).values({ slug: "kyiv-old", cityId: kyiv, reason: "legacy" });
    expect(await load("kyiv-old", "koty")).toEqual({
      kind: "moved",
      path: "/tvaryny/misto/kyiv/vyd/koty",
    });
    expect(await load("kyiv-old", "sobaky")).toEqual({ kind: "not_found" });
  });
});

describe("the city × species page's body", () => {
  it("shows the approved heading and only that species, its switch leading back to the city", async () => {
    await kyivFiveCatsFourDogs();
    const result = await load("kyiv", "koty");
    if (result.kind !== "page") throw new Error(`expected the page, got ${result.kind}`);

    const element = await renderGallery(
      anonymousRouterClient(h.db),
      // The page ignores a place or species param in its own query: both come from the path.
      { misto: "lviv", vyd: "dog" },
      false,
      { city: result.city, species: result.species, speciesPages: result.speciesPages },
    );
    render(<WithMockRouter>{element}</WithMockRouter>);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Коти шукають дім: Київ");
    // The block under the grid counts the cats the grid lists, not the city's 10 animals from 2 organisations.
    const block = within(screen.getByRole("region", { name: "Організації в цьому місті" }));
    expect(block.getByRole("link", { name: "Притулок Київ" }).parentElement?.textContent).toBe(
      "Київ: на Opika 5 тварин від 1 організації – Притулок Київ.",
    );
    expect(screen.queryByRole("link", { name: "Ініціатива Рання" })).toBeNull();
    const cards = within(screen.getByTestId("gallery-grid")).getAllByRole("link");
    expect(cards).toHaveLength(5);
    expect(cards.every((card) => card.textContent?.includes("Кицька"))).toBe(true);
    // Cats again or «all species» is the city page; dogs have no page here, so «?vyd=dog».
    expect(screen.getAllByTestId("species-cat")[0]?.getAttribute("href")).toBe(
      "/tvaryny/misto/kyiv",
    );
    expect(screen.getAllByTestId("species-any")[0]?.getAttribute("href")).toBe(
      "/tvaryny/misto/kyiv",
    );
    expect(screen.getAllByTestId("species-dog")[0]?.getAttribute("href")).toBe(
      "/tvaryny/misto/kyiv?vyd=dog",
    );
  });

  it("hides the organisations block under a filter of the visitor's beyond the path's species", async () => {
    await kyivFiveCatsFourDogs();
    const result = await load("kyiv", "koty");
    if (result.kind !== "page") throw new Error(`expected the page, got ${result.kind}`);
    render(
      <WithMockRouter>
        {
          await renderGallery(anonymousRouterClient(h.db), { rozmir: "small" }, false, {
            city: result.city,
            species: result.species,
            speciesPages: result.speciesPages,
          })
        }
      </WithMockRouter>,
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Коти шукають дім: Київ");
    expect(screen.queryByRole("link", { name: "Притулок Київ" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Організації в цьому місті" })).toBeNull();
  });

  it("a page past the last one redirects on the combo page itself", async () => {
    await kyivFiveCatsFourDogs();
    const result = await load("kyiv", "koty");
    if (result.kind !== "page") throw new Error(`expected the page, got ${result.kind}`);
    expect(
      await readGallery(
        anonymousRouterClient(h.db),
        { stor: "9" },
        {
          city: result.city,
          species: result.species,
          speciesPages: result.speciesPages,
        },
      ),
    ).toEqual({ kind: "redirect", href: "/tvaryny/misto/kyiv/vyd/koty" });
  });
});

describe("the city page and the gallery point at the combo when it exists", () => {
  it("the city page's species switch links to the cats' page, dogs keep «?vyd=»", async () => {
    await kyivFiveCatsFourDogs();
    const city = await loadCityPage("kyiv", anonymousRouterClient(h.db));
    if (city.kind !== "city") throw new Error(`expected the city, got ${city.kind}`);
    expect(city.speciesPages).toEqual(new Set(["cat"]));

    render(
      <WithMockRouter>
        {
          await renderGallery(anonymousRouterClient(h.db), {}, false, {
            city: city.city,
            speciesPages: city.speciesPages,
          })
        }
      </WithMockRouter>,
    );
    expect(screen.getAllByTestId("species-cat")[0]?.getAttribute("href")).toBe(
      "/tvaryny/misto/kyiv/vyd/koty",
    );
    expect(screen.getAllByTestId("species-dog")[0]?.getAttribute("href")).toBe(
      "/tvaryny/misto/kyiv?vyd=dog",
    );
  });

  it("«?misto=kyiv&vyd=cat» on the gallery and on the cats' page canonicalise to the combo", async () => {
    const { kyiv, shelter } = await kyivFiveCatsFourDogs();
    // Ten cats: the cats' own species page exists too, and the city × species rule wins over it.
    await seedAnimals(shelter, kyiv, "cat", 5, "Мурка");
    const client = anonymousRouterClient(h.db);
    const canonicalOf = async (query: Record<string, string>, species?: AnimalSpecies) =>
      galleryCanonicalOf(await readGallery(client, query, species ? { species } : undefined));

    expect(await canonicalOf({ misto: "kyiv", vyd: "cat" })).toBe("/tvaryny/misto/kyiv/vyd/koty");
    expect(await canonicalOf({ misto: "kyiv", vyd: "cat", sort: "longest_waiting" })).toBe(
      "/tvaryny/misto/kyiv/vyd/koty",
    );
    expect(await canonicalOf({ misto: "kyiv" }, "cat")).toBe("/tvaryny/misto/kyiv/vyd/koty");
    // Dogs below the threshold: the city page, as before.
    expect(await canonicalOf({ misto: "kyiv", vyd: "dog" })).toBe("/tvaryny/misto/kyiv");
  });
});
