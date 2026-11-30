import { animalRepo, cityRepo, shelterRepo } from "@opika/db/repos";
import { authUser, superAdmins } from "@opika/db/schema";
import { makeAnimal, makeCity, makeShelter, setupTestDatabase, truncateAll } from "@opika/db/test";
import { type ModeratorId, type Shelter, type ShelterAdminId, transition } from "@opika/domain";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { inMemoryRateLimiter } from "../api/rate-limit";
import { fromRpcBody, toRpcBody } from "../api/test-harness";
import { SHELTER_WRITE_POLICY } from "./access";
import type { KabinetPrincipal } from "./actor";
import { capturingInvitationSender } from "./email-senders";
import { registryDeleteShelter } from "./handlers/registry-delete";
import { writePlanned } from "./handlers/registry-writes";
import { changesShowcaseGate } from "./handlers/showcase-gate";
import { capturingPasswordMail } from "./password-mail";
import { handleKabinetRpc } from "./rpc-route";
import { roomyCitySearch } from "./test-city-search";
import { TEST_SESSION_COOKIE } from "./test-session-cookie";

/**
 * The «Уже вдома» footer check expires on every write that can change who the page shows (owner,
 * 2026-11-30): an adoption, a show or hide, a shelter's pause or resume, and the operator's
 * verification and early-listing moves. Nothing else expires it.
 */

let db: Awaited<ReturnType<typeof setupTestDatabase>>["db"];
let cleanup: () => Promise<void>;
beforeAll(async () => {
  ({ db, cleanup } = await setupTestDatabase());
});
afterAll(async () => cleanup?.());

const ADMIN = "33333333-3333-4333-8333-333333333333" as ShelterAdminId;
const MOD = "44444444-4444-4444-8444-444444444444" as ModeratorId;
let shelter: Shelter;
let cityId: string;
let showcaseChanged: ReturnType<typeof vi.fn<() => void>>;

beforeEach(async () => {
  await truncateAll(db);
  const city = makeCity();
  await cityRepo(db).insert(city);
  cityId = city.id;
  shelter = makeShelter({ publicLocation: { ...makeShelter().publicLocation, cityId: city.id } });
  await shelterRepo(db).insert(shelter);
  showcaseChanged = vi.fn<() => void>();
});

const limiters = {
  perUser: inMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10_000 }),
  perIp: inMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10_000 }),
};

