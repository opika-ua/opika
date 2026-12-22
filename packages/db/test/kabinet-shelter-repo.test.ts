import {
  ORGANISATION_KINDS,
  type OrganisationKind,
  type ShelterAdminId,
  type ShelterHistoryEntry,
} from "@opika/domain";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { cityRepo } from "../src/repos/city-repo";
import { kabinetShelterRepo } from "../src/repos/kabinet-shelter-repo";
import { shelterRepo } from "../src/repos/shelter-repo";
import { makeCity, makeShelter, setupTestDatabase, truncateAll } from "../src/test-utils/index";

let db: Awaited<ReturnType<typeof setupTestDatabase>>["db"];
let cleanup: () => Promise<void>;

beforeAll(async () => {
  ({ db, cleanup } = await setupTestDatabase());
});
afterAll(async () => cleanup?.());
beforeEach(async () => truncateAll(db));

const NOW = new Date("2026-10-13T10:00:00.000Z");
const ADMIN = {
  kind: "shelter_admin",
  shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
} as const;
const NEXT_CONTACT = {
  primary: { kind: "telegram", handle: "lapa_shelter" },
  additional: [],
} as const;

async function shelter() {
  const city = makeCity();
  await cityRepo(db).insert(city);
  const s = makeShelter({ publicLocation: { ...makeShelter().publicLocation, cityId: city.id } });
  await shelterRepo(db).insert(s);
  return s;
}

const contactEntry = (previous: unknown): ShelterHistoryEntry =>
  ({
    kind: "contact_changed",
    at: NOW,
    actor: ADMIN,
    previous,
    next: NEXT_CONTACT,
  }) as ShelterHistoryEntry;

/** The violated constraint's name, wherever the driver puts it (postgres-js nests it under `cause`). */
function constraintOf(error: unknown): string | null {
  let e: unknown = error;
  for (let depth = 0; depth < 5 && e !== null && typeof e === "object"; depth += 1) {
    const pg = e as { constraint_name?: unknown; constraint?: unknown; cause?: unknown };
    const named = pg.constraint_name ?? pg.constraint;
    if (typeof named === "string") return named;
    e = pg.cause;
  }
  return null;
}

