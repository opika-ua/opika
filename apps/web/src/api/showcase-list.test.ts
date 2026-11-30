import { randomUUID } from "node:crypto";
import { MIN_INDEXED_SHOWCASE_ANIMALS } from "@opika/contracts";
import { animalRepo, cityRepo, shelterRepo } from "@opika/db/repos";
import { makeAnimal, makeCity, makeShelter } from "@opika/db/test";
import type { AnimalId, CityId, ShelterId } from "@opika/domain";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { anonymousRouterClient } from "./server-client";
import { createTestHarness, type TestHarness } from "./test-harness";

/** `showcase.list`, the «Уже вдома» page's one read (owner, 2026-11-30). */

let h: TestHarness;
let cityId: CityId;
let shelterId: ShelterId;

beforeAll(async () => {
  h = await createTestHarness();
});
afterAll(async () => {
  await h.cleanup();
});
beforeEach(async () => {
  await h.truncate();
  const city = makeCity();
  await cityRepo(h.db).insert(city);
  cityId = city.id;
  const shelter = makeShelter({
    displayName: "Притулок Тест",
    publicLocation: { ...makeShelter().publicLocation, cityId },
  });
  await shelterRepo(h.db).insert(shelter);
  shelterId = shelter.id;
});

// 22:30 UTC on 30 November is 1 December in Kyiv: the month is Kyiv's.
const ADOPTED_AT = new Date("2026-11-30T22:30:00.000Z");

async function adopt(count: number, showcase: "shown" | "hidden" = "shown") {
  for (let i = 0; i < count; i += 1) {
    const id = randomUUID() as AnimalId;
    await animalRepo(h.db).insert(
      makeAnimal({
        id,
        shelterId,
        photos: [{ storageKey: `animals/${id}/p`, width: 800, height: 1000, alt: null }],
        listing: {
          kind: "adopted",
          adoptedAt: ADOPTED_AT,
          showcase:
            showcase === "shown" ? { kind: "shown", since: ADOPTED_AT } : { kind: "hidden" },
        },
      }),
      cityId,
    );
  }
}

const list = () => anonymousRouterClient(h.db).showcase.list({});

describe("showcase.list", () => {
  it("is empty with no shown animal, hidden ones and the gallery's animals included", async () => {
    await adopt(2, "hidden");
    await animalRepo(h.db).insert(makeAnimal({ shelterId }), cityId);
    expect(await list()).toEqual({ kind: "empty" });
  });

  it("lists one shown animal, not indexable, with the Kyiv month and never a date", async () => {
    await adopt(1);
    const result = await list();
    if (result.kind !== "listed") throw new Error(result.kind);
    expect(result.indexable).toBe(false);
    expect(result.animals).toEqual([
      expect.objectContaining({
        shelter: { id: shelterId, displayName: "Притулок Тест", verification: "verified" },
        cityId,
        adoptedMonth: { year: 2026, month: 12 },
      }),
    ]);
    expect(result.cityLabels.map((label) => label.id)).toEqual([cityId]);
    expect(JSON.stringify(result)).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });

  it(`stays noindex below ${MIN_INDEXED_SHOWCASE_ANIMALS} shown and is indexable at it`, async () => {
    await adopt(MIN_INDEXED_SHOWCASE_ANIMALS - 1);
    expect(await list()).toMatchObject({ kind: "listed", indexable: false });
    await adopt(1);
    expect(await list()).toMatchObject({ kind: "listed", indexable: true });
  });

  it("measures indexable on every shown animal, not on the page", async () => {
    await adopt(MIN_INDEXED_SHOWCASE_ANIMALS);
    const page = await anonymousRouterClient(h.db).showcase.list({ page: 2, pageSize: 4 });
    expect(page).toMatchObject({ kind: "listed", indexable: true, page: 2, totalPages: 2 });
    expect(page.kind === "listed" && page.animals).toHaveLength(1);
  });
});