async function call(path: string, input: unknown): Promise<{ status: number; body: unknown }> {
  const principal: KabinetPrincipal = {
    kind: "shelter_admin",
    shelterAdminId: ADMIN,
    shelterId: shelter.id,
  };
  const response = await handleKabinetRpc(
    new Request(`http://localhost/api/kabinet/${path.replaceAll(".", "/")}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost",
        cookie: TEST_SESSION_COOKIE,
      },
      body: JSON.stringify(toRpcBody(input)),
    }),
    {
      availability: {
        kind: "available",
        passwordMail: capturingPasswordMail(),
        sender: { send: async () => {} },
        invites: capturingInvitationSender(),
        secret: "x",
        baseURL: "http://localhost",
      },
      limiters,
      ip: "203.0.113.1",
      resolve: async () => ({ principal, userId: "user-admin", db, cursorSecret: "secret" }),
      now: new Date(),
      newId: () => crypto.randomUUID(),
      operatorDisplayName: "Олексій",
      locationPolicy: null,
      production: false,
      shelterWrites: SHELTER_WRITE_POLICY,
      citySearch: roomyCitySearch(),
      transactionalMail: null,
      showcaseChanged,
    },
  );
  const text = await response.text();
  return { status: response.status, body: text ? fromRpcBody(JSON.parse(text)) : null };
}

describe("the «Уже вдома» footer check expires", () => {
  it("when the shelter pauses, and again when it resumes", async () => {
    const paused = await call("shelter.profile.pause", {
      reason: { code: "relocation", note: null },
    });
    expect(paused.status, JSON.stringify(paused.body)).toBe(200);
    expect(showcaseChanged).toHaveBeenCalledTimes(1);
    expect((await call("shelter.profile.resume", {})).status).toBe(200);
    expect(showcaseChanged).toHaveBeenCalledTimes(2);
  });

  it("on an adoption and on a show or hide", async () => {
    const animal = makeAnimal({ shelterId: shelter.id });
    await animalRepo(db).insert(animal, cityId as never);
    const transition = (event: unknown) =>
      call("shelter.animals.transition", { animalId: animal.id, event });
    expect((await transition({ type: "adopt", showcase: "shown" })).status).toBe(200);
    expect(showcaseChanged).toHaveBeenCalledTimes(1);
    expect((await transition({ type: "set_showcase", showcase: "hidden" })).status).toBe(200);
    expect(showcaseChanged).toHaveBeenCalledTimes(2);
  });

  it("not on a write that can't change the page", async () => {
    const animal = makeAnimal({ shelterId: shelter.id });
    await animalRepo(db).insert(animal, cityId as never);
    expect(
      (
        await call("shelter.animals.transition", {
          animalId: animal.id,
          event: { type: "reserve" },
        })
      ).status,
    ).toBe(200);
    expect(
      (await call("shelter.profile.proposeDonation", { url: "https://send.monobank.ua/jar/abc" }))
        .status,
    ).toBe(200);
    expect(showcaseChanged).not.toHaveBeenCalled();
  });

  it("on the operator's verification move (registry), only once it committed", async () => {
    const deps = {
      db,
      now: new Date(),
      newId: () => crypto.randomUUID(),
      operatorDisplayName: "Олексій",
      invites: capturingInvitationSender(),
      linkBaseURL: "http://localhost",
      showcaseChanged,
    };
    // The operator's own pause, planned the way the registry plans every verification move.
    const event = {
      type: "pause" as const,
      at: new Date(),
      actor: { kind: "moderator" as const, moderatorId: MOD },
      reason: { code: "relocation" as const, note: null },
    };
    const moved = transition(shelter.verification, event);
    if (moved.kind !== "ok") throw new Error(moved.kind);
    const plan = {
      changes: [{ kind: "verification" as const, verification: moved.next }],
      entries: [
        {
          kind: "verification" as const,
          event,
          from: shelter.verification.status,
          to: moved.next.status,
        },
      ],
    };
    // A stale version loses the race: nothing committed, nothing expired.
    expect(await writePlanned(deps, { ...shelter, version: shelter.version + 7 }, plan)).toBe(
      "conflict",
    );
    expect(showcaseChanged).not.toHaveBeenCalled();
    expect(await writePlanned(deps, shelter, plan)).toBe("ok");
    expect(showcaseChanged).toHaveBeenCalledTimes(1);
  });

  it("on a photo change to an adopted card, and not to any other", async () => {
    const photo = (n: number) => ({
      storageKey: `animals/showcase-cache/${n}`,
      width: 800,
      height: 1000,
      alt: null,
    });
    const at = new Date(Date.now() - 86_400_000);
    const adopted = makeAnimal({
      shelterId: shelter.id,
      photos: [photo(1), photo(2)],
      listing: { kind: "adopted", adoptedAt: at, showcase: { kind: "shown", since: at } },
    });
    const published = makeAnimal({ shelterId: shelter.id, photos: [photo(3), photo(4)] });
    for (const animal of [adopted, published]) await animalRepo(db).insert(animal, cityId as never);
    const remove = (animalId: string, keys: readonly string[]) =>
      call("shelter.photos.remove", {
        animalId,
        expectedPhotoKeys: keys,
        storageKey: keys[0],
      });
    const onPublished = await remove(published.id, [photo(3).storageKey, photo(4).storageKey]);
    expect(onPublished.status, JSON.stringify(onPublished.body)).toBe(200);
    expect(showcaseChanged).not.toHaveBeenCalled();
    const onAdopted = await remove(adopted.id, [photo(1).storageKey, photo(2).storageKey]);
    expect(onAdopted.status, JSON.stringify(onAdopted.body)).toBe(200);
    expect(showcaseChanged).toHaveBeenCalledTimes(1);
  });

  it("when the operator deletes a shelter", async () => {
    const operator = crypto.randomUUID();
    const now = new Date();
    await db.insert(authUser).values({
      id: operator,
      name: "Оператор",
      email: `op-${operator}@example.org`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    });
    await db
      .insert(superAdmins)
      .values({ id: crypto.randomUUID(), userId: operator, grantedAt: now });
    await animalRepo(db).insert(makeAnimal({ shelterId: shelter.id }), cityId as never);
    const deleted = await registryDeleteShelter(
      { db, now, showcaseChanged },
      operator as ModeratorId,
      {
        shelterId: shelter.id,
        typedName: shelter.displayName,
        counts: { animals: 1, published: 1, admins: 0 },
      },
      { NOT_FOUND: () => new Error("not found") } as never,
    );
    expect(deleted.kind).toBe("deleted");
    expect(showcaseChanged).toHaveBeenCalledTimes(1);
  });

  it("is read off exactly the gate's change kinds", () => {
    expect(changesShowcaseGate([{ kind: "early_listing_allowed", since: new Date() }])).toBe(true);
    expect(changesShowcaseGate([{ kind: "early_listing_revoked" }])).toBe(true);
    expect(changesShowcaseGate([{ kind: "description", description: null }])).toBe(false);
    expect(changesShowcaseGate([])).toBe(false);
  });
});