describe("kabinetShelterRepo.applyAudited", () => {
  it("writes the change, bumps the version, and records exactly one history entry", async () => {
    const s = await shelter();
    const repo = kabinetShelterRepo(db);
    const result = await repo.applyAudited({
      shelterId: s.id,
      expectedVersion: 0,
      change: { kind: "contact", contact: NEXT_CONTACT },
      entry: contactEntry(s.contact),
      historyId: "h1",
      now: NOW,
    });
    expect(result).toEqual({ kind: "ok" });
    const after = await shelterRepo(db).findById(s.id);
    expect(after?.contact).toEqual(NEXT_CONTACT);
    expect(after?.version).toBe(1);
    expect(after?.lastUpdatedAt).toEqual(NOW);
    expect(await repo.historyOf(s.id)).toEqual([contactEntry(s.contact)]);
  });

  /**
   * The point of one statement: a lost compare-and-set changes nothing and
   * leaves no history behind. Two separate statements, or `db.batch`, would
   * record a change that never happened.
   */
  it("on a stale version writes nothing at all: no change, no version bump, no history", async () => {
    const s = await shelter();
    const repo = kabinetShelterRepo(db);
    const result = await repo.applyAudited({
      shelterId: s.id,
      expectedVersion: 7,
      change: { kind: "contact", contact: NEXT_CONTACT },
      entry: contactEntry(s.contact),
      historyId: "h1",
      now: NOW,
    });
    expect(result).toEqual({ kind: "conflict" });
    const after = await shelterRepo(db).findById(s.id);
    expect(after?.contact).toEqual(s.contact);
    expect(after?.version).toBe(0);
    expect(await repo.historyOf(s.id)).toEqual([]);
  });

  it("two writers from the same read: the second gets conflict", async () => {
    const s = await shelter();
    const repo = kabinetShelterRepo(db);
    const write = (historyId: string) =>
      repo.applyAudited({
        shelterId: s.id,
        expectedVersion: 0,
        change: { kind: "contact", contact: NEXT_CONTACT },
        entry: contactEntry(s.contact),
        historyId,
        now: NOW,
      });
    expect(await write("h1")).toEqual({ kind: "ok" });
    expect(await write("h2")).toEqual({ kind: "conflict" });
    expect(await repo.historyOf(s.id)).toHaveLength(1);
  });

  describe("the weekly reminder switch", () => {
    const write = (
      shelterId: string,
      offAt: Date | null,
      expectedVersion: number,
      historyId: string,
    ) =>
      kabinetShelterRepo(db).applyAudited({
        shelterId: shelterId as never,
        expectedVersion,
        change: { kind: "freshness_reminder", offAt },
        entry: {
          kind: "freshness_reminder_changed",
          at: NOW,
          moderatorId: "0ec0ec0e-0000-4000-8000-000000000001",
          off: offAt !== null,
        } as ShelterHistoryEntry,
        historyId,
        now: NOW,
      });

    it("writes the timestamp, then NULL, with the history line in the same statement", async () => {
      const s = await shelter();
      expect(await write(s.id, NOW, 0, "h1")).toEqual({ kind: "ok" });
      expect((await shelterRepo(db).findById(s.id))?.freshnessReminderOffAt).toEqual(NOW);
      expect(await write(s.id, null, 1, "h2")).toEqual({ kind: "ok" });
      expect((await shelterRepo(db).findById(s.id))?.freshnessReminderOffAt).toBeNull();
      expect((await kabinetShelterRepo(db).historyOf(s.id)).map((e) => e.kind)).toEqual([
        "freshness_reminder_changed",
        "freshness_reminder_changed",
      ]);
    });

    it("a stale version changes nothing and writes no history", async () => {
      const s = await shelter();
      expect(await write(s.id, NOW, 3, "h1")).toEqual({ kind: "conflict" });
      expect((await shelterRepo(db).findById(s.id))?.freshnessReminderOffAt).toBeNull();
      expect(await kabinetShelterRepo(db).historyOf(s.id)).toEqual([]);
    });
  });

  describe("the description", () => {
    const write = (shelterId: string, previous: unknown, next: unknown, historyId: string) =>
      kabinetShelterRepo(db).applyAudited({
        shelterId: shelterId as never,
        expectedVersion: 0,
        change: { kind: "description", description: next as never },
        entry: {
          kind: "description_changed",
          at: NOW,
          actor: ADMIN,
          previous,
          next,
        } as ShelterHistoryEntry,
        historyId,
        now: NOW,
      });

    it("writes null as three NULL columns and records previous and next", async () => {
      const s = await shelter();
      expect(await write(s.id, s.description, null, "h1")).toEqual({ kind: "ok" });
      expect((await shelterRepo(db).findById(s.id))?.description).toBeNull();
      expect(await kabinetShelterRepo(db).historyOf(s.id)).toMatchObject([
        { kind: "description_changed", previous: s.description, next: null },
      ]);
    });

    it("writes a text back over none, with its English", async () => {
      const s = await shelter();
      await write(s.id, s.description, null, "h1");
      const text = { uk: "Опис", en: { text: "Text", provenance: "human" as const } };
      const result = await kabinetShelterRepo(db).applyAudited({
        shelterId: s.id,
        expectedVersion: 1,
        change: { kind: "description", description: text },
        entry: {
          kind: "description_changed",
          at: NOW,
          actor: ADMIN,
          previous: null,
          next: text,
        },
        historyId: "h2",
        now: NOW,
      });
      expect(result).toEqual({ kind: "ok" });
      expect((await shelterRepo(db).findById(s.id))?.description).toEqual(text);
    });
  });

  describe("the organisation kind (0035)", () => {
    const chosen = (
      previous: OrganisationKind | null,
      next: OrganisationKind,
    ): ShelterHistoryEntry => ({
      kind: "organisation_kind_changed",
      at: NOW,
      actor: ADMIN,
      previous,
      next,
    });
    const choose = (
      shelterId: string,
      expectedVersion: number,
      previous: OrganisationKind | null,
      next: OrganisationKind,
    ) =>
      kabinetShelterRepo(db).applyAudited({
        shelterId: shelterId as never,
        expectedVersion,
        change: { kind: "organisation_kind", organisationKind: next },
        entry: chosen(previous, next),
        historyId: crypto.randomUUID(),
        now: NOW,
      });

    it("round-trips null on insert and a stored kind on read", async () => {
      const s = await shelter();
      expect((await shelterRepo(db).findById(s.id))?.organisationKind).toBeNull();
      const city = makeCity();
      await cityRepo(db).insert(city);
      const fund = makeShelter({
        organisationKind: "charity_fund",
        publicLocation: { ...makeShelter().publicLocation, cityId: city.id },
      });
      await shelterRepo(db).insert(fund);
      expect((await shelterRepo(db).findById(fund.id))?.organisationKind).toBe("charity_fund");
    });

    it("writes the kind with exactly one line in one statement and bumps the version", async () => {
      const s = await shelter();
      expect(await choose(s.id, 0, null, "volunteer_initiative")).toEqual({ kind: "ok" });
      const after = await shelterRepo(db).findById(s.id);
      expect(after?.organisationKind).toBe("volunteer_initiative");
      expect(after?.version).toBe(1);
      expect(after?.lastUpdatedAt).toEqual(NOW);
      // Nothing else on the row moved with it.
      expect({
        ...after,
        organisationKind: s.organisationKind,
        version: s.version,
        lastUpdatedAt: s.lastUpdatedAt,
      }).toEqual(s);
      expect(await kabinetShelterRepo(db).historyOf(s.id)).toEqual([
        chosen(null, "volunteer_initiative"),
      ]);
    });

    it("on a stale version writes nothing and records nothing", async () => {
      const s = await shelter();
      expect(await choose(s.id, 0, null, "shelter")).toEqual({ kind: "ok" });
      // A second form read at version 0, sent after the first landed.
      expect(await choose(s.id, 0, null, "charity_fund")).toEqual({ kind: "conflict" });
      const after = await shelterRepo(db).findById(s.id);
      expect(after?.organisationKind).toBe("shelter");
      expect(after?.version).toBe(1);
      expect(await kabinetShelterRepo(db).historyOf(s.id)).toEqual([chosen(null, "shelter")]);
    });

    it("the CHECK refuses a value outside the five, and each of the five is stored", async () => {
      const s = await shelter();
      const refused = await db
        .execute(sql`UPDATE shelters SET organisation_kind = 'kennel' WHERE id = ${s.id}`)
        .then(
          () => null,
          (error: unknown) => constraintOf(error),
        );
      expect(refused).toBe("shelters_organisation_kind_check");
      for (const kind of ORGANISATION_KINDS) {
        await db.execute(sql`UPDATE shelters SET organisation_kind = ${kind} WHERE id = ${s.id}`);
        expect((await shelterRepo(db).findById(s.id))?.organisationKind).toBe(kind);
      }
      await db.execute(sql`UPDATE shelters SET organisation_kind = NULL WHERE id = ${s.id}`);
      expect((await shelterRepo(db).findById(s.id))?.organisationKind).toBeNull();
    });
  });

  describe("a rename (R-UI 4)", () => {
    const MODERATOR = "0ec0ec0e-0000-4000-8000-000000000001" as never;
    const renamed = (from: string, to: string): ShelterHistoryEntry => ({
      kind: "display_name_changed",
      at: NOW,
      actor: { kind: "moderator", moderatorId: MODERATOR },
      from,
      to,
    });
    const rename = (shelterId: string, expectedVersion: number, from: string, to: string) =>
      kabinetShelterRepo(db).applyAudited({
        shelterId: shelterId as never,
        expectedVersion,
        change: { kind: "display_name", displayName: to },
        entry: renamed(from, to),
        historyId: crypto.randomUUID(),
        now: NOW,
      });

    it("writes the new name with its line in one statement and bumps the version", async () => {
      const s = await shelter();
      expect(await rename(s.id, 0, s.displayName, "Притулок «Лапа допомоги»")).toEqual({
        kind: "ok",
      });
      const after = await shelterRepo(db).findById(s.id);
      expect(after?.displayName).toBe("Притулок «Лапа допомоги»");
      expect(after?.version).toBe(1);
      expect(after?.lastUpdatedAt).toEqual(NOW);
      // Nothing else on the row moved with it.
      expect({
        ...after,
        displayName: s.displayName,
        version: s.version,
        lastUpdatedAt: s.lastUpdatedAt,
      }).toEqual(s);
      expect(await kabinetShelterRepo(db).historyOf(s.id)).toEqual([
        renamed(s.displayName, "Притулок «Лапа допомоги»"),
      ]);
    });

    it("on a stale version writes nothing and records nothing", async () => {
      const s = await shelter();
      expect(await rename(s.id, 0, s.displayName, "Перша назва")).toEqual({ kind: "ok" });
      // A second form read at version 0, sent after the first landed.
      expect(await rename(s.id, 0, s.displayName, "Друга назва")).toEqual({ kind: "conflict" });
      const after = await shelterRepo(db).findById(s.id);
      expect(after?.displayName).toBe("Перша назва");
      expect(after?.version).toBe(1);
      expect(await kabinetShelterRepo(db).historyOf(s.id)).toEqual([
        renamed(s.displayName, "Перша назва"),
      ]);
    });
  });

  it("keeps verification_status in step with the verification it writes", async () => {
    const s = await shelter();
    const paused = {
      ...s.verification,
      status: "paused",
      pausedAt: NOW,
      pausedBy: ADMIN,
      reason: { code: "relocation", note: null },
    } as never;
    await kabinetShelterRepo(db).applyAudited({
      shelterId: s.id,
      expectedVersion: 0,
      change: { kind: "verification", verification: paused },
      entry: {
        kind: "verification",
        event: { type: "pause", at: NOW, actor: ADMIN, reason: { code: "relocation", note: null } },
        from: "verified",
        to: "paused",
      },
      historyId: "h1",
      now: NOW,
    });
    const after = await shelterRepo(db).findById(s.id);
    expect(after?.verification.status).toBe("paused");
    const [row] = await db.query.shelters.findMany({ where: (t, { eq }) => eq(t.id, s.id) });
    expect(row?.verificationStatus).toBe("paused");
  });
});

