import { randomUUID } from "node:crypto";
import {
  type AnimalSpecies,
  type CityId,
  EARLY_LISTING_DAYS,
  EVERYONE_SCOPE,
  type FeedFilters,
  type GallerySort,
  type ModeratorId,
  NO_FILTERS,
  type ShelterId,
  type ShelterVerification,
} from "@opika/domain";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { animalRepo } from "../src/repos/animal-repo";
import { cityRepo } from "../src/repos/city-repo";
import { galleryRepo } from "../src/repos/gallery-repo";
import { shelterRepo } from "../src/repos/shelter-repo";
import {
  makeAnimal,
  makeCity,
  makeShelter,
  setupTestDatabase,
  truncateAll,
} from "../src/test-utils/index";

let db: Awaited<ReturnType<typeof setupTestDatabase>>["db"];
let cleanup: () => Promise<void>;

beforeAll(async () => {
  ({ db, cleanup } = await setupTestDatabase());
});
afterAll(async () => cleanup?.());
beforeEach(async () => truncateAll(db));

const NOW = new Date();
const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);
const MOD = randomUUID() as ModeratorId;
const EVIDENCE = { items: [], submittedAt: daysAgo(60) };
const PENDING: ShelterVerification = {
  status: "pending",
  submittedAt: daysAgo(5),
  evidence: EVIDENCE,
};
const PAUSED: ShelterVerification = {
  status: "paused",
  verifiedAt: daysAgo(40),
  verifiedBy: MOD,
  pausedAt: daysAgo(2),
  pausedBy: { kind: "moderator", moderatorId: MOD },
  reason: { code: "relocation", note: null },
  evidence: EVIDENCE,
};

async function seedCity(): Promise<CityId> {
  const city = makeCity();
  await cityRepo(db).insert(city);
  return city.id;
}

async function seedShelter(
  cityId: CityId,
  displayName: string,
  extra: Parameters<typeof makeShelter>[0] = {},
): Promise<ShelterId> {
  const base = makeShelter();
  const shelter = makeShelter({
    displayName,
    publicLocation: { ...base.publicLocation, cityId },
    ...extra,
  });
  await shelterRepo(db).insert(shelter);
  return shelter.id;
}

async function seedAnimals(
  shelterId: ShelterId,
  cityId: CityId,
  count: number,
  species: AnimalSpecies = "dog",
  confirmedAt: Date = NOW,
) {
  await animalRepo(db).insertMany(
    Array.from({ length: count }, (_, i) => ({
      animal: makeAnimal({
        shelterId,
        species,
        name: `Тварина ${i + 1}`,
        listing: { kind: "published", publishedAt: confirmedAt, confirmedAt, undoable: null },
      }),
      cityId,
    })),
  );
}

const inCity = (cityId: CityId, species?: AnimalSpecies): FeedFilters => ({
  ...NO_FILTERS,
  cities: { kind: "oneOf", values: [cityId] },
  ...(species ? { species: { kind: "oneOf", values: [species] } } : {}),
});

/** `list`'s own answer, grouped by shelter: what `organisationCounts` must say. */
async function listedPerShelter(filters: FeedFilters, sort: GallerySort) {
  const page = await galleryRepo(db).list({
    filters,
    sort,
    scope: EVERYONE_SCOPE,
    page: 1,
    pageSize: 50,
    now: NOW,
  });
  const counts = new Map<ShelterId, number>();
  for (const item of page.items) counts.set(item.shelterId, (counts.get(item.shelterId) ?? 0) + 1);
  return { counts, totalMatching: page.totalMatching, totalShelters: page.totalShelters };
}

