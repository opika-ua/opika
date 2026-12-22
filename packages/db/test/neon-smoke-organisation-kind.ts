import { randomUUID } from "node:crypto";
import {
  type CityId,
  ORGANISATION_KINDS,
  type OrganisationKind,
  type ShelterActor,
  type ShelterAdminId,
} from "@opika/domain";
import { eq, sql } from "drizzle-orm";
import type { Database } from "../src/client";
import { executeRows } from "../src/raw-rows";
import { applicationsRepo } from "../src/repos/applications-repo";
import { cityRepo } from "../src/repos/city-repo";
import { kabinetShelterRepo } from "../src/repos/kabinet-shelter-repo";
import { selfRegistrationRepo } from "../src/repos/self-registration-repo";
import { shelterRepo } from "../src/repos/shelter-repo";
import { shelters } from "../src/schema/shelters";
import { makeCity, makeShelter } from "../src/test-utils/index";
import { outcomeOf } from "./neon-smoke-verified-data";

type Outcome = { name: string; ok: boolean; detail: string };

const NOW = new Date();
const DAY_MS = 24 * 60 * 60 * 1000;
const CHECK = "shelters_organisation_kind_check";

/**
 * Migration 0035 and the organisation kind on Neon's driver: the nullable column and its CHECK, the
 * kabinet's compare-and-set write with its one history line, a stale save that writes nothing, and
 * the registration insert the operator's queue reads back. Rows stay on the child branch.
 */