describe("kabinetShelterRepo early_listing_since", () => {
  const SINCE = new Date("2026-10-01T08:00:00.000Z");
  const columnOf = async (id: string) => {
    const [row] = await db.query.shelters.findMany({ where: (t, { eq }) => eq(t.id, id as never) });
    return row?.earlyListingSince ?? null;
  };
  const pauseChange = (s: Awaited<ReturnType<typeof shelter>>) =>
    ({
      shelterId: s.id,
      expectedVersion: 0,
      change: {
        kind: "verification",
        verification: {
          ...s.verification,
          status: "paused",
          pausedAt: NOW,
          pausedBy: ADMIN,
          reason: { code: "relocation", note: null },
        } as never,
      },
      entry: {
        kind: "verification",
        event: { type: "pause", at: NOW, actor: ADMIN, reason: { code: "relocation", note: null } },
        from: "verified",
        to: "paused",
      },
      historyId: "h1",
      now: NOW,
    }) as const;

  it("round-trips through insert and read, and defaults to null", async () => {
    const city = makeCity();
    await cityRepo(db).insert(city);
    const loc = { ...makeShelter().publicLocation, cityId: city.id };
    const s = makeShelter({ publicLocation: loc, earlyListingSince: SINCE });
    await shelterRepo(db).insert(s);
    expect((await shelterRepo(db).findById(s.id))?.earlyListingSince).toEqual(SINCE);
    expect((await shelterRepo(db).findById(s.id))?.earlyListingSince).not.toBeNull();
  });

  it("is cleared by a verification change in the same statement", async () => {
    const city = makeCity();
    await cityRepo(db).insert(city);
    const loc = { ...makeShelter().publicLocation, cityId: city.id };
    const s = makeShelter({ publicLocation: loc, earlyListingSince: SINCE });
    await shelterRepo(db).insert(s);
    expect(await columnOf(s.id)).toEqual(SINCE);
    const result = await kabinetShelterRepo(db).applyAudited(pauseChange(s));
    expect(result).toEqual({ kind: "ok" });
    expect(await columnOf(s.id)).toBeNull();
    expect((await shelterRepo(db).findById(s.id))?.earlyListingSince).toBeNull();
  });

  it("is kept by a change that is not a verification change", async () => {
    const city = makeCity();
    await cityRepo(db).insert(city);
    const loc = { ...makeShelter().publicLocation, cityId: city.id };
    const s = makeShelter({ publicLocation: loc, earlyListingSince: SINCE });
    await shelterRepo(db).insert(s);
    await kabinetShelterRepo(db).applyAudited({
      shelterId: s.id,
      expectedVersion: 0,
      change: { kind: "contact", contact: NEXT_CONTACT },
      entry: contactEntry(s.contact),
      historyId: "h1",
      now: NOW,
    });
    expect(await columnOf(s.id)).toEqual(SINCE);
  });

  it("is not cleared by a verification write that lost the compare-and-set", async () => {
    const city = makeCity();
    await cityRepo(db).insert(city);
    const loc = { ...makeShelter().publicLocation, cityId: city.id };
    const s = makeShelter({ publicLocation: loc, earlyListingSince: SINCE });
    await shelterRepo(db).insert(s);
    const result = await kabinetShelterRepo(db).applyAudited({
      ...pauseChange(s),
      expectedVersion: 7,
    });
    expect(result).toEqual({ kind: "conflict" });
    expect(await columnOf(s.id)).toEqual(SINCE);
  });
});

