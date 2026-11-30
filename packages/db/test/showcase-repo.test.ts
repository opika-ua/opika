import { randomUUID } from "node:crypto";
import {
  type AnimalId,
  type AnimalListingState,
  type CityId,
  type ModeratorId,
  type ShelterVerification,
  transitionListing,
} from "@opika/domain";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { animalRepo } from "../src/repos/animal-repo";
import { cityRepo } from "../src/repos/city-repo";
import { kabinetAnimalRepo } from "../src/repos/kabinet-animal-repo";
import { shelterRepo } from "../src/repos/shelter-repo";
import { showcaseRepo } from "../src/repos/showcase-repo";
import { animals } from "../src/schema/animals";
import {
  makeAnimal,
  makeCity,
  makeShelter,
  setupTestDatabase,
  truncateAll,
} from "../src/test-utils/index";

/** The «Уже вдома» page's query (owner, 2026-11-30): who is on it, in what order, and the column. */

let db: Awaited<ReturnType<typeof setupTestDatabase>>["db"];
let cleanup: () => Promise<void>;

beforeAll(async () => {
  ({ db, cleanup } = await setupTestDatabase());
});
afterAll(async () => cleanup?.());
beforeEach(async () => truncateAll(db));

const NOW = new Date("2026-11-30T12:00:00.000Z");
const DAY = 86_400_000;
const daysBefore = (days: number) => new Date(NOW.getTime() - days * DAY);
const MOD = randomUUID() as ModeratorId;
const EVIDENCE = { items: [], submittedAt: daysBefore(90) };

const PENDING: ShelterVerification = {
  status: "pending",
  submittedAt: daysBefore(5),
  evidence: EVIDENCE,
};
const PAUSED: ShelterVerification = {
  status: "paused",
  verifiedAt: daysBefore(60),
  verifiedBy: MOD,
  pausedAt: daysBefore(2),
  pausedBy: { kind: "moderator", moderatorId: MOD },
  reason: { code: "relocation", note: null },
  evidence: EVIDENCE,
};

const photoOf = (id: string) => ({
  storageKey: `animals/${id}/${randomUUID()}`,
  width: 800,
  height: 1000,
  alt: null,
});

const shown = (since: Date): AnimalListingState => ({
  kind: "adopted",
  adoptedAt: since,
  showcase: { kind: "shown", since },
});

let cityId: CityId;

async function shelter(extra: Parameters<typeof makeShelter>[0] = {}) {
  const row = makeShelter({
    publicLocation: { ...makeShelter().publicLocation, cityId },
    ...extra,
  });
  await shelterRepo(db).insert(row);
  return row.id;
}

async function adopted(
  shelterId: Awaited<ReturnType<typeof shelter>>,
  listing: AnimalListingState,
  opts: { photo?: boolean; id?: AnimalId } = {},
) {
  const id = opts.id ?? (randomUUID() as AnimalId);
  await animalRepo(db).insert(
    makeAnimal({ id, shelterId, listing, photos: opts.photo === false ? [] : [photoOf(id)] }),
    cityId,
  );
  return id;
}

const list = (page = 1, pageSize = 24) => showcaseRepo(db).list({ page, pageSize, now: NOW });

beforeEach(async () => {
  const city = makeCity();
  await cityRepo(db).insert(city);
  cityId = city.id;
});

