import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ShelterVerification, VerificationStatus } from "@opika/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { cityRepo } from "../src/repos/city-repo";
import { shelterRepo } from "../src/repos/shelter-repo";
import * as schema from "../src/schema/index";
import { makeCity, makeShelter, setupTestDatabase } from "../src/test-utils/index";
import { TEST_DATABASE_URL } from "../src/test-utils/setup";

/**
 * Migration 0036 (owner, 2026-12-23, the one-click verify): a verified shelter of any form may have
 * no premises on file; it still needs its legal entity. Foster homes stay an initiative's only.
 * Rows are written with raw SQL where the CHECK is the subject.
 */

const MIGRATIONS_DIR = resolve(fileURLToPath(import.meta.url), "../../drizzle");
const TAG = "0036_verified_without_premises";

const PENDING: ShelterVerification = {
  status: "pending",
  submittedAt: new Date("2026-11-01T00:00:00.000Z"),
  evidence: { items: [], submittedAt: new Date("2026-11-01T00:00:00.000Z") },
};
const INITIATIVE = JSON.stringify({
  kind: "unregistered_initiative",
  contactPersonName: "Олена",
});
/** What the one-click verify records: the form alone. */
const FORMS_ONLY = [
  JSON.stringify({ kind: "registered_ngo", legalName: null, edrpou: null, registeredAt: null }),
  JSON.stringify({ kind: "sole_proprietor", legalName: null, edrpou: null }),
  JSON.stringify({ kind: "unregistered_initiative", contactPersonName: null }),
] as const;

const client = postgres(TEST_DATABASE_URL, { max: 1, onnotice: () => {} });
const db = drizzle(client, { schema });

beforeAll(async () => {
  await (await setupTestDatabase()).cleanup();
});

afterAll(async () => {
  await (await setupTestDatabase()).cleanup();
  await client.end();
});

async function applyMigration(tag: string): Promise<void> {
  const sqlText = await readFile(resolve(MIGRATIONS_DIR, `${tag}.sql`), "utf8");
  for (const statement of sqlText.split("--> statement-breakpoint")) {
    if (statement.trim().length > 0) await client.unsafe(statement);
  }
}

async function resetTo(stopBefore: string | null): Promise<void> {
  await client.unsafe(
    "DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;",
  );
  const journal = JSON.parse(
    await readFile(resolve(MIGRATIONS_DIR, "meta/_journal.json"), "utf8"),
  ) as { readonly entries: readonly { readonly tag: string }[] };
  const tags = journal.entries.map((entry) => entry.tag);
  const end = stopBefore === null ? tags.length : tags.indexOf(stopBefore);
  expect(end, `${stopBefore} is not in the migration journal`).toBeGreaterThan(-1);
  for (const tag of tags.slice(0, end)) await applyMigration(tag);
}

/** A registered NGO at an address (the fixture), with its status set in place. */
async function seedShelter(status: VerificationStatus = "pending") {
  const city = makeCity();
  await cityRepo(db).insertMissing([city]);
  const shelter = makeShelter({
    publicLocation: { ...makeShelter().publicLocation, cityId: city.id },
    verification: PENDING,
  });
  await shelterRepo(db).insert(shelter);
  await client`UPDATE shelters SET verification_status = ${status} WHERE id = ${shelter.id}`;
  return shelter;
}

/** The constraint that refused `statement`, or "accepted". */
async function outcomeOf(statement: Promise<unknown>): Promise<string> {
  try {
    await statement;
    return "accepted";
  } catch (error) {
    const pg = error as { code?: string; constraint_name?: string };
    return pg.code === "23514" ? (pg.constraint_name ?? "23514") : `error ${pg.code}`;
  }
}

const withoutPremises = (id: string, legalEntity: string) =>
  client`UPDATE shelters SET legal_entity = ${legalEntity}::jsonb, premises = NULL, exact_address = NULL, exact_lat = NULL, exact_lng = NULL WHERE id = ${id}`;