export async function runOrganisationKindSmoke(db: Database): Promise<Outcome[]> {
  const out: Outcome[] = [];
  const check = (name: string, ok: boolean, detail: string) => out.push({ name, ok, detail });

  const city = makeCity({ id: randomUUID() as CityId, slug: `smoke-${randomUUID()}` as never });
  await cityRepo(db).insertMissing([city]);
  const tag = randomUUID().slice(0, 6);
  const at = { precision: "city", cityId: city.id, district: null } as const;
  const seed = async (label: string, organisationKind: OrganisationKind | null) => {
    const shelter = makeShelter({
      displayName: `Смоук хто ви ${label} ${tag}`,
      organisationKind,
      publicLocation: at,
    });
    await shelterRepo(db).insert(shelter);
    return shelter;
  };
  const admin: ShelterActor = {
    kind: "shelter_admin",
    shelterAdminId: randomUUID() as ShelterAdminId,
  };
  const write = (
    shelterId: string,
    expectedVersion: number,
    previous: OrganisationKind | null,
    next: OrganisationKind,
  ) =>
    kabinetShelterRepo(db).applyAudited({
      shelterId: shelterId as never,
      expectedVersion,
      change: { kind: "organisation_kind", organisationKind: next },
      entry: { kind: "organisation_kind_changed", at: NOW, actor: admin, previous, next },
      historyId: randomUUID(),
      now: NOW,
    });

  // 0035 shape: a nullable text column, the CHECK present, no row outside the five.
  const column = await executeRows<{ is_nullable: string; data_type: string }>(
    db,
    sql`SELECT is_nullable, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'shelters' AND column_name = 'organisation_kind'`,
  );
  const constraint = await executeRows<{ conname: string }>(
    db,
    sql`SELECT conname FROM pg_constraint WHERE conrelid = 'public.shelters'::regclass AND conname = ${CHECK}`,
  );
  const outside = await executeRows<{ n: string }>(
    db,
    sql`SELECT count(*)::text AS n FROM shelters WHERE organisation_kind IS NOT NULL AND organisation_kind NOT IN ('shelter', 'charity_fund', 'public_organisation', 'volunteer_initiative', 'individual_volunteer')`,
  );
  check(
    "0035: shelters.organisation_kind is a nullable text, its CHECK exists and no row is outside the five",
    column[0]?.is_nullable === "YES" &&
      column[0].data_type === "text" &&
      constraint.length === 1 &&
      outside[0]?.n === "0",
    `${JSON.stringify(column[0])}, ${constraint.length} constraint(s), ${outside[0]?.n} outside`,
  );

  // The CHECK refuses an unknown value; NULL and each of the five are stored and read back.
  const plain = await seed("check", null);
  const refused = await outcomeOf(async () => {
    await db.execute(sql`UPDATE shelters SET organisation_kind = 'kennel' WHERE id = ${plain.id}`);
  });
  const readNull = (await shelterRepo(db).findById(plain.id))?.organisationKind;
  const readBack: (OrganisationKind | null | undefined)[] = [];
  for (const kind of ORGANISATION_KINDS) {
    const stored = await seed(kind, kind);
    readBack.push((await shelterRepo(db).findById(stored.id))?.organisationKind);
  }
  check(
    "0035: an unknown kind is refused by shelters_organisation_kind_check; NULL and each of the five read back",
    refused === CHECK &&
      readNull === null &&
      JSON.stringify(readBack) === JSON.stringify(ORGANISATION_KINDS),
    `${refused}, null read ${readNull}, read ${JSON.stringify(readBack)}`,
  );

  // The first choice: one statement sets the column, bumps the version and writes one line.
  const chosen = await seed("first", null);
  const firstResult = await write(chosen.id, 0, null, "volunteer_initiative");
  const [firstRow] = await db
    .select({ kind: shelters.organisationKind, version: shelters.version })
    .from(shelters)
    .where(eq(shelters.id, chosen.id));
  const firstHistory = await kabinetShelterRepo(db).historyOf(chosen.id);
  const firstLine = firstHistory[0];
  check(
    "write: the first choice sets the kind, bumps the version and records exactly one line (previous null)",
    firstResult.kind === "ok" &&
      firstRow?.kind === "volunteer_initiative" &&
      firstRow.version === 1 &&
      firstHistory.length === 1 &&
      firstLine?.kind === "organisation_kind_changed" &&
      firstLine.previous === null &&
      firstLine.next === "volunteer_initiative" &&
      firstLine.actor.kind === "shelter_admin",
    `${firstResult.kind}, ${JSON.stringify(firstRow)}, ${firstHistory.length} line(s)`,
  );

  // A change at the current version, then a stale save from the first read: refused, nothing written.
  const changed = await write(chosen.id, 1, "volunteer_initiative", "charity_fund");
  const stale = await write(chosen.id, 1, "volunteer_initiative", "shelter");
  const [afterRow] = await db
    .select({ kind: shelters.organisationKind, version: shelters.version })
    .from(shelters)
    .where(eq(shelters.id, chosen.id));
  const afterHistory = await kabinetShelterRepo(db).historyOf(chosen.id);
  check(
    "CONFLICT: a change lands with its line; a stale save at the old version is refused and writes nothing",
    changed.kind === "ok" &&
      stale.kind === "conflict" &&
      afterRow?.kind === "charity_fund" &&
      afterRow.version === 2 &&
      afterHistory.length === 2 &&
      afterHistory.some(
        (entry) =>
          entry.kind === "organisation_kind_changed" &&
          entry.previous === "volunteer_initiative" &&
          entry.next === "charity_fund",
      ),
    `${changed.kind} then ${stale.kind}, ${JSON.stringify(afterRow)}, ${afterHistory.length} line(s)`,
  );

  // Registration stores the kind with the application, and the operator's queue reads it.
  const userId = randomUUID();
  const registrant = makeShelter({
    displayName: `Смоук хто ви заявка ${tag}`,
    organisationKind: "individual_volunteer",
    publicLocation: at,
    verification: {
      status: "application",
      appliedAt: NOW,
      evidence: {
        items: [{ kind: "public_link", url: "https://www.instagram.com/smoke_organisation_kind/" }],
        submittedAt: NOW,
      },
    },
  });
  const registered = await selfRegistrationRepo(db).register({
    userId,
    email: `smoke-${randomUUID()}@example.org`,
    accountId: randomUUID(),
    passwordHash: "smoke-hash",
    organizationId: randomUUID(),
    memberId: randomUUID(),
    shelter: { ...registrant, legalEntity: null, premises: { kind: "not_recorded" } },
    history: {
      id: randomUUID(),
      entry: { kind: "shelter_registered", at: NOW, shelterAdminId: userId as ShelterAdminId },
    },
    tokens: [
      {
        tokenHash: `smoke-confirm-${randomUUID()}`,
        purpose: "confirm_email",
        expiresAt: new Date(NOW.getTime() + 14 * DAY_MS),
      },
      {
        tokenHash: `smoke-notme-${randomUUID()}`,
        purpose: "not_me",
        expiresAt: new Date(NOW.getTime() + 14 * DAY_MS),
      },
    ],
    now: NOW,
  });
  const queued = (await applicationsRepo(db).pending()).find(
    (row) => row.shelterId === registrant.id,
  );
  check(
    "registration: the application stores the kind, and the operator's queue reads it back",
    registered.kind === "registered" && queued?.organisationKind === "individual_volunteer",
    `${registered.kind}, queue ${queued?.organisationKind}`,
  );

  return out;
}