describe("galleryRepo.organisationCounts", () => {
  it("counts per shelter exactly what list returns, early-listed and paused shelters as list treats them", async () => {
    const city = await seedCity();
    const elsewhere = await seedCity();
    const verified = await seedShelter(city, "Притулок Перевірений");
    const early = await seedShelter(city, "Ініціатива Рання", {
      verification: PENDING,
      earlyListingSince: daysAgo(3),
    });
    const lapsed = await seedShelter(city, "Ініціатива Прострочена", {
      verification: PENDING,
      earlyListingSince: daysAgo(EARLY_LISTING_DAYS + 1),
    });
    const paused = await seedShelter(city, "Притулок На паузі", { verification: PAUSED });
    await seedAnimals(verified, city, 3, "dog");
    await seedAnimals(verified, city, 2, "cat");
    // Stale: listed under «Найсвіжіші», left out of «Зачекались».
    await seedAnimals(verified, city, 1, "dog", daysAgo(200));
    await seedAnimals(early, city, 2, "dog");
    await seedAnimals(lapsed, city, 4, "dog");
    await seedAnimals(paused, city, 4, "cat");
    // The verified shelter's animals in another city stay out of this city's counts.
    await seedAnimals(verified, elsewhere, 5, "dog");

    for (const sort of ["freshest", "longest_waiting"] as const) {
      for (const filters of [inCity(city), inCity(city, "dog"), inCity(city, "cat")]) {
        const label = `${sort} ${JSON.stringify(filters.species)}`;
        const expected = await listedPerShelter(filters, sort);
        const rows = await galleryRepo(db).organisationCounts({
          filters,
          sort,
          scope: EVERYONE_SCOPE,
          now: NOW,
        });
        expect(new Map(rows.map((row) => [row.shelterId, row.count])), label).toEqual(
          expected.counts,
        );
        expect(
          rows.reduce((sum, row) => sum + row.count, 0),
          label,
        ).toBe(expected.totalMatching);
        expect(rows.length, label).toBe(expected.totalShelters);
      }
    }

    // Spelled out once, so the comparison above is not passing on two empty answers.
    const all = await galleryRepo(db).organisationCounts({
      filters: inCity(city),
      sort: "freshest",
      scope: EVERYONE_SCOPE,
      now: NOW,
    });
    expect(all).toEqual([
      { shelterId: verified, displayName: "Притулок Перевірений", count: 6 },
      { shelterId: early, displayName: "Ініціатива Рання", count: 2 },
    ]);
  });

  it("orders by count, most first, then by name in Ukrainian order", async () => {
    const city = await seedCity();
    // «Є» sorts before «Б» by code point, after it in Ukrainian.
    const yenot = await seedShelter(city, "Єнот");
    const borsuk = await seedShelter(city, "Борсук");
    const lys = await seedShelter(city, "Лис");
    const ziabka = await seedShelter(city, "Зябка");
    await seedAnimals(yenot, city, 2);
    await seedAnimals(borsuk, city, 2);
    await seedAnimals(lys, city, 1);
    await seedAnimals(ziabka, city, 3);

    const rows = await galleryRepo(db).organisationCounts({
      filters: inCity(city),
      sort: "freshest",
      scope: EVERYONE_SCOPE,
      now: NOW,
    });
    expect(rows.map((row) => [row.displayName, row.count])).toEqual([
      ["Зябка", 3],
      ["Борсук", 2],
      ["Єнот", 2],
      ["Лис", 1],
    ]);
  });

  it("orders two shelters with the same count and the same name by id", async () => {
    const city = await seedCity();
    const first = await seedShelter(city, "Лапи");
    const second = await seedShelter(city, "Лапи");
    await seedAnimals(first, city, 2);
    await seedAnimals(second, city, 2);

    const rows = await galleryRepo(db).organisationCounts({
      filters: inCity(city),
      sort: "freshest",
      scope: EVERYONE_SCOPE,
      now: NOW,
    });
    expect(rows.map((row) => row.shelterId)).toEqual(
      [first, second].sort((a, b) => a.localeCompare(b)),
    );
  });

  it("answers [] for a city with nothing listed", async () => {
    const city = await seedCity();
    await seedShelter(city, "Порожній");
    const rows = await galleryRepo(db).organisationCounts({
      filters: inCity(city),
      sort: "freshest",
      scope: EVERYONE_SCOPE,
      now: NOW,
    });
    expect(rows).toEqual([]);
  });
});
