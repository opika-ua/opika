import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { AnimalId } from "@opika/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { animalRepo } from "../src/repos/animal-repo";
import { cityRepo } from "../src/repos/city-repo";
import { shelterRepo } from "../src/repos/shelter-repo";
import * as schema from "../src/schema/index";
import { makeCity, makeShelter, setupTestDatabase } from "../src/test-utils/index";
import { TEST_DATABASE_URL } from "../src/test-utils/setup";
import { insertLegacyAnimal } from "./legacy-rows";

/**
 * Migration 0034 (owner, 2026-11-30): `animals.showcase_since`, backfilled from the adoption
 * instant into the column and the listing JSONB (decision 3: earlier adoptions are shown), and
 * the runbook's re-run of the same UPDATE after the deploy.
 */

const MIGRATIONS_DIR = resolve(fileURLToPath(import.meta.url), "../../drizzle");
const TAG = "0034_adopted_showcase";

const client = postgres(TEST_DATABASE_URL, { max: 1, onnotice: () => {} });
const db = drizzle(client, { schema });

beforeAll(async () => {
  await (await setupTestDatabase()).cleanup();
});

afterAll(async () => {
  await (await setupTestDatabase()).cleanup();
  await client.end();
});

const statementsOf = async (tag: string): Promise<string[]> =>
  (await readFile(resolve(MIGRATIONS_DIR, `${tag}.sql`), "utf8"))
    .split("--> statement-breakpoint")
    .filter((statement) => statement.trim().length > 0);

async function applyMigration(tag: string): Promise<void> {
  for (const statement of await statementsOf(tag)) await client.unsafe(statement);
}

async function resetTo(stopBefore: string): Promise<void> {
  await client.unsafe(
    "DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;",
  );
  const journal = JSON.parse(
    await readFile(resolve(MIGRATIONS_DIR, "meta/_journal.json"), "utf8"),
  ) as { readonly entries: readonly { readonly tag: string }[] };
  const tags = journal.entries.map((entry) => entry.tag);
  const end = tags.indexOf(stopBefore);
  expect(end, `${stopBefore} is not in the migration journal`).toBeGreaterThan(-1);
  for (const tag of tags.slice(0, end)) await applyMigration(tag);
}

const ADOPTED_AT = "2026-09-12T10:00:00.000Z";
const LATER = "2026-11-30T09:00:00.000Z";
const aid = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}` as AnimalId;

let place: { shelterId: string; cityId: string };

async function legacy(id: AnimalId, listing: Record<string, unknown>): Promise<void> {
  await insertLegacyAnimal(client, {
    id,
    ...place,
    listing,
    listingKind: listing.kind as string,
  });
}

/** The column as an instant (this raw client hands timestamptz back as text) and the JSONB as stored. */
const rowOf = async (id: AnimalId) => {
  const [row] = await client<{ since: string | null; showcase: unknown }[]>`
    SELECT showcase_since::text AS since, listing->'showcase' AS showcase FROM animals WHERE id = ${id}`;
  return row && { since: row.since === null ? null : new Date(row.since), showcase: row.showcase };
};

describe("0034 showcase_since", () => {
  beforeEach(async () => {
    await resetTo(TAG);
    const city = makeCity();
    await cityRepo(db).insertMissing([city]);
    const shelter = makeShelter({
      publicLocation: { ...makeShelter().publicLocation, cityId: city.id },
    });
    // 0035's organisation_kind, which the current fixture writes too.
    await client.unsafe("ALTER TABLE shelters ADD COLUMN IF NOT EXISTS organisation_kind text");
    await shelterRepo(db).insert(shelter);
    place = { shelterId: shelter.id, cityId: city.id };
  });

  it("shows every earlier adoption since its own instant, in the JSONB and the column, and nothing else", async () => {
    await legacy(aid(1), { kind: "adopted", adoptedAt: ADOPTED_AT });
    await legacy(aid(2), {
      kind: "published",
      publishedAt: ADOPTED_AT,
      confirmedAt: ADOPTED_AT,
      undoable: null,
    });
    await legacy(aid(3), {
      kind: "withdrawn",
      withdrawnAt: ADOPTED_AT,
      reason: { code: "transferred", note: null },
    });

    await applyMigration(TAG);

    expect(await rowOf(aid(1))).toEqual({
      since: new Date(ADOPTED_AT),
      showcase: { kind: "shown", since: ADOPTED_AT },
    });
    expect(await rowOf(aid(2))).toEqual({ since: null, showcase: null });
    expect(await rowOf(aid(3))).toEqual({ since: null, showcase: null });
    // The repository reads the backfilled JSONB as the domain union, dates revived.
    expect((await animalRepo(db).findById(aid(1)))?.listing).toEqual({
      kind: "adopted",
      adoptedAt: new Date(ADOPTED_AT),
      showcase: { kind: "shown", since: new Date(ADOPTED_AT) },
    });
  });

  it("reads an adoption old code wrote after the migration as hidden, and the re-run UPDATE shows it", async () => {
    await applyMigration(TAG);
    await legacy(aid(4), { kind: "adopted", adoptedAt: LATER });
    const hiddenAlready = { kind: "adopted", adoptedAt: LATER, showcase: { kind: "hidden" } };
    await legacy(aid(5), hiddenAlready);

    expect((await animalRepo(db).findById(aid(4)))?.listing).toEqual({
      kind: "adopted",
      adoptedAt: new Date(LATER),
      showcase: { kind: "hidden" },
    });

    // The runbook's step: the migration's own UPDATE, run again.
    const update = (await statementsOf(TAG)).find((statement) => statement.includes("UPDATE"));
    if (update === undefined) throw new Error("0034 has no UPDATE");
    await client.unsafe(update);
    await client.unsafe(update);

    expect(await rowOf(aid(4))).toEqual({
      since: new Date(LATER),
      showcase: { kind: "shown", since: LATER },
    });
    // A shelter's own choice is never overwritten.
    expect(await rowOf(aid(5))).toEqual({ since: null, showcase: { kind: "hidden" } });
  });
});
