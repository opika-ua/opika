import { randomUUID } from "node:crypto";
import type { AnimalId, CityId } from "@opika/domain";
import { and, count, eq, sql } from "drizzle-orm";
import type { Database } from "../src/client";
import { executeRows } from "../src/raw-rows";
import { animalRepo } from "../src/repos/animal-repo";
import { cityRepo } from "../src/repos/city-repo";
import { shelterRepo } from "../src/repos/shelter-repo";
import { showcaseRepo } from "../src/repos/showcase-repo";
import { animals } from "../src/schema/animals";
import { makeAnimal, makeCity, makeShelter } from "../src/test-utils/index";
import { outcomeOf } from "./neon-smoke-verified-data";

type Outcome = { name: string; ok: boolean; detail: string };

const photoOf = (animalId: string) => ({
  storageKey: `animals/${animalId}/${randomUUID()}`,
  width: 800,
  height: 1000,
  alt: null,
});

/**
 * Migration 0034 on Neon's driver: `showcase_since`, its CHECK and index, the backfill (the
 * JSONB and the column agree on every adopted row), and `showcase.list`'s one statement. Rows
 * stay on the child branch, which is thrown away.
 */
export async function runShowcaseSmoke(db: Database): Promise<Outcome[]> {
  const out: Outcome[] = [];
  const check = (name: string, ok: boolean, detail: string) => out.push({ name, ok, detail });

  const [column] = await executeRows<{ type: string; nullable: string }>(
    db,
    sql`SELECT data_type AS type, is_nullable AS nullable FROM information_schema.columns
        WHERE table_name = 'animals' AND column_name = 'showcase_since'`,
  );
  check(
    "0034: animals.showcase_since is a nullable timestamptz",
    column?.type === "timestamp with time zone" && column.nullable === "YES",
    column === undefined ? "missing" : `${column.type}, nullable ${column.nullable}`,
  );

  const [objects] = await executeRows<{ checks: number; indexes: number }>(
    db,
    sql`SELECT
          (SELECT count(*)::int FROM pg_constraint
            WHERE conrelid = 'animals'::regclass AND conname = 'animals_showcase_since_check') AS checks,
          (SELECT count(*)::int FROM pg_indexes
            WHERE tablename = 'animals' AND indexname = 'animals_showcase_idx') AS indexes`,
  );
  check(
    "0034: animals_showcase_since_check and animals_showcase_idx exist",
    objects?.checks === 1 && objects.indexes === 1,
    `${objects?.checks ?? "?"} check(s), ${objects?.indexes ?? "?"} index(es)`,
  );

  // Counted with the query builder, never a raw read: the same shape on both drivers.
  const [unbackfilled] = await db
    .select({ n: count() })
    .from(animals)
    .where(and(eq(animals.listingKind, "adopted"), sql`${animals.listing}->'showcase' IS NULL`));
  check(
    "0034: the backfill left no adopted listing without a showcase",
    unbackfilled?.n === 0,
    `${unbackfilled?.n ?? "?"} row(s)`,
  );
  const [disagreeing] = await db
    .select({ n: count() })
    .from(animals)
    .where(
      and(
        eq(animals.listingKind, "adopted"),
        sql`${animals.showcaseSince} IS DISTINCT FROM
              CASE WHEN ${animals.listing}->'showcase'->>'kind' = 'shown'
                THEN (${animals.listing}->'showcase'->>'since')::timestamptz END`,
      ),
    );
  check(
    "0034: showcase_since agrees with the listing's showcase on every adopted row",
    disagreeing?.n === 0,
    `${disagreeing?.n ?? "?"} row(s)`,
  );

  const city = makeCity({ id: randomUUID() as CityId, slug: `smoke-${randomUUID()}` as never });
  await cityRepo(db).insertMissing([city]);
  const shelter = makeShelter({
    displayName: `Смоук удома ${city.id.slice(0, 6)}`,
    publicLocation: { precision: "city", cityId: city.id, district: null },
  });
  await shelterRepo(db).insert(shelter);
  // Far in the future, so these two lead the page whatever the branch copied from production.
  const at = new Date("2099-01-01T00:00:00.000Z");
  const shown = randomUUID() as AnimalId;
  const hidden = randomUUID() as AnimalId;
  await animalRepo(db).insertMany([
    {
      animal: makeAnimal({
        id: shown,
        shelterId: shelter.id,
        photos: [photoOf(shown)],
        listing: { kind: "adopted", adoptedAt: at, showcase: { kind: "shown", since: at } },
      }),
      cityId: city.id,
    },
    {
      animal: makeAnimal({
        id: hidden,
        shelterId: shelter.id,
        photos: [photoOf(hidden)],
        listing: { kind: "adopted", adoptedAt: at, showcase: { kind: "hidden" } },
      }),
      cityId: city.id,
    },
  ]);
  const page = await showcaseRepo(db).list({ page: 1, pageSize: 24, now: at });
  const ids = page.rows.map((row) => row.id);
  const first = page.rows[0];
  check(
    "0034: showcase.list returns the shown animal first, never the hidden one, with its shelter's label",
    ids[0] === shown &&
      !ids.includes(hidden) &&
      page.totalShown >= 1 &&
      first?.shelter.verification === "verified" &&
      first.listing.kind === "adopted",
    `first ${ids[0] === shown ? "the shown one" : (ids[0] ?? "none")}, hidden ${ids.includes(hidden) ? "LISTED" : "absent"}, total ${page.totalShown}`,
  );

  const published = makeAnimal({ shelterId: shelter.id });
  await animalRepo(db).insert(published, city.id);
  const refused = await outcomeOf(async () => {
    await db.execute(sql`UPDATE animals SET showcase_since = now() WHERE id = ${published.id}`);
  });
  check(
    "0034: a non-adopted row with showcase_since is refused by animals_showcase_since_check",
    refused === "animals_showcase_since_check",
    refused,
  );

  return out;
}