const withNothing = (id: string) =>
  client`UPDATE shelters SET legal_entity = NULL, premises = NULL, exact_address = NULL, exact_lat = NULL, exact_lng = NULL WHERE id = ${id}`;

describe("0036: the migration", () => {
  it("keeps every row 0035 allowed and replaces the CHECK in place", async () => {
    await resetTo(TAG);
    // Rows as 0035 allows them: verified at an address, a verified initiative in foster homes,
    // a pending one with nothing recorded.
    const verified = await seedShelter("verified");
    const fostered = await seedShelter("verified");
    await client`UPDATE shelters SET legal_entity = ${INITIATIVE}::jsonb, premises = 'foster_homes', exact_address = NULL, exact_lat = NULL, exact_lng = NULL WHERE id = ${fostered.id}`;
    const bare = await seedShelter("pending");
    await withNothing(bare.id);

    await applyMigration(TAG);

    const rows = await client`SELECT id FROM shelters`;
    expect(rows.map((row) => String(row.id)).sort()).toEqual(
      [verified.id, fostered.id, bare.id].sort(),
    );
    const checks = await client`
      SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint
      WHERE conrelid = 'shelters'::regclass AND conname = 'shelters_verified_has_verified_data'`;
    expect(checks).toHaveLength(1);
    expect(String(checks[0]?.definition)).not.toContain("premises");
    // The relaxed rule is live: the verified row may now lose its address.
    expect(await outcomeOf(withoutPremises(verified.id, INITIATIVE))).toBe("accepted");
  });
});

describe("0036: what the database accepts", () => {
  beforeEach(async () => {
    await resetTo(null);
  });

  it.each(["verified", "paused", "suspended"] as const)(
    "%s: accepts every form with no premises, even with the form alone",
    async (status) => {
      for (const legalEntity of [INITIATIVE, ...FORMS_ONLY]) {
        const shelter = await seedShelter(status);
        expect(await outcomeOf(withoutPremises(shelter.id, legalEntity)), legalEntity).toBe(
          "accepted",
        );
      }
    },
  );

  it.each(["verified", "paused", "suspended"] as const)(
    "%s: refuses a shelter with no legal entity",
    async (status) => {
      const shelter = await seedShelter(status);
      expect(
        await outcomeOf(client`UPDATE shelters SET legal_entity = NULL WHERE id = ${shelter.id}`),
      ).toBe("shelters_verified_has_verified_data");
    },
  );

  it("approving in place: a form with no premises is accepted, no form is refused", async () => {
    const initiative = await seedShelter("under_review");
    await withoutPremises(initiative.id, INITIATIVE);
    expect(
      await outcomeOf(
        client`UPDATE shelters SET verification_status = 'verified' WHERE id = ${initiative.id}`,
      ),
    ).toBe("accepted");
    const noForm = await seedShelter("under_review");
    await withNothing(noForm.id);
    expect(
      await outcomeOf(
        client`UPDATE shelters SET verification_status = 'verified' WHERE id = ${noForm.id}`,
      ),
    ).toBe("shelters_verified_has_verified_data");
  });

  it("keeps foster homes an initiative's only", async () => {
    const shelter = await seedShelter("verified");
    expect(
      await outcomeOf(
        client`UPDATE shelters SET premises = 'foster_homes', exact_address = NULL, exact_lat = NULL, exact_lng = NULL WHERE id = ${shelter.id}`,
      ),
    ).toBe("shelters_foster_homes_initiative_only");
  });

  it("reads the form-only legal entities back with their nulls", async () => {
    for (const legalEntity of FORMS_ONLY) {
      const shelter = await seedShelter("verified");
      await withoutPremises(shelter.id, legalEntity);
      const read = await shelterRepo(db).findById(shelter.id);
      expect([read?.legalEntity, read?.premises]).toEqual([
        JSON.parse(legalEntity),
        { kind: "not_recorded" },
      ]);
    }
  });
});