describe("showcaseRepo.list", () => {
  it("is empty with nothing shown", async () => {
    const verified = await shelter();
    await adopted(verified, {
      kind: "adopted",
      adoptedAt: daysBefore(1),
      showcase: { kind: "hidden" },
    });
    await animalRepo(db).insert(makeAnimal({ shelterId: verified }), cityId);
    expect(await list()).toEqual({ rows: [], totalShown: 0, totalPages: 0, page: 1 });
  });

  it("lists a shown animal with its photo, shelter, card city and adoption instant", async () => {
    const verified = await shelter({ displayName: "Притулок Тест" });
    const id = await adopted(verified, shown(daysBefore(3)));
    const page = await list();
    expect(page.totalShown).toBe(1);
    expect(page.rows).toEqual([
      expect.objectContaining({
        id,
        primaryPhoto: expect.objectContaining({ storageKey: expect.stringContaining(id) }),
        listing: shown(daysBefore(3)),
        shelter: { id: verified, displayName: "Притулок Тест", verification: "verified" },
        cityId,
        city: expect.objectContaining({ id: cityId }),
      }),
    ]);
  });

  it("leaves out hidden, photo-less and non-adopted animals", async () => {
    const verified = await shelter();
    const keep = await adopted(verified, shown(daysBefore(1)));
    await adopted(verified, {
      kind: "adopted",
      adoptedAt: daysBefore(1),
      showcase: { kind: "hidden" },
    });
    await adopted(verified, shown(daysBefore(1)), { photo: false });
    await animalRepo(db).insert(makeAnimal({ shelterId: verified }), cityId);
    const page = await list();
    expect(page.rows.map((row) => row.id)).toEqual([keep]);
    expect(page.totalShown).toBe(1);
  });

  it("uses the gallery's shelter gate: early-listed in its period in; paused, pending and lapsed out", async () => {
    const early = await shelter({ verification: PENDING, earlyListingSince: daysBefore(3) });
    const lapsed = await shelter({ verification: PENDING, earlyListingSince: daysBefore(400) });
    const paused = await shelter({ verification: PAUSED });
    const pending = await shelter({ verification: PENDING });
    const inEarly = await adopted(early, shown(daysBefore(1)));
    for (const out of [lapsed, paused, pending]) await adopted(out, shown(daysBefore(1)));
    const rows = (await list()).rows;
    expect(rows.map((row) => row.id)).toEqual([inEarly]);
    // The gallery's gate, so the gallery's label: «на перевірці» wherever it shows.
    expect(rows[0]?.shelter.verification).toBe("listed_before_verification");
  });

  it("orders newest shown first, then by id, on numbered pages clamped to the last one", async () => {
    const verified = await shelter();
    const older = await adopted(verified, shown(daysBefore(9)));
    const [a, b] = [randomUUID(), randomUUID()].sort() as [AnimalId, AnimalId];
    await adopted(verified, shown(daysBefore(2)), { id: b });
    await adopted(verified, shown(daysBefore(2)), { id: a });
    expect((await list()).rows.map((row) => row.id)).toEqual([a, b, older]);

    const second = await list(2, 2);
    expect(second).toMatchObject({ totalShown: 3, totalPages: 2, page: 2 });
    expect(second.rows.map((row) => row.id)).toEqual([older]);
    // A page past the end serves the last real one, as the gallery does.
    expect(await list(9, 2)).toMatchObject({ page: 2, totalPages: 2, totalShown: 3 });
  });
});

describe("showcase_since follows the listing", () => {
  const columnOf = async (id: AnimalId) =>
    (await db.select({ at: animals.showcaseSince }).from(animals).where(eq(animals.id, id)))[0]?.at;

  it("is set by an adoption shown, cleared by hiding, and set again by showing", async () => {
    const verified = await shelter();
    const animal = makeAnimal({ shelterId: verified });
    await animalRepo(db).insert(animal, cityId);
    expect(await columnOf(animal.id)).toBeNull();

    let current: AnimalListingState = animal.listing;
    const move = async (event: Parameters<typeof transitionListing>[1]) => {
      const result = transitionListing(current, event);
      if (result.kind !== "ok") throw new Error(result.kind);
      const write = await kabinetAnimalRepo(db).writeListingIf(
        animal.id,
        result.next,
        current,
        NOW,
        {
          kind: "not_recorded",
          because: "showcase",
        },
      );
      expect(write.kind).toBe("ok");
      current = result.next;
    };

    await move({ type: "adopt", at: daysBefore(3), showcase: "shown" });
    expect(await columnOf(animal.id)).toEqual(daysBefore(3));
    await move({ type: "set_showcase", at: daysBefore(2), showcase: "hidden" });
    expect(await columnOf(animal.id)).toBeNull();
    await move({ type: "set_showcase", at: daysBefore(1), showcase: "shown" });
    expect(await columnOf(animal.id)).toEqual(daysBefore(1));
    expect((await animalRepo(db).findById(animal.id))?.listing).toEqual(current);
  });

  it("is refused on a non-adopted row by animals_showcase_since_check", async () => {
    const verified = await shelter();
    const animal = makeAnimal({ shelterId: verified });
    await animalRepo(db).insert(animal, cityId);
    const refusal = await db
      .execute(sql`UPDATE animals SET showcase_since = now() WHERE id = ${animal.id}`)
      .then(
        () => "accepted",
        (error: { cause?: { constraint_name?: string } }) => error.cause?.constraint_name,
      );
    expect(refusal).toBe("animals_showcase_since_check");
  });
});