describe("kabinetShelterRepo.historyPage", () => {
  /** A script batch writes several entries at one instant: the id breaks the tie, newest id first. */
  it("orders entries at the same instant by id, and pages across them without loss", async () => {
    const s = await shelter();
    const repo = kabinetShelterRepo(db);
    const at = new Date("2026-10-13T12:00:00.000Z");
    for (const [i, historyId] of ["h-a", "h-b", "h-c"].entries()) {
      const result = await repo.applyAudited({
        shelterId: s.id,
        expectedVersion: i,
        change: { kind: "description", description: { uk: historyId, en: null } },
        entry: {
          kind: "description_changed",
          at,
          actor: ADMIN,
          previous: null,
          next: { uk: historyId, en: null },
        },
        historyId,
        now: at,
      });
      expect(result.kind).toBe("ok");
    }
    const sentence = (e: { kind: string }) => (e as unknown as { next: { uk: string } }).next.uk;
    const first = await repo.historyPage({ shelterId: s.id, after: null, limit: 2 });
    expect(first.items.map(sentence)).toEqual(["h-c", "h-b"]);
    const second = await repo.historyPage({ shelterId: s.id, after: first.next, limit: 2 });
    expect(second.items.map(sentence)).toEqual(["h-a"]);
    expect(second.next).toBeNull();
  });
});
