import type { RegistryShelterView } from "@opika/contracts";
import {
  adopterRepo,
  animalRepo,
  cityRepo,
  kabinetInviteTokenRepo,
  kabinetShelterRepo,
  shelterRepo,
} from "@opika/db/repos";
import {
  animals,
  authInvitation,
  authMember,
  authSession,
  authUser,
  authVerification,
  cities,
  shelters,
  superAdmins,
  supportSessions,
} from "@opika/db/schema";
import {
  makeAdopter,
  makeAnimal,
  makeCity,
  makeShelter,
  markInvitationAccepted,
  setupTestDatabase,
  truncateAll,
} from "@opika/db/test";
import {
  type AdopterId,
  donationProviderOf,
  ERASED_ADMIN_EMAIL,
  exactAddressOf,
  type ModeratorId,
  publicLocationOf,
  SHELTER_DESCRIPTION_TOO_LONG_MESSAGE,
  type ShelterAdminId,
  type ShelterHistoryEntry,
  type ShelterVerification,
  type ShelterWithVerifiedData,
  shelterFacingHistoryOf,
  testOnlyLocationPolicy,
} from "@opika/domain";
import { RPCHandler } from "@orpc/server/fetch";
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { inMemoryRateLimiter } from "../api/rate-limit";
import { router as publicRouter } from "../api/router";
import { fromRpcBody, toRpcBody } from "../api/test-harness";
import { refusedForNameLength } from "../features/kabinet/operator/display-name";
import { historyLineOf, historyLineText } from "../features/kabinet/operator/history-lines";
import { SHELTER_WRITE_POLICY } from "./access";
import type { KabinetPrincipal } from "./actor";
import { type BlockListReader, type BlockListSnapshot, blockListReaderOf } from "./email-provider";
import {
  capturingInvitationSender,
  type InvitationMessage,
  type InvitationSender,
} from "./email-senders";
import { capturingPasswordMail } from "./password-mail";
import { handleKabinetRpc } from "./rpc-route";
import { roomyCitySearch } from "./test-city-search";
import { TEST_SESSION_COOKIE } from "./test-session-cookie";

/**
 * The operator's registry (`registry.*`, `session.exitSupport`) through the
 * served router: what each procedure does, what it records, and what it
 * refuses. The access matrix over every registry procedure is in
 * src/api/kabinet-cross-tenant.test.ts's registry block.
 */

let db: Awaited<ReturnType<typeof setupTestDatabase>>["db"];
let cleanup: () => Promise<void>;

beforeAll(async () => {
  ({ db, cleanup } = await setupTestDatabase());
});
afterAll(async () => cleanup?.());

const NOW = new Date("2026-10-13T10:00:00.000Z");
/** A UUID, as Better Auth generates (`ModeratorId` is a UUID). */
const OPERATOR = "0ec0ec0e-0000-4000-8000-000000000001";
const asOperator: KabinetPrincipal = { kind: "super_admin", moderatorId: OPERATOR as ModeratorId };
const policy = testOnlyLocationPolicy(process.env.NODE_ENV, "registry-test");
let cityId: string;
let otherCityId: string;
/** What the invitation emails do in this test; reset to "sent" before each. */
let invites: InvitationSender & { readonly sent: InvitationMessage[] };

beforeEach(async () => {
  await truncateAll(db);
  invites = capturingInvitationSender();
  const city = makeCity();
  const other = makeCity();
  await cityRepo(db).insert(city);
  await cityRepo(db).insert(other);
  cityId = city.id;
  otherCityId = other.id;
  await db.insert(authUser).values({
    id: OPERATOR,
    name: "Оператор",
    email: "op@example.org",
    emailVerified: true,
    createdAt: NOW,
    updatedAt: NOW,
  });
});

const limiters = {
  perUser: inMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10_000 }),
  perIp: inMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10_000 }),
};

type Result<T> = { status: number; body: T; setCookies: string[] };

async function call<T = Record<string, unknown>>(
  path: string,
  input: unknown,
  opts: {
    principal?: KabinetPrincipal;
    now?: Date;
    cookie?: string;
    locationPolicy?: typeof policy | null;
    /** A wrapped handle, for a test that has to act between the handler's read and its write. */
    db?: typeof db;
  } = {},
): Promise<Result<T>> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  headers.cookie = [TEST_SESSION_COOKIE, opts.cookie].filter(Boolean).join("; ");
  headers.origin ??= "http://localhost";
  const request = new Request(`http://localhost/api/kabinet/${path.replaceAll(".", "/")}`, {
    method: "POST",
    headers,
    body: JSON.stringify(toRpcBody(input)),
  });
  const response = await handleKabinetRpc(request, {
    availability: {
      kind: "available",
      passwordMail: capturingPasswordMail(),
      sender: { send: async () => {} },
      invites,
      secret: "x",
      baseURL: "http://localhost",
    },
    resolve: async () => ({
      principal: opts.principal ?? asOperator,
      userId: OPERATOR,
      db: opts.db ?? db,
      cursorSecret: "test-cursor-secret",
    }),
    limiters,
    ip: "203.0.113.1",
    now: opts.now ?? NOW,
    newId: () => crypto.randomUUID(),
    operatorDisplayName: "Олексій",
    locationPolicy: opts.locationPolicy === undefined ? policy : opts.locationPolicy,
    production: false,
    shelterWrites: SHELTER_WRITE_POLICY,
    citySearch: roomyCitySearch(),
    transactionalMail: null,
  });
  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = fromRpcBody(JSON.parse(text));
    } catch {
      body = text;
    }
  }
  return { status: response.status, body: body as T, setCookies: response.headers.getSetCookie() };
}

const evidence = { items: [], submittedAt: NOW };
const STATES = {
  pending: { status: "pending", submittedAt: NOW, evidence },
  under_review: {
    status: "under_review",
    startedAt: NOW,
    reviewerId: OPERATOR as ModeratorId,
    evidence,
  },
  verified: { status: "verified", verifiedAt: NOW, verifiedBy: OPERATOR as ModeratorId, evidence },
} as const satisfies Record<string, ShelterVerification>;

async function shelter(
  overrides: Partial<ShelterWithVerifiedData> = {},
): Promise<ShelterWithVerifiedData> {
  const s = makeShelter({
    publicLocation: { ...makeShelter().publicLocation, cityId } as never,
    ...overrides,
  });
  await shelterRepo(db).insert(s);
  return s;
}

const history = (shelterId: string) => kabinetShelterRepo(db).historyOf(shelterId as never);
const reload = async (id: string) => {
  const s = await shelterRepo(db).findById(id as never);
  if (s === null) throw new Error("missing");
  return s;
};

const createInput = () => {
  const base = makeShelter();
  const { cityId: _addressCity, coordinates: _point, ...street } = base.premises.address;
  return {
    displayName: "Лапа допомоги",
    cityId,
    description: base.description,
    legalEntity: base.legalEntity,
    exactAddress: street,
    contact: base.contact,
    evidence: [
      { kind: "edrpou_registration", edrpou: "12345678", registeredName: "ГО Лапа" },
      { kind: "bank_account_holder", holderName: "ГО Лапа" },
      {
        kind: "reference_contact",
        name: "Ветклініка",
        channel: { kind: "phone", e164: "+380501112233" },
        relationship: "veterinary_clinic",
      },
      { kind: "site_visit", visitedOn: "2026-10-12", notes: "Був на місці" },
    ],
    firstAdmin: { name: "Олена", email: "Olena@Example.org" },
  };
};

// ─── 503 without the location key (RG-Q10) ─────────────────────────────────

describe("without LOCATION_HMAC_SECRET", () => {
  it("answers 503 to every registry call, and leaves the shelter surface alone", async () => {
    const s = await shelter();
    // Every one of the twenty-six, by path: the route refuses before the input is read.
    const paths = [
      "registry.shelters.list",
      "registry.shelters.byId",
      "registry.shelters.create",
      "registry.shelters.updateVerifiedData",
      "registry.shelters.updateProfile",
      "registry.shelters.deletionCounts",
      "registry.shelters.delete",
      "registry.verification.startReview",
      "registry.verification.approve",
      "registry.verification.reinstate",
      "registry.verification.reject",
      "registry.verification.suspend",
      "registry.verification.resubmit",
      "registry.verification.addEvidence",
      "registry.earlyListing.allow",
      "registry.earlyListing.revoke",
      "registry.donation.approve",
      "registry.donation.reject",
      "registry.donation.remove",
      "registry.admins.invite",
      "registry.admins.resendInvite",
      "registry.admins.remove",
      "registry.admins.blockedAddresses",
      "registry.history.list",
      "registry.cities.search",
      "registry.support.enter",
    ];
    const statuses: Record<string, number> = {};
    for (const path of paths) {
      statuses[path] = (await call(path, { shelterId: s.id }, { locationPolicy: null })).status;
    }
    expect(statuses).toEqual(Object.fromEntries(paths.map((path) => [path, 503])));
    expect(await history(s.id)).toEqual([]);
    const asAdmin: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
      shelterId: s.id,
    };
    expect(
      (await call("shelter.profile.get", {}, { locationPolicy: null, principal: asAdmin })).status,
    ).toBe(200);
  });
});

// ─── reads ──────────────────────────────────────────────────────────────────

describe("registry.shelters.list / byId / history.list", () => {
  it("lists awaiting shelters first, pages with a signed cursor, and counts statuses", async () => {
    await shelter({ displayName: "Б", verification: STATES.verified });
    await shelter({ displayName: "В", verification: STATES.pending });
    await shelter({ displayName: "А", verification: STATES.verified });
    const first = await call<{
      items: { displayName: string }[];
      nextCursor: string;
      counts: Record<string, number>;
    }>("registry.shelters.list", { search: null, status: null, cursor: null, limit: 2 });
    expect(first.status).toBe(200);
    expect(first.body.items.map((row) => row.displayName)).toEqual(["В", "А"]);
    expect(first.body.counts).toMatchObject({ pending: 1, verified: 2 });
    const second = await call<{ items: { displayName: string }[]; nextCursor: string | null }>(
      "registry.shelters.list",
      { search: null, status: null, cursor: first.body.nextCursor, limit: 2 },
    );
    expect(second.body.items.map((row) => row.displayName)).toEqual(["Б"]);
    expect(second.body.nextCursor).toBeNull();
    // A cursor is bound to its filters.
    const replayed = await call("registry.shelters.list", {
      search: null,
      status: "verified",
      cursor: first.body.nextCursor,
      limit: 2,
    });
    expect(replayed.status).toBe(400);
  });

  /**
   * R-UI answer 2 through the served router: the row's admin counts and
   * donation flag survive the output parse (a field the contract didn't
   * declare would be stripped here, silently), and count as S4 lists them.
   */
  it("carries each row's admin counts and whether a donation link is waiting", async () => {
    const waiting = await shelter({
      displayName: "А",
      verification: STATES.verified,
      pendingDonation: {
        link: { url: "https://send.monobank.ua/jar/x", provider: "monobank_jar" },
        proposedAt: NOW,
        proposedBy: crypto.randomUUID() as ShelterAdminId,
      },
    });
    const plain = await shelter({ displayName: "Б", verification: STATES.verified });
    const invited = await call<{ invite: { status: string } }>("registry.admins.invite", {
      shelterId: waiting.id,
      name: "Олена",
      email: "olena@example.org",
    });
    expect(invited.status).toBe(200);
    const listed = await call<{
      items: {
        id: string;
        admins: { joined: number; invited: number };
        donationPending: boolean;
      }[];
    }>("registry.shelters.list", { search: null, status: null, cursor: null, limit: 10 });
    expect(
      listed.body.items.map(({ id, admins, donationPending }) => ({ id, admins, donationPending })),
    ).toEqual([
      { id: waiting.id, admins: { joined: 0, invited: 1 }, donationPending: true },
      { id: plain.id, admins: { joined: 0, invited: 0 }, donationPending: false },
    ]);
  });

  it("returns the full record with admins, and NOT_FOUND for an unknown id", async () => {
    const s = await shelter();
    const view = await call<RegistryShelterView>("registry.shelters.byId", { shelterId: s.id });
    expect(view.status).toBe(200);
    expect(view.body).toMatchObject({ id: s.id, premises: s.premises, admins: [] });
    const missing = await call("registry.shelters.byId", { shelterId: crypto.randomUUID() });
    expect(missing.status).toBe(404);
  });

  it("returns the operator's full history, newest first, and NOT_FOUND for an unknown shelter", async () => {
    const s = await shelter({ verification: STATES.pending });
    await call(
      "registry.verification.startReview",
      { shelterId: s.id },
      { now: new Date(NOW.getTime() + 1000) },
    );
    const page = await call<{ items: { kind: string; event?: { type: string } }[] }>(
      "registry.history.list",
      { shelterId: s.id, cursor: null, limit: 10 },
    );
    expect(page.body.items).toEqual([
      expect.objectContaining({
        kind: "verification",
        event: expect.objectContaining({ type: "start_review" }),
      }),
    ]);
    expect(
      (
        await call("registry.history.list", {
          shelterId: crypto.randomUUID(),
          cursor: null,
          limit: 10,
        })
      ).status,
    ).toBe(404);
  });

  /** K-Q7: a shelter's own animal write reaches the operator whole, animal id and admin id included. */
  it("shows the operator a shelter's animal line with its ids", async () => {
    const s = await shelter();
    const admin = crypto.randomUUID();
    const created = await call<{ id: string }>(
      "shelter.animals.createDraft",
      { name: "Мурчик", species: "cat" },
      {
        principal: { kind: "shelter_admin", shelterAdminId: admin as never, shelterId: s.id },
      },
    );
    expect(created.status).toBe(200);
    const page = await call<{ items: unknown[] }>("registry.history.list", {
      shelterId: s.id,
      cursor: null,
      limit: 10,
    });
    expect(page.body.items).toEqual([
      {
        kind: "animal_created",
        at: NOW,
        actor: { kind: "shelter_admin", shelterAdminId: admin },
        animalId: created.body.id,
        animalName: "Мурчик",
      },
    ]);
  });

  it("names the cities a page's city_changed lines need, on that page itself", async () => {
    vi.stubEnv("SELF_REGISTRATION_ENABLED", "1");
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });
    // No address on file: a verified address would lock the city (CITY_LOCKED).
    const s = {
      ...makeShelter({
        verification: {
          status: "pending",
          submittedAt: NOW,
          evidence: { items: [], submittedAt: NOW },
        },
      }),
      premises: { kind: "not_recorded" },
      publicLocation: { precision: "city", cityId: cityId as never, district: null },
    } as const;
    await shelterRepo(db).insert(s);
    const asAdmin = {
      principal: {
        kind: "shelter_admin",
        shelterAdminId: crypto.randomUUID() as never,
        shelterId: s.id,
      } as const,
    };
    const moved = await call<{ version: number }>(
      "shelter.profile.updateIdentity",
      { cityId: otherCityId, expectedVersion: s.version },
      asAdmin,
    );
    expect(moved.status).toBe(200);
    const renamed = await call(
      "shelter.profile.updateIdentity",
      { displayName: "Інша назва", expectedVersion: moved.body.version },
      { ...asAdmin, now: new Date(NOW.getTime() + 60_000) },
    );
    expect(renamed.status).toBe(200);
    // Newest first: page one is the rename, page two the move, which names its cities itself.
    const first = await call<{
      items: { kind: string }[];
      nextCursor: string | null;
      cities: object;
    }>("registry.history.list", { shelterId: s.id, cursor: null, limit: 1 });
    expect(first.body.items.map((item) => item.kind)).toEqual(["display_name_changed"]);
    expect(first.body.cities).toEqual({});
    const second = await call<{ items: { kind: string }[]; cities: object }>(
      "registry.history.list",
      { shelterId: s.id, cursor: first.body.nextCursor, limit: 1 },
    );
    expect(second.body.items.map((item) => item.kind)).toEqual(["city_changed"]);
    expect(second.body.cities).toEqual({ [cityId]: "Тест", [otherCityId]: "Тест" });
  });
});

// ─── create ─────────────────────────────────────────────────────────────────

describe("registry.shelters.create (S2)", () => {
  it("creates a pending shelter with its evidence, located by its city (no point, P0-6), an invited admin, and two history lines", async () => {
    const input = createInput();
    const created = await call<RegistryShelterView>("registry.shelters.create", input);
    expect(created.status).toBe(200);
    const s = await reload(created.body.id);
    expect(s.verification.status).toBe("pending");
    expect(s.publicLocation).toEqual(
      publicLocationOf(s.id, { ...input.exactAddress, cityId, coordinates: null } as never, policy),
    );
    // The site visit is the operator's, never typed (KABINET S2).
    expect(s.verification.evidence.items).toContainEqual(
      expect.objectContaining({ kind: "site_visit", visitedBy: OPERATOR }),
    );
    expect(created.body.admins).toEqual([
      expect.objectContaining({
        email: "olena@example.org",
        invite: expect.objectContaining({ status: "pending" }),
      }),
    ]);
    expect((await history(s.id)).map((entry) => entry.kind).sort()).toEqual([
      "admin_invited",
      "shelter_created",
    ]);
  });

  it("refuses any document key (RG-Q5) and a future site visit, creating nothing", async () => {
    const withDocument = createInput();
    withDocument.evidence[0] = {
      ...withDocument.evidence[0],
      documentKey: "evidence/x.pdf",
    } as never;
    const refused = await call<{ data: unknown }>("registry.shelters.create", withDocument);
    expect(refused.status).toBe(422);
    expect(refused.body.data).toEqual({ reason: "document_not_supported_yet" });
    const future = createInput();
    future.evidence[3] = { kind: "site_visit", visitedOn: "2026-10-14", notes: "Ще ні" } as never;
    expect((await call<{ data: unknown }>("registry.shelters.create", future)).body.data).toEqual({
      reason: "site_visit_in_future",
    });
    expect(
      (
        await call<{ items: unknown[] }>("registry.shelters.list", {
          search: null,
          status: null,
          cursor: null,
          limit: 10,
        })
      ).body.items,
    ).toEqual([]);
  });

  it("refuses a first admin who already administers a shelter, before creating anything", async () => {
    const first = await call<RegistryShelterView>("registry.shelters.create", createInput());
    const [invitation] = await db.select().from(authInvitation);
    const [user] = await db
      .select()
      .from(authUser)
      .then((rows) => rows.filter((row) => row.email === "olena@example.org"));
    await db.insert(authMember).values({
      id: "m1",
      organizationId: invitation?.organizationId ?? "",
      userId: user?.id ?? "",
      role: "admin",
      createdAt: NOW,
    });
    const second = await call<{ data: unknown }>("registry.shelters.create", createInput());
    expect(second.status).toBe(409);
    expect(second.body.data).toEqual({ reason: "shelter_admin" });
    const all = await call<{ items: { id: string }[] }>("registry.shelters.list", {
      search: null,
      status: null,
      cursor: null,
      limit: 10,
    });
    expect(all.body.items.map((row) => row.id)).toEqual([first.body.id]);
  });

  /** RG-T10 (Oleksii: "It must land before admin:bootstrap."): an operator is never a shelter's admin. */
  it("refuses an operator's address as the first admin, creating nothing", async () => {
    await db
      .insert(superAdmins)
      .values({ id: crypto.randomUUID(), userId: OPERATOR, grantedAt: NOW });
    const input = { ...createInput(), firstAdmin: { name: "Оператор", email: "op@example.org" } };
    const refused = await call<{ data: unknown }>("registry.shelters.create", input);
    expect(refused.status).toBe(409);
    expect(refused.body.data).toEqual({ reason: "operator" });
    const all = await call<{ items: unknown[] }>("registry.shelters.list", {
      search: null,
      status: null,
      cursor: null,
      limit: 10,
    });
    expect(all.body.items).toEqual([]);
  });

  /** IN-Q8: an address with a live invitation to one shelter is refused as another's first admin. */
  it("refuses a first admin who holds a live invitation to another shelter", async () => {
    const first = await call<RegistryShelterView>("registry.shelters.create", createInput());
    expect(first.status).toBe(200);
    const second = await call<{ data: unknown }>("registry.shelters.create", createInput());
    expect(second.status).toBe(409);
    expect(second.body.data).toEqual({ reason: "invited_elsewhere" });
  });

  it("answers an unknown city as a bad request, not a crash", async () => {
    const input = createInput();
    input.cityId = crypto.randomUUID();
    expect((await call("registry.shelters.create", input)).status).toBe(400);
  });
});

describe("the minimal shelter: created without legal data or address", () => {
  const minimalInput = () => ({
    displayName: "Лапа допомоги",
    cityId,
    description: { uk: "Волонтери.", en: null },
    legalEntity: null,
    exactAddress: null,
    contact: { primary: { kind: "email", address: "lapa@example.org" }, additional: [] },
    evidence: [],
    firstAdmin: { name: "Олена", email: "olena@example.org" },
  });
  const VISIT = { kind: "site_visit", visitedOn: "2026-10-12", notes: "Відеодзвінок" };
  const OPEN_SOURCES = {
    kind: "open_sources_review",
    registry: {
      edrpou: "12345678",
      registeredName: "ГО «Лапа»",
      registeredAddress: "м. Вишгород, вул. Київська, 300",
    },
    pages: ["https://lapa.example.org/"],
    notes: "Сайт і сторінка ведуться з 2022 року.",
    checkedOn: "2026-10-12",
  };
  const LEGAL = {
    kind: "registered_ngo",
    legalName: "ГО «Лапа»",
    edrpou: "12345678",
    registeredAt: NOW,
  };
  const ADDRESS = {
    line1: "вул. Київська, 300",
    line2: null,
    postalCode: null,
    district: null,
  };

  const created = async () => {
    const result = await call<RegistryShelterView>("registry.shelters.create", minimalInput());
    expect(result.status).toBe(200);
    return result.body;
  };
  const update = (shelterId: string, expectedVersion: number, change: unknown) =>
    call<RegistryShelterView>("registry.shelters.updateVerifiedData", {
      shelterId,
      expectedVersion,
      change,
    });

  it("creates a pending shelter located by its city alone, with an invited admin", async () => {
    const view = await created();
    const s = await reload(view.id);
    expect([s.legalEntity, s.premises]).toEqual([null, { kind: "not_recorded" }]);
    expect(s.publicLocation).toEqual({ precision: "city", cityId, district: null });
    expect(s.verification.status).toBe("pending");
    expect(view.admins).toEqual([expect.objectContaining({ email: "olena@example.org" })]);
  });

  it("refuses approval with VERIFIED_DATA_MISSING, then the evidence gaps once the data is in", async () => {
    const { id } = await created();
    expect((await call("registry.verification.startReview", { shelterId: id })).status).toBe(200);
    const approve = () =>
      call<{ code: string; data: unknown }>("registry.verification.approve", { shelterId: id });

    const missing = await approve();
    expect(missing.status).toBe(422);
    expect(missing.body).toMatchObject({
      code: "VERIFIED_DATA_MISSING",
      data: { missing: ["legal_form"] },
    });

    const version = (await reload(id)).version;
    expect((await update(id, version, { field: "legal_entity", next: LEGAL })).status).toBe(200);
    // No address is asked for since 2026-12-23 (owner): the evidence gaps come straight after.
    expect((await approve()).body).toMatchObject({ code: "EVIDENCE_INSUFFICIENT" });

    const added = await update(id, version + 1, {
      field: "premises",
      next: { kind: "address", address: { ...ADDRESS, cityId } },
    });
    expect(added.status).toBe(200);
    // A street without a point: still the city alone, never a guessed point.
    expect(added.body.publicLocation).toEqual({ precision: "city", cityId, district: null });
    const insufficient = await approve();
    expect(insufficient.body).toMatchObject({
      code: "EVIDENCE_INSUFFICIENT",
      data: {
        gaps: [
          {
            rule: "any_of",
            kinds: ["open_sources_review", "edrpou_registration"],
            minimum: 1,
            provided: 0,
          },
          { rule: "any_of", kinds: ["site_visit", "open_sources_review"], minimum: 1, provided: 0 },
        ],
      },
    });
    expect((await reload(id)).verification.status).toBe("under_review");
  });

  /** Open sources stand in for the call (2026-11-19), and need no address (2026-12-23); never for the form. */
  it("approves a registered NGO on open sources alone once the legal entity is in, with no address", async () => {
    const { id } = await created();
    const evidence = await call("registry.verification.addEvidence", {
      shelterId: id,
      evidence: [OPEN_SOURCES],
    });
    expect(evidence.status).toBe(200);
    const onFile = (await reload(id)).verification.evidence.items;
    expect(onFile).toEqual([expect.objectContaining({ kind: "open_sources_review" })]);
    expect((await call("registry.verification.startReview", { shelterId: id })).status).toBe(200);
    const approve = () =>
      call<{ code: string; data: unknown }>("registry.verification.approve", { shelterId: id });

    expect((await approve()).body).toMatchObject({
      code: "VERIFIED_DATA_MISSING",
      data: { missing: ["legal_form"] },
    });
    const version = (await reload(id)).version;
    expect((await update(id, version, { field: "legal_entity", next: LEGAL })).status).toBe(200);
    expect((await approve()).status).toBe(200);
    const stored = await reload(id);
    expect(stored.verification.status).toBe("verified");
    expect(stored.premises).toEqual({ kind: "not_recorded" });
  });

  it("records an added legal entity with a null previous, and premises over not recorded", async () => {
    const { id } = await created();
    await update(id, 0, { field: "legal_entity", next: LEGAL });
    await update(id, 1, {
      field: "premises",
      next: { kind: "address", address: { ...ADDRESS, cityId } },
    });
    const lines = await history(id);
    expect(
      lines.flatMap((entry) => (entry.kind === "verified_data_changed" ? [entry.change] : [])),
    ).toEqual([expect.objectContaining({ field: "legal_entity", previous: null })]);
    expect(lines.filter((entry) => entry.kind === "premises_changed")).toEqual([
      expect.objectContaining({
        previous: { kind: "not_recorded" },
        next: { kind: "address", address: { ...ADDRESS, cityId, coordinates: null } },
      }),
    ]);
  });

  /**
   * The gate per form (owner, 2026-11-24, D1-D5), through the served procedures: an initiative
   * records an address or foster homes, an organisation an address; foster homes need an
   * initiative, and leaving the initiative form while in foster homes waits for an address.
   */
  describe("an initiative: premises or foster homes", () => {
    const INITIATIVE = { kind: "unregistered_initiative", contactPersonName: "Олена Коваль" };
    const OPEN_SOURCES_ONLY = {
      kind: "open_sources_review",
      registry: null,
      pages: ["https://lapa.example.org/"],
      notes: "Сторінка ведеться з 2023 року.",
      checkedOn: "2026-10-12",
    };
    const REFERENCE = {
      kind: "reference_contact",
      name: "Ветклініка «Айболить»",
      channel: { kind: "phone", e164: "+380501234567" },
      relationship: "veterinary_clinic",
    };
    const underReview = async (evidence: readonly unknown[]) => {
      const { id } = await created();
      if (evidence.length > 0) {
        const added = await call("registry.verification.addEvidence", { shelterId: id, evidence });
        expect(added.status).toBe(200);
      }
      expect((await call("registry.verification.startReview", { shelterId: id })).status).toBe(200);
      const version = (await reload(id)).version;
      expect((await update(id, version, { field: "legal_entity", next: INITIATIVE })).status).toBe(
        200,
      );
      return { id, version: version + 1 };
    };
    const approve = (id: string) =>
      call<{ code: string; data: unknown }>("registry.verification.approve", { shelterId: id });

    it("is approved with no premises recorded since 2026-12-23 (owner)", async () => {
      const { id } = await underReview([OPEN_SOURCES_ONLY]);
      expect((await approve(id)).status).toBe(200);
      expect((await reload(id)).premises).toEqual({ kind: "not_recorded" });
    });

    it("in foster homes on (a′), open sources and a reference: approved, located by the city alone", async () => {
      const { id, version } = await underReview([OPEN_SOURCES_ONLY, REFERENCE]);
      const fostered = await update(id, version, {
        field: "premises",
        next: { kind: "foster_homes" },
      });
      expect(fostered.status).toBe(200);
      expect(fostered.body.premises).toEqual({ kind: "foster_homes" });
      expect(fostered.body.publicLocation).toEqual({ precision: "city", cityId, district: null });
      expect((await approve(id)).status).toBe(200);
      const stored = await reload(id);
      expect(stored.verification.status).toBe("verified");
      expect(stored.premises).toEqual({ kind: "foster_homes" });
    });

    it("in foster homes on a reference alone, with no call or open sources: blocked on the evidence", async () => {
      const { id, version } = await underReview([REFERENCE]);
      await update(id, version, { field: "premises", next: { kind: "foster_homes" } });
      expect((await approve(id)).body).toMatchObject({
        code: "EVIDENCE_INSUFFICIENT",
        data: {
          gaps: [
            {
              rule: "any_of",
              kinds: ["site_visit", "open_sources_review"],
              minimum: 1,
              provided: 0,
            },
          ],
        },
      });
    });

    it("records premises_changed for foster homes, with no address, in both histories", async () => {
      const { id, version } = await underReview([]);
      await update(id, version, { field: "premises", next: { kind: "foster_homes" } });
      const line = (await history(id)).find((entry) => entry.kind === "premises_changed");
      expect(line).toEqual({
        kind: "premises_changed",
        at: NOW,
        moderatorId: OPERATOR,
        previous: { kind: "not_recorded" },
        next: { kind: "foster_homes" },
      });
      const shelterFacing = line === undefined ? null : shelterFacingHistoryOf(line, "Оператор");
      expect(shelterFacing).toEqual({
        kind: "premises_changed",
        at: NOW,
        actor: { kind: "operator", displayName: "Оператор" },
        previous: { kind: "not_recorded" },
        next: { kind: "foster_homes" },
      });
    });

    it("D5: a registered form while in foster homes is PREMISES_NEEDS_ADDRESS, and nothing changes", async () => {
      const { id, version } = await underReview([]);
      await update(id, version, { field: "premises", next: { kind: "foster_homes" } });
      const before = await reload(id);
      const refused = await update(id, version + 1, { field: "legal_entity", next: LEGAL });
      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({ code: "PREMISES_NEEDS_ADDRESS" });
      expect(await reload(id)).toEqual(before);
      // With an address first, the form may change.
      await update(id, version + 1, {
        field: "premises",
        next: { kind: "address", address: { ...ADDRESS, cityId } },
      });
      expect((await update(id, version + 2, { field: "legal_entity", next: LEGAL })).status).toBe(
        200,
      );
    });

    it("refuses foster homes for a registered organisation as a bad request, changing nothing", async () => {
      const { id } = await created();
      await update(id, 0, { field: "legal_entity", next: LEGAL });
      const before = await reload(id);
      const refused = await update(id, 1, { field: "premises", next: { kind: "foster_homes" } });
      expect(refused.status).toBe(400);
      expect(await reload(id)).toEqual(before);
    });

    it("refuses foster homes while no form is picked", async () => {
      const { id } = await created();
      expect(
        (await update(id, 0, { field: "premises", next: { kind: "foster_homes" } })).status,
      ).toBe(400);
    });
  });

  it("allows listing before verification while the legal data and address are missing", async () => {
    const input = { ...minimalInput(), evidence: [VISIT] };
    const result = await call<RegistryShelterView>("registry.shelters.create", input);
    const allowed = await call<RegistryShelterView>("registry.earlyListing.allow", {
      shelterId: result.body.id,
    });
    expect(allowed.status).toBe(200);
    expect((await reload(result.body.id)).earlyListingSince).toEqual(NOW);
  });
});

// ─── verified data and profile ──────────────────────────────────────────────

describe("registry.shelters.updateVerifiedData / updateProfile (S4)", () => {
  it("moves the address and the shelter's animals, nulling a stored point (P0-6), recording it", async () => {
    const s = await shelter();
    expect(s.premises.address.coordinates).not.toBeNull();
    const animal = makeAnimal({ shelterId: s.id });
    await animalRepo(db).insert(animal, cityId as never);
    const { coordinates: _stored, ...street } = s.premises.address;
    const next = { ...street, cityId: otherCityId, coordinates: null };
    const result = await call<RegistryShelterView>("registry.shelters.updateVerifiedData", {
      shelterId: s.id,
      expectedVersion: 0,
      change: {
        field: "premises",
        next: { kind: "address", address: { ...street, cityId: otherCityId } },
      },
    });
    expect(result.status).toBe(200);
    expect(result.body.publicLocation).toEqual({
      precision: "city",
      cityId: otherCityId,
      district: street.district,
    });
    expect(exactAddressOf((await reload(s.id)).premises)?.coordinates).toBeNull();
    expect(result.body.version).toBe(1);
    // The animal at the shelter is now discoverable in the new city.
    const cards = await db.select().from(animals);
    expect(cards.find((row) => row.id === animal.id)?.cityId).toBe(otherCityId);
    expect(await history(s.id)).toEqual([
      expect.objectContaining({
        kind: "premises_changed",
        moderatorId: OPERATOR,
        previous: s.premises,
        next: { kind: "address", address: next },
      }),
    ]);
  });

  it("an initiative at an address (with a point) moving to foster homes keeps no address, point or pin", async () => {
    const s = await shelter({
      legalEntity: { kind: "unregistered_initiative", contactPersonName: "Олена" },
    });
    expect(s.premises.address.coordinates).not.toBeNull();
    expect(s.publicLocation.precision).toBe("fuzzed_address");
    const result = await call<RegistryShelterView>("registry.shelters.updateVerifiedData", {
      shelterId: s.id,
      expectedVersion: 0,
      change: { field: "premises", next: { kind: "foster_homes" } },
    });
    expect(result.status).toBe(200);
    const row = (await db.select().from(shelters)).find((r) => r.id === s.id);
    expect(row?.publicLocation).toEqual({ precision: "city", cityId, district: null });
    expect([row?.premises, row?.exactAddress, row?.exactLat, row?.exactLng]).toEqual([
      "foster_homes",
      null,
      null,
      null,
    ]);
  });

  it("answers an address in an unknown city as a bad request, changing nothing", async () => {
    const s = await shelter();
    const result = await call("registry.shelters.updateVerifiedData", {
      shelterId: s.id,
      expectedVersion: 0,
      change: {
        field: "premises",
        next: { kind: "address", address: { ...s.premises.address, cityId: crypto.randomUUID() } },
      },
    });
    expect(result.status).toBe(400);
    expect((await reload(s.id)).premises).toEqual(s.premises);
  });

  it("refuses an address in a retired settlement as a bad request, changing nothing", async () => {
    const s = await shelter();
    // Every city is retired, which is fine here: only the target's state is read.
    await db.update(cities).set({ retiredInEdition: "2026-01" });
    const result = await call("registry.shelters.updateVerifiedData", {
      shelterId: s.id,
      expectedVersion: 0,
      change: {
        field: "premises",
        next: { kind: "address", address: { ...s.premises.address, cityId: otherCityId } },
      },
    });
    expect(result.status).toBe(400);
    expect((await reload(s.id)).premises).toEqual(s.premises);
  });

  it("replaces the legal entity and records a verified_data_changed line, leaving the status", async () => {
    const s = await shelter();
    const next = {
      kind: "registered_ngo",
      legalName: "ГО «Хвостатий тест»",
      edrpou: "12345678",
      registeredAt: new Date("2020-05-01T00:00:00.000Z"),
    };
    const result = await call<RegistryShelterView>("registry.shelters.updateVerifiedData", {
      shelterId: s.id,
      expectedVersion: 0,
      change: { field: "legal_entity", next },
    });
    expect(result.status).toBe(200);
    expect(result.body.version).toBe(1);
    const stored = await reload(s.id);
    expect(stored.legalEntity).toEqual(next);
    expect(stored.verification.status).toBe(s.verification.status);
    expect(await history(s.id)).toEqual([
      expect.objectContaining({
        kind: "verified_data_changed",
        moderatorId: OPERATOR,
        change: { field: "legal_entity", previous: s.legalEntity, next },
      }),
    ]);
  });

  it("refuses a stale version with CONFLICT and changes nothing", async () => {
    const s = await shelter();
    const result = await call("registry.shelters.updateVerifiedData", {
      shelterId: s.id,
      expectedVersion: 5,
      change: { field: "legal_entity", next: { ...s.legalEntity, legalName: "Інша" } },
    });
    expect(result.status).toBe(409);
    expect((await reload(s.id)).legalEntity).toEqual(s.legalEntity);
    expect(await history(s.id)).toEqual([]);
  });

  it("records one line per changed profile field with the operator as actor, and nothing for an unchanged one", async () => {
    const s = await shelter();
    const contact = { primary: { kind: "telegram", handle: "lapa_help" }, additional: [] };
    const result = await call<RegistryShelterView>("registry.shelters.updateProfile", {
      shelterId: s.id,
      expectedVersion: 0,
      contact,
      description: s.description,
    });
    expect(result.status).toBe(200);
    const kinds = (await history(s.id)).map((entry) => entry.kind).sort();
    expect(kinds).toEqual(["contact_changed"]);
    for (const entry of await history(s.id)) {
      expect(entry).toMatchObject({ actor: { kind: "moderator", moderatorId: OPERATOR } });
    }
  });

  /** RG-Q8: the operator's writes reach the shelter's own history, actor shown by display name. */
  it("shows the operator's edit in the shelter's own history under the operator's name", async () => {
    const s = await shelter();
    await call("registry.shelters.updateProfile", {
      shelterId: s.id,
      expectedVersion: 0,
      description: { uk: "Новий опис", en: null },
    });
    const asAdmin: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
      shelterId: s.id,
    };
    const seen = await call<{ items: { actor: unknown; kind: string }[] }>(
      "shelter.history.list",
      { cursor: null, limit: 10 },
      { principal: asAdmin },
    );
    expect(seen.body.items).toEqual([
      expect.objectContaining({
        kind: "description_changed",
        actor: { kind: "operator", displayName: "Олексій" },
      }),
    ]);
  });
});

// ─── the rename (R-UI 4) ────────────────────────────────────────────────────

const ALLOWS = { check: async () => true };
const UNSPENT = { adopterMints: ALLOWS, newShelterReveals: ALLOWS };

/**
 * A public procedure through the adopter API's own router, as a browser
 * reaches it; `adopterId` stands for a session an adopter already holds.
 */
async function publicCall<T>(
  path: string,
  input: unknown,
  opts: { adopterId?: AdopterId } = {},
): Promise<{ status: number; body: T }> {
  const result = await new RPCHandler(publicRouter).handle(
    new Request(`http://localhost/api/rpc/${path.replaceAll(".", "/")}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(toRpcBody(input)),
    }),
    {
      prefix: "/api/rpc",
      context: {
        db,
        adopterId: opts.adopterId ?? null,
        tokenHash: null,
        now: NOW,
        // The per-IP budgets (audit F1) aren't what this file tests.
        caller: { kind: "http", ipKey: "ip:registry-test", budgets: UNSPENT },
        setCookies: [],
      },
    },
  );
  if (!result.matched) throw new Error(`No public procedure at ${path}`);
  return {
    status: result.response.status,
    body: fromRpcBody(JSON.parse(await result.response.text())) as T,
  };
}

describe("registry.shelters.updateProfile: the rename (R-UI 4)", () => {
  const rename = (shelterId: string, displayName: unknown, expectedVersion = 0) =>
    call<RegistryShelterView>("registry.shelters.updateProfile", {
      shelterId,
      expectedVersion,
      displayName,
    });

  it("renames, records one line with both names and the operator, and answers the renamed record", async () => {
    const s = await shelter({ displayName: "Лапа" });
    const result = await rename(s.id, "Притулок «Лапа допомоги»");
    expect(result.status).toBe(200);
    expect(result.body.displayName).toBe("Притулок «Лапа допомоги»");
    expect(result.body.version).toBe(1);
    expect((await reload(s.id)).displayName).toBe("Притулок «Лапа допомоги»");
    expect(await history(s.id)).toEqual([
      {
        kind: "display_name_changed",
        at: NOW,
        actor: { kind: "moderator", moderatorId: OPERATOR },
        from: "Лапа",
        to: "Притулок «Лапа допомоги»",
      },
    ]);
  });

  it("stores and records the name trimmed", async () => {
    const s = await shelter({ displayName: "Лапа" });
    expect((await rename(s.id, "  Лапа допомоги \n")).status).toBe(200);
    expect((await reload(s.id)).displayName).toBe("Лапа допомоги");
    expect(await history(s.id)).toEqual([
      expect.objectContaining({ kind: "display_name_changed", from: "Лапа", to: "Лапа допомоги" }),
    ]);
  });

  it("a rename to the same name, with spaces around it or not, writes nothing and records nothing", async () => {
    const s = await shelter({ displayName: "Лапа допомоги" });
    for (const same of ["Лапа допомоги", "  Лапа допомоги  "]) {
      const result = await rename(s.id, same);
      expect(result.status, same).toBe(200);
      expect(result.body.version, same).toBe(0);
    }
    const after = await reload(s.id);
    expect(after.version).toBe(0);
    expect(after.lastUpdatedAt).toEqual(s.lastUpdatedAt);
    expect(await history(s.id)).toEqual([]);
  });

  it("refuses a blank, empty or non-text name by create's own rule, changing nothing", async () => {
    const s = await shelter({ displayName: "Лапа" });
    for (const bad of ["", "   ", "\t\n", 42, null]) {
      expect((await rename(s.id, bad)).status, JSON.stringify(bad)).toBe(400);
      // S2 refuses the same name: one rule for both.
      expect(
        (await call("registry.shelters.create", { ...createInput(), displayName: bad })).status,
        `create ${JSON.stringify(bad)}`,
      ).toBe(400);
    }
    expect((await reload(s.id)).displayName).toBe("Лапа");
    expect(await history(s.id)).toEqual([]);
  });

  it("refuses a stale version with CONFLICT, renaming nothing", async () => {
    const s = await shelter({ displayName: "Лапа" });
    expect((await rename(s.id, "Перша", 0)).status).toBe(200);
    // A second S4 tab, read before the first rename landed.
    expect((await rename(s.id, "Друга", 0)).status).toBe(409);
    expect((await reload(s.id)).displayName).toBe("Перша");
    expect((await history(s.id)).map((entry) => entry.kind)).toEqual(["display_name_changed"]);
  });

  it("an unknown shelter is NOT_FOUND", async () => {
    expect((await rename(crypto.randomUUID(), "Лапа")).status).toBe(404);
  });

  it("renames alongside another field as two lines, one version bump", async () => {
    const s = await shelter({ displayName: "Лапа" });
    const result = await call<RegistryShelterView>("registry.shelters.updateProfile", {
      shelterId: s.id,
      expectedVersion: 0,
      displayName: "Лапа допомоги",
      description: { uk: "Новий опис", en: null },
    });
    expect(result.body.version).toBe(1);
    expect((await history(s.id)).map((entry) => entry.kind).sort()).toEqual([
      "description_changed",
      "display_name_changed",
    ]);
  });

  it("the new name reaches the public views: the shelter's page and an animal's card", async () => {
    const s = await shelter({ displayName: "Лапа" });
    const animal = makeAnimal({ shelterId: s.id });
    await animalRepo(db).insert(animal, cityId as never);
    expect((await rename(s.id, "Лапа допомоги")).status).toBe(200);

    const page = await publicCall<{ displayName: string }>("shelters.byId", { shelterId: s.id });
    expect(page.status).toBe(200);
    expect(page.body.displayName).toBe("Лапа допомоги");
    const card = await publicCall<{ animal: { shelter: { displayName: string } } }>(
      "animals.byId",
      { animalId: animal.id },
    );
    expect(card.status).toBe(200);
    expect(card.body.animal.shelter.displayName).toBe("Лапа допомоги");
  });

  /**
   * RUI4-F1, through the operator's own rename: a repeat reveal names the
   * shelter as it is now, beside its current contacts (K4-B4), where it used
   * to show the first reveal's name. And the twin of commitment #2: nothing
   * the shelter reads moves with an adopter's reveals, before the rename or
   * after it (the reveal path reads the shelter, it never writes to it).
   */
  it("a repeat reveal names the shelter by its new name, and nothing the shelter reads varies with reveals", async () => {
    vi.stubEnv("CURSOR_HMAC_SECRET", "registry-test-cursor-secret");
    try {
      const s = await shelter({ displayName: "Лапа" });
      const animal = makeAnimal({ shelterId: s.id });
      await animalRepo(db).insert(animal, cityId as never);
      const adopter = makeAdopter();
      await adopterRepo(db).insert(adopter);
      const asAdopter = { adopterId: adopter.id };
      const asAdmin: KabinetPrincipal = {
        kind: "shelter_admin",
        shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
        shelterId: s.id,
      };
      const shelterReads = async () =>
        Promise.all(
          (
            [
              ["shelter.profile.get", {}],
              ["shelter.history.list", { cursor: null, limit: 50 }],
              ["shelter.animals.list", { filter: { kind: "all" }, cursor: null, limit: 50 }],
              ["shelter.animals.byId", { animalId: animal.id }],
            ] as const
          ).map(async ([path, input]) => {
            const read = await call(path, input, { principal: asAdmin });
            expect(read.status, path).toBe(200);
            return [path, read.body] as const;
          }),
        );

      const beforeAnyReveal = await shelterReads();
      const first = await publicCall<{ shelterContact: unknown }>(
        "animals.reveal",
        { animalId: animal.id },
        asAdopter,
      );
      expect(first.status).toBe(200);
      expect(first.body.shelterContact).toEqual({
        source: "current",
        displayName: "Лапа",
        contact: s.contact,
      });
      expect(await shelterReads()).toEqual(beforeAnyReveal);

      expect((await rename(s.id, "Лапа допомоги")).status).toBe(200);
      const afterRename = await shelterReads();

      const again = await publicCall<{ shelterContact: unknown }>(
        "animals.reveal",
        { animalId: animal.id },
        asAdopter,
      );
      expect(again.status).toBe(200);
      expect(again.body.shelterContact).toEqual({
        source: "current",
        displayName: "Лапа допомоги",
        contact: s.contact,
      });
      const mine = await publicCall<{ items: { shelterContact: unknown }[] }>(
        "reveals.listMine",
        { cursor: null, limit: 20 },
        asAdopter,
      );
      expect(mine.status).toBe(200);
      expect(mine.body.items.map((item) => item.shelterContact)).toEqual([
        { source: "current", displayName: "Лапа допомоги", contact: s.contact },
      ]);
      expect(await shelterReads()).toEqual(afterRename);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  /** RG-Q8: the shelter reads the rename in its own history, the operator by display name. */
  it("shows the rename in the shelter's own history under the operator's name, with no id", async () => {
    const s = await shelter({ displayName: "Лапа" });
    await rename(s.id, "Лапа допомоги");
    const asAdmin: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
      shelterId: s.id,
    };
    const seen = await call<{ items: unknown[] }>(
      "shelter.history.list",
      { cursor: null, limit: 10 },
      { principal: asAdmin },
    );
    expect(seen.body.items).toEqual([
      {
        kind: "display_name_changed",
        at: NOW,
        actor: { kind: "operator", displayName: "Олексій" },
        from: "Лапа",
        to: "Лапа допомоги",
      },
    ]);
  });

  /** What S4 reads back (`registry.history.list`) renders as his composed line, the operator as «ви». */
  it("the line S4 reads back renders «Назва притулку: «{from}» → «{to}»»", async () => {
    const s = await shelter({ displayName: "Лапа" });
    await rename(s.id, "Лапа допомоги");
    const read = await call<{ items: ShelterHistoryEntry[] }>("registry.history.list", {
      shelterId: s.id,
      cursor: null,
      limit: 10,
    });
    expect(read.status).toBe(200);
    expect(
      read.body.items.map((entry) =>
        historyLineText(historyLineOf(entry, { me: OPERATOR as ModeratorId, admins: [] })),
      ),
    ).toEqual(["Назва притулку: «Лапа» → «Лапа допомоги» · ви"]);
  });

  it("a shelter admin can't rename their own shelter (registry only)", async () => {
    const s = await shelter({ displayName: "Лапа" });
    const asAdmin: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
      shelterId: s.id,
    };
    const refused = await call(
      "registry.shelters.updateProfile",
      { shelterId: s.id, expectedVersion: 0, displayName: "Інша назва" },
      { principal: asAdmin },
    );
    expect(refused.status).toBe(403);
    expect((await reload(s.id)).displayName).toBe("Лапа");
    expect(await history(s.id)).toEqual([]);
  });
});

// ─── the display name's cap (RUI4-F2) ───────────────────────────────────────

/**
 * His answer, verbatim: "RUI4-F2: 100-char cap approved. Input-side only (create + rename forms
 * and their procedures); reads must never fail on an existing longer name."
 */
describe("the display name's 100-character cap: input only (RUI4-F2)", () => {
  it("create and rename refuse 101 characters with the refusal the forms recognise, writing nothing", async () => {
    const s = await shelter({ displayName: "Лапа" });
    const over = "а".repeat(101);
    const renamed = await call("registry.shelters.updateProfile", {
      shelterId: s.id,
      expectedVersion: 0,
      displayName: over,
    });
    expect(renamed.status).toBe(400);
    expect(refusedForNameLength(renamed.body)).toBe(true);
    const created = await call("registry.shelters.create", { ...createInput(), displayName: over });
    expect(created.status).toBe(400);
    expect(refusedForNameLength(created.body)).toBe(true);
    expect((await reload(s.id)).displayName).toBe("Лапа");
    expect(await history(s.id)).toEqual([]);
  });

  it("100 characters, with spaces around them, are taken at create and at rename", async () => {
    const s = await shelter({ displayName: "Лапа" });
    const name = "а".repeat(100);
    const renamed = await call<RegistryShelterView>("registry.shelters.updateProfile", {
      shelterId: s.id,
      expectedVersion: 0,
      displayName: ` ${name}  `,
    });
    expect(renamed.status).toBe(200);
    expect((await reload(s.id)).displayName).toBe(name);
    const created = await call<{ displayName: string }>("registry.shelters.create", {
      ...createInput(),
      displayName: `  ${name} `,
    });
    expect(created.status).toBe(200);
    expect(created.body.displayName).toBe(name);
  });

  it("another refused input is not read as the name's length", async () => {
    const s = await shelter({ displayName: "Лапа" });
    const blank = await call("registry.shelters.updateProfile", {
      shelterId: s.id,
      expectedVersion: 0,
      displayName: "   ",
    });
    expect(blank.status).toBe(400);
    expect(refusedForNameLength(blank.body)).toBe(false);
  });

  it("a name saved longer before the cap is still served everywhere, and the rest of the profile still saves", async () => {
    const longer = "а".repeat(150);
    const s = await shelter({ displayName: longer });
    const animal = makeAnimal({ shelterId: s.id });
    await animalRepo(db).insert(animal, cityId as never);

    const record = await call<RegistryShelterView>("registry.shelters.byId", { shelterId: s.id });
    expect(record.status).toBe(200);
    expect(record.body.displayName).toBe(longer);
    const list = await call<{ items: { displayName: string }[] }>("registry.shelters.list", {
      search: null,
      status: null,
      cursor: null,
      limit: 50,
    });
    expect(list.status).toBe(200);
    expect(list.body.items.map((row) => row.displayName)).toContain(longer);
    const page = await publicCall<{ displayName: string }>("shelters.byId", { shelterId: s.id });
    expect(page.status).toBe(200);
    expect(page.body.displayName).toBe(longer);
    const card = await publicCall<{ animal: { shelter: { displayName: string } } }>(
      "animals.byId",
      { animalId: animal.id },
    );
    expect(card.status).toBe(200);
    expect(card.body.animal.shelter.displayName).toBe(longer);

    const described = await call<RegistryShelterView>("registry.shelters.updateProfile", {
      shelterId: s.id,
      expectedVersion: 0,
      description: { uk: "Новий опис", en: null },
    });
    expect(described.status).toBe(200);
    expect(described.body.displayName).toBe(longer);
  });
});

// ─── verification ───────────────────────────────────────────────────────────

describe("registry.verification.*", () => {
  it("runs pending → under_review → verified when the evidence meets the policy", async () => {
    const created = await call<RegistryShelterView>("registry.shelters.create", createInput());
    const id = created.body.id;
    expect((await call("registry.verification.startReview", { shelterId: id })).status).toBe(200);
    const approved = await call<RegistryShelterView>("registry.verification.approve", {
      shelterId: id,
    });
    expect(approved.status).toBe(200);
    expect(approved.body.verification).toMatchObject({ status: "verified", verifiedBy: OPERATOR });
  });

  it("refuses approval with the evidence gaps as data", async () => {
    const s = await shelter({ verification: STATES.under_review });
    const refused = await call<{ data: { gaps: unknown[] } }>("registry.verification.approve", {
      shelterId: s.id,
    });
    expect(refused.status).toBe(422);
    expect(refused.body.data.gaps).toEqual([
      {
        rule: "any_of",
        kinds: ["open_sources_review", "edrpou_registration"],
        minimum: 1,
        provided: 0,
      },
      { rule: "any_of", kinds: ["site_visit", "open_sources_review"], minimum: 1, provided: 0 },
    ]);
    expect((await reload(s.id)).verification.status).toBe("under_review");
  });

  it("answers an illegal move with ILLEGAL_TRANSITION and records nothing", async () => {
    const s = await shelter({ verification: STATES.verified });
    const refused = await call<{ data: unknown }>("registry.verification.startReview", {
      shelterId: s.id,
    });
    expect(refused.status).toBe(409);
    expect(refused.body.data).toEqual({
      machine: "verification",
      from: "verified",
      event: "start_review",
    });
    expect(await history(s.id)).toEqual([]);
  });

  it("suspends with the reason and reinstates to the interrupted state", async () => {
    const s = await shelter({ verification: STATES.verified });
    const suspended = await call<RegistryShelterView>("registry.verification.suspend", {
      shelterId: s.id,
      reason: { code: "complaint_upheld", note: "Перевіряю скаргу" },
    });
    expect(suspended.status).toBe(200);
    expect(suspended.body.verification).toMatchObject({
      status: "suspended",
      priorState: { status: "verified" },
    });
    const reinstated = await call<RegistryShelterView>("registry.verification.reinstate", {
      shelterId: s.id,
    });
    expect(reinstated.body.verification.status).toBe("verified");
  });

  /** Self-registration: an application, or a refused one, is decided in the «Заявки» block only. */
  it("S4's moves can't decide an application or resubmit a refused one", async () => {
    const applied = await shelter({
      verification: { status: "application", appliedAt: NOW, evidence },
    });
    const rejectedApplication = await call<{ data: unknown }>("registry.verification.reject", {
      shelterId: applied.id,
      reason: { code: "spam", note: "Не притулок" },
    });
    expect(rejectedApplication.status).toBe(409);
    expect(rejectedApplication.body.data).toEqual({
      machine: "verification",
      from: "application",
      event: "reject",
    });

    const refused = await shelter({
      verification: {
        status: "rejected",
        rejectedAt: NOW,
        rejectedBy: OPERATOR as ModeratorId,
        reason: { code: "not_animal_welfare", note: null },
        stage: "application",
        evidence,
      },
    });
    const resubmitted = await call<{ data: unknown }>("registry.verification.resubmit", {
      shelterId: refused.id,
      evidence: createInput().evidence,
    });
    expect(resubmitted.status).toBe(409);
    expect((await shelterRepo(db).findById(applied.id))?.verification.status).toBe("application");
    expect((await shelterRepo(db).findById(refused.id))?.verification.status).toBe("rejected");
  });

  it("rejects with a required note, and resubmits amended evidence back to pending", async () => {
    const s = await shelter({ verification: STATES.under_review });
    expect(
      (
        await call("registry.verification.reject", {
          shelterId: s.id,
          reason: { code: "spam", note: "  " },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call("registry.verification.reject", {
          shelterId: s.id,
          reason: { code: "spam", note: "Немає документів" },
        })
      ).status,
    ).toBe(200);
    const resubmitted = await call<RegistryShelterView>("registry.verification.resubmit", {
      shelterId: s.id,
      evidence: createInput().evidence,
    });
    expect(resubmitted.status).toBe(200);
    expect(resubmitted.body.verification.status).toBe("pending");
    const withDocument = await call<{ data: unknown }>("registry.verification.resubmit", {
      shelterId: s.id,
      evidence: [{ kind: "supporting_document", labelUk: "Статут", documentKey: "x.pdf" }],
    });
    expect(withDocument.body.data).toEqual({ reason: "document_not_supported_yet" });
  });
});

/**
 * Resubmit replaces the evidence list whole, and its input can't carry a
 * document (RG-Q5) or who made a visit. Both come back from the record on
 * file (his round-2b answer 1, verbatim: "The server carries existing
 * supporting-document items over on resubmit. No data loss, no new copy. Add
 * a test."; AW-R3-11 for the visit). The rule itself is unit-tested in
 * `handlers/evidence-on-file.test.ts`.
 */
describe("registry.verification.resubmit keeps what its input can't carry", () => {
  /** Who made the visit: another operator, never OPERATOR, who resubmits. */
  const RECORDER = "0ec0ec0e-0000-4000-8000-000000000099" as ModeratorId;
  const REFERENCE = {
    kind: "reference_contact",
    name: "Ветклініка «Айболить»",
    channel: { kind: "phone", e164: "+380505552108" },
    relationship: "veterinary_clinic",
  } as const;
  const VISIT = {
    kind: "site_visit",
    visitedAt: new Date("2026-10-05T00:00:00.000Z"),
    visitedBy: RECORDER,
    notes: "Був на місці",
  } as const;
  const DOCUMENT = {
    kind: "supporting_document",
    label: { uk: "Статут", en: null },
    documentKey: "evidence/abc-statut.pdf",
  } as const;

  /**
   * Rejected, as a script-onboarded shelter would be: the record holds the
   * document, and no history entry does (inserted with none, as
   * `shelter_created` holds no evidence).
   */
  const rejectedWithDocument = () =>
    shelter({
      verification: {
        status: "rejected",
        rejectedAt: NOW,
        rejectedBy: OPERATOR as ModeratorId,
        reason: { code: "spam", note: "Немає документів" },
        stage: "verification",
        evidence: { items: [REFERENCE, DOCUMENT, VISIT], submittedAt: new Date("2026-10-04") },
      },
    });

  /** What S4's resubmit sends with no edits: every card the prefill made, the document has none. */
  const UNEDITED = [
    {
      kind: "reference_contact",
      name: "Ветклініка «Айболить»",
      channel: { kind: "phone", e164: "+380505552108" },
      relationship: "veterinary_clinic",
    },
    { kind: "site_visit", visitedOn: "2026-10-05", notes: "Був на місці" },
  ];

  it("with no edits, keeps the document with its key, and the visit with who made it", async () => {
    const s = await rejectedWithDocument();
    const resubmitted = await call<RegistryShelterView>("registry.verification.resubmit", {
      shelterId: s.id,
      evidence: UNEDITED,
    });
    expect(resubmitted.status).toBe(200);
    const kept = [
      REFERENCE,
      { ...VISIT, visitedBy: "0ec0ec0e-0000-4000-8000-000000000099" },
      {
        kind: "supporting_document",
        label: { uk: "Статут", en: null },
        documentKey: "evidence/abc-statut.pdf",
      },
    ];
    expect(resubmitted.body.verification).toEqual({
      status: "pending",
      submittedAt: NOW,
      evidence: { items: kept, submittedAt: NOW },
    });
    expect((await reload(s.id)).verification.evidence.items).toEqual(kept);
  });

  it("with edits, applies them, and keeps the document; a changed visit is the resubmitter's", async () => {
    const s = await rejectedWithDocument();
    const resubmitted = await call<RegistryShelterView>("registry.verification.resubmit", {
      shelterId: s.id,
      evidence: [
        { ...UNEDITED[0], name: "Ветклініка «Айболить», д-р Шевчук" },
        { kind: "site_visit", visitedOn: "2026-10-05", notes: "Був на місці, 18 собак" },
      ],
    });
    expect(resubmitted.status).toBe(200);
    expect((await reload(s.id)).verification.evidence.items).toEqual([
      { ...REFERENCE, name: "Ветклініка «Айболить», д-р Шевчук" },
      { ...VISIT, visitedBy: OPERATOR, notes: "Був на місці, 18 собак" },
      DOCUMENT,
    ]);
  });

  it("records the whole resulting list in the history entry, carried items included", async () => {
    const s = await rejectedWithDocument();
    await call("registry.verification.resubmit", { shelterId: s.id, evidence: UNEDITED });
    expect(await history(s.id)).toEqual([
      {
        kind: "verification",
        event: {
          type: "resubmit",
          at: NOW,
          actor: { kind: "moderator", moderatorId: OPERATOR },
          evidence: { items: [REFERENCE, VISIT, DOCUMENT], submittedAt: NOW },
        },
        from: "rejected",
        to: "pending",
      },
    ]);
  });
});

/**
 * Owner, 2026-11-24, verbatim: "#573 D3: (a), age counted when the record is made." A record's
 * months are checked when it is recorded or edited, never again against a later `now`. The rule
 * is unit-tested in the domain's `ongoing-work.test.ts`; here, what resubmit and approval do.
 */
describe("registry.verification.resubmit: an ongoing-work record's age counts when it is made", () => {
  const RECORDER = "0ec0ec0e-0000-4000-8000-000000000099" as ModeratorId;
  const INITIATIVE = {
    kind: "unregistered_initiative",
    contactPersonName: "Олена Коваль",
  } as const;
  const VISIT = {
    kind: "site_visit",
    visitedAt: new Date("2025-09-14T00:00:00.000Z"),
    visitedBy: RECORDER,
    notes: "Відеодзвінок",
  } as const;
  const DOCUMENTS = [
    { kind: "vet_receipt", month: "2025-08", issuer: "Ветклініка «Айболить»" },
    { kind: "food_purchase", month: "2025-09", issuer: "Зоомагазин «Лапа»" },
  ] as const;
  /** Made 13 months before NOW, when its months were 0 and 1 back; by NOW they are 13 and 14. */
  const RECORD = {
    kind: "ongoing_work_record",
    documents: DOCUMENTS,
    notes: "Чеки показали в месенджері",
    checkedAt: new Date("2025-09-15T10:00:00.000Z"),
    checkedBy: RECORDER,
  } as const;
  const SENT_VISIT = { kind: "site_visit", visitedOn: "2025-09-14", notes: "Відеодзвінок" };
  const SENT_RECORD = {
    kind: "ongoing_work_record",
    documents: DOCUMENTS,
    notes: "Чеки показали в месенджері",
  };

  const rejectedInitiative = (items: readonly unknown[]) =>
    shelter({
      legalEntity: INITIATIVE,
      verification: {
        status: "rejected",
        rejectedAt: NOW,
        rejectedBy: OPERATOR as ModeratorId,
        reason: { code: "spam", note: "Бракує відеодзвінка" },
        stage: "verification",
        evidence: { items: items as never, submittedAt: new Date("2025-09-15T10:00:00.000Z") },
      },
    });
  const resubmit = (shelterId: string, evidence: readonly unknown[]) =>
    call<{ data: unknown } & RegistryShelterView>("registry.verification.resubmit", {
      shelterId,
      evidence,
    });

  it("an unchanged record from 13 months ago survives the resubmit and the approval", async () => {
    const s = await rejectedInitiative([VISIT, RECORD]);
    const resubmitted = await resubmit(s.id, [SENT_VISIT, SENT_RECORD]);
    expect(resubmitted.status).toBe(200);
    expect((await reload(s.id)).verification.evidence.items).toEqual([VISIT, RECORD]);
    expect((await call("registry.verification.startReview", { shelterId: s.id })).status).toBe(200);
    const approved = await call<RegistryShelterView>("registry.verification.approve", {
      shelterId: s.id,
    });
    expect(approved.status).toBe(200);
    expect((await reload(s.id)).verification).toMatchObject({
      status: "verified",
      evidence: { items: [VISIT, RECORD] },
    });
  });

  it("a newly added record that old is refused, and nothing is written", async () => {
    const s = await rejectedInitiative([VISIT]);
    const refused = await resubmit(s.id, [SENT_VISIT, SENT_RECORD]);
    expect(refused.status).toBe(422);
    expect(refused.body.data).toEqual({ reason: "ongoing_work_month_too_old" });
    expect((await reload(s.id)).verification.status).toBe("rejected");
    expect(await history(s.id)).toEqual([]);
  });

  it("an edited record is checked again: refused with those months, taken with recent ones", async () => {
    const s = await rejectedInitiative([VISIT, RECORD]);
    const notesEdited = await resubmit(s.id, [
      SENT_VISIT,
      { ...SENT_RECORD, notes: "Чеки і виписка з рахунку" },
    ]);
    expect(notesEdited.status).toBe(422);
    expect(notesEdited.body.data).toEqual({ reason: "ongoing_work_month_too_old" });
    expect((await reload(s.id)).verification.status).toBe("rejected");

    const recent = [
      { kind: "vet_receipt", month: "2026-09", issuer: "Ветклініка «Айболить»" },
      { kind: "food_purchase", month: "2026-10", issuer: "Зоомагазин «Лапа»" },
    ];
    const monthsEdited = await resubmit(s.id, [SENT_VISIT, { ...SENT_RECORD, documents: recent }]);
    expect(monthsEdited.status).toBe(200);
    expect((await reload(s.id)).verification.evidence.items).toEqual([
      VISIT,
      { ...RECORD, documents: recent, checkedAt: NOW, checkedBy: OPERATOR },
    ]);
  });
});

/**
 * Adding evidence while pending / under_review. "Duplicate" = same kind and
 * same key field (EDRPOU code; reference contact channel; visit date; bank
 * holder name), notes and other free text ignored. The rule and its near
 * misses are unit-tested in `evidence-add.test.ts`; here, what the served
 * procedure does with it.
 */
describe("registry.verification.addEvidence", () => {
  const REF = (e164: string) => ({
    kind: "reference_contact",
    name: "Ветклініка",
    channel: { kind: "phone", e164 },
    relationship: "veterinary_clinic",
  });
  const VISIT_ON = (visitedOn: string, notes = "Був на місці") => ({
    kind: "site_visit",
    visitedOn,
    notes,
  });
  const EDRPOU = { kind: "edrpou_registration", edrpou: "12345678", registeredName: "ГО Лапа" };
  const BANK = { kind: "bank_account_holder", holderName: "ГО Лапа" };
  const add = (shelterId: string, evidence: unknown[]) =>
    call<RegistryShelterView & { data?: unknown }>("registry.verification.addEvidence", {
      shelterId,
      evidence,
    });
  const kindsOn = async (id: string) =>
    (await reload(id)).verification.evidence.items.map((i) => i.kind);
  const refs = (from: number, n: number) =>
    Array.from({ length: n }, (_, i) => REF(`+38050${String(from + i).padStart(7, "0")}`));

  it.each(["pending", "under_review"] as const)(
    "appends in %s: one write, one kinds-only history entry, no status change",
    async (status) => {
      const s = await shelter({ verification: STATES[status] });
      const added = await add(s.id, [EDRPOU, REF("+380501112233"), VISIT_ON("2026-10-12")]);
      expect(added.status).toBe(200);
      expect(added.body.verification.status).toBe(status);
      const after = await reload(s.id);
      expect(after.verification).toMatchObject({ status });
      expect(await kindsOn(s.id)).toEqual([
        "edrpou_registration",
        "reference_contact",
        "site_visit",
      ]);
      // A visit is attributed to the operator who recorded it.
      expect(after.verification.evidence.items[2]).toMatchObject({ visitedBy: OPERATOR });
      const entries = await history(s.id);
      expect(entries).toEqual([
        {
          kind: "evidence_added",
          at: NOW,
          moderatorId: OPERATOR,
          items: [
            { kind: "edrpou_registration" },
            { kind: "reference_contact" },
            { kind: "site_visit" },
          ],
          statusAt: status,
        },
      ]);
      // Contents never reach the append-only log.
      expect(JSON.stringify(entries)).not.toContain("+380501112233");
      expect(JSON.stringify(entries)).not.toContain("ГО Лапа");
    },
  );

  it("is idempotent: a repeat, or the same date with other notes, adds nothing and writes nothing", async () => {
    const s = await shelter({ verification: STATES.pending });
    await add(s.id, [VISIT_ON("2026-10-12")]);
    expect((await add(s.id, [VISIT_ON("2026-10-12")])).status).toBe(200);
    expect((await add(s.id, [VISIT_ON("2026-10-12", "Зовсім інше")])).status).toBe(200);
    expect(await kindsOn(s.id)).toEqual(["site_visit"]);
    expect(await history(s.id)).toHaveLength(1);
    // Near misses are new: another date with the same notes.
    await add(s.id, [VISIT_ON("2026-10-11")]);
    expect(await kindsOn(s.id)).toEqual(["site_visit", "site_visit"]);
    expect(await history(s.id)).toHaveLength(2);
  });

  it.each(["verified", "rejected"] as const)(
    "refuses EVIDENCE_NOT_EDITABLE in %s and records nothing",
    async (status) => {
      const verification: ShelterVerification =
        status === "verified"
          ? STATES.verified
          : {
              status: "rejected",
              rejectedAt: NOW,
              rejectedBy: OPERATOR as ModeratorId,
              reason: { code: "spam", note: "Ні" },
              stage: "verification",
              evidence,
            };
      const s = await shelter({ verification });
      const refused = await add(s.id, [EDRPOU]);
      expect(refused.status).toBe(409);
      expect(refused.body.data).toEqual({ from: status });
      expect(await kindsOn(s.id)).toEqual([]);
      expect(await history(s.id)).toEqual([]);
    },
  );

  it("refuses a future visit and any document as INVALID_EVIDENCE", async () => {
    const s = await shelter({ verification: STATES.pending });
    expect((await add(s.id, [VISIT_ON("2026-10-14")])).body.data).toEqual({
      reason: "site_visit_in_future",
    });
    expect(
      (await add(s.id, [{ kind: "supporting_document", labelUk: "Статут", documentKey: "x.pdf" }]))
        .body.data,
    ).toEqual({ reason: "document_not_supported_yet" });
    expect(await history(s.id)).toEqual([]);
  });

  it("caps one call at 10 items and the list on file at 30, with EVIDENCE_LIMIT_REACHED", async () => {
    const s = await shelter({ verification: STATES.pending });
    expect((await add(s.id, refs(0, 11))).status).toBe(400);
    expect((await add(s.id, [])).status).toBe(400);
    for (const from of [0, 10, 20]) expect((await add(s.id, refs(from, 10))).status).toBe(200);
    expect(await kindsOn(s.id)).toHaveLength(30);
    const over = await add(s.id, [EDRPOU]);
    expect(over.status).toBe(422);
    expect(over.body.data).toEqual({ limit: 30 });
    // Only new items count: a repeat at the limit is not an error.
    expect((await add(s.id, refs(0, 1))).status).toBe(200);
    expect(await kindsOn(s.id)).toHaveLength(30);
    expect(await history(s.id)).toHaveLength(3);
  });

  describe("an initiative's ongoing-work record (owner, 2026-11-24)", () => {
    const RECORD = (months: readonly string[], notes = "Чеки надіслали в месенджері") => ({
      kind: "ongoing_work_record",
      documents: months.map((month) => ({
        kind: "vet_receipt",
        month,
        issuer: "Ветклініка «Айболить»",
      })),
      notes,
    });
    const asAdminOf = (shelterId: string): KabinetPrincipal => ({
      kind: "shelter_admin",
      shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
      shelterId: shelterId as never,
    });

    it("the operator adds one: stored with who recorded it and when, history names the kind only", async () => {
      const s = await shelter({ verification: STATES.pending });
      expect((await add(s.id, [RECORD(["2026-09", "2026-10"])])).status).toBe(200);
      const after = await reload(s.id);
      expect(after.verification.evidence.items).toEqual([
        { ...RECORD(["2026-09", "2026-10"]), checkedAt: NOW, checkedBy: OPERATOR },
      ]);
      const entries = await history(s.id);
      expect(entries).toEqual([
        expect.objectContaining({
          kind: "evidence_added",
          items: [{ kind: "ongoing_work_record" }],
        }),
      ]);
      expect(JSON.stringify(entries)).not.toContain("Айболить");
      expect(JSON.stringify(entries)).not.toContain("месенджері");
    });

    it("refuses one month, a future month and one past 12 months, writing nothing", async () => {
      const s = await shelter({ verification: STATES.pending });
      const reasons = [];
      for (const months of [
        ["2026-10", "2026-10"],
        ["2026-10", "2026-11"],
        ["2025-09", "2026-10"],
      ]) {
        const refused = await add(s.id, [RECORD(months)]);
        expect(refused.status).toBe(422);
        reasons.push(refused.body.data);
      }
      expect(reasons).toEqual([
        { reason: "ongoing_work_too_few_months" },
        { reason: "ongoing_work_month_in_future" },
        { reason: "ongoing_work_month_too_old" },
      ]);
      // October 2025 is exactly 12 months before October 2026 (NOW): accepted.
      expect((await add(s.id, [RECORD(["2025-10", "2026-10"])])).status).toBe(200);
      expect(await history(s.id)).toHaveLength(1);
    });

    it("a shelter admin is refused, and nothing of the record reaches the shelter's own reads", async () => {
      const s = await shelter({ verification: STATES.pending });
      const refused = await call(
        "registry.verification.addEvidence",
        { shelterId: s.id, evidence: [RECORD(["2026-09", "2026-10"])] },
        { principal: asAdminOf(s.id) },
      );
      expect(refused.status).toBe(403);
      expect(await kindsOn(s.id)).toEqual([]);
      await add(s.id, [RECORD(["2026-09", "2026-10"], "Нотатка лише для оператора")]);
      expect(await kindsOn(s.id)).toEqual(["ongoing_work_record"]);
      for (const [path, input] of [
        ["shelter.profile.get", {}],
        ["shelter.history.list", { cursor: null, limit: 50 }],
      ] as const) {
        const read = await call(path, input, { principal: asAdminOf(s.id) });
        expect(read.status).toBe(200);
        const body = JSON.stringify(read.body);
        expect(body).not.toContain("Нотатка лише для оператора");
        expect(body).not.toContain("Айболить");
        expect(body).not.toContain("ongoing_work_record");
      }
    });
  });

  it("loses a race to an approve cleanly: EVIDENCE_NOT_EDITABLE, nothing written, no history row", async () => {
    const s = await shelter({ verification: STATES.under_review });
    let raced = false;
    // The approve lands right after the handler's first read of the shelter, so its write is stale.
    const approveFirst = async () => {
      raced = true;
      await kabinetShelterRepo(db).applyAudited({
        shelterId: s.id,
        expectedVersion: s.version,
        change: { kind: "verification", verification: STATES.verified },
        entry: {
          kind: "verification",
          event: { type: "approve", at: NOW, moderatorId: OPERATOR as ModeratorId },
          from: "under_review",
          to: "verified",
        },
        historyId: crypto.randomUUID(),
        now: NOW,
      });
    };
    const wrap = (target: object, onShelters: boolean): object =>
      new Proxy(target, {
        get(obj, prop) {
          const value = Reflect.get(obj, prop, obj);
          if (prop === "then" && onShelters && typeof value === "function") {
            return (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
              value
                .call(obj, async (rows: unknown) => {
                  if (!raced) await approveFirst();
                  return rows;
                })
                .then(resolve, reject);
          }
          if (typeof value !== "function") return value;
          return (...args: unknown[]) => {
            const result = value.apply(obj, args);
            if (result === null || typeof result !== "object") return result;
            return wrap(result, onShelters || (prop === "from" && args[0] === shelters));
          };
        },
      });
    const racing = wrap(db, false) as typeof db;
    const refused = await call<{ data: unknown }>(
      "registry.verification.addEvidence",
      { shelterId: s.id, evidence: [EDRPOU] },
      { db: racing },
    );
    expect(raced).toBe(true);
    expect(refused.status).toBe(409);
    expect(refused.body.data).toEqual({ from: "verified" });
    expect(await kindsOn(s.id)).toEqual([]);
    // Only the approve that won the race is on record.
    expect((await history(s.id)).map((e) => e.kind)).toEqual(["verification"]);
  });

  it("applies the same 30 cap to create and resubmit", async () => {
    const many = refs(0, 31);
    const created = await call<{ data: unknown }>("registry.shelters.create", {
      ...createInput(),
      evidence: many,
    });
    expect(created.status).toBe(422);
    expect(created.body.data).toEqual({ limit: 30 });
    const s = await shelter({
      verification: {
        status: "rejected",
        rejectedAt: NOW,
        rejectedBy: OPERATOR as ModeratorId,
        reason: { code: "spam", note: "Ні" },
        stage: "verification",
        evidence,
      },
    });
    const resubmitted = await call<{ data: unknown }>("registry.verification.resubmit", {
      shelterId: s.id,
      evidence: many,
    });
    expect(resubmitted.status).toBe(422);
    expect(resubmitted.body.data).toEqual({ limit: 30 });
    expect((await reload(s.id)).verification.status).toBe("rejected");
    expect(
      (
        await call("registry.verification.resubmit", {
          shelterId: s.id,
          evidence: many.slice(0, 30),
        })
      ).status,
    ).toBe(200);
  });

  it("flips a blocked approval to allowed: the gate reads the list as it is now", async () => {
    const s = await shelter({ verification: STATES.under_review });
    const blocked = await call<{ data: { gaps: unknown[] } }>("registry.verification.approve", {
      shelterId: s.id,
    });
    expect(blocked.status).toBe(422);
    expect(blocked.body.data.gaps).toHaveLength(2);
    expect((await add(s.id, [EDRPOU, VISIT_ON("2026-10-12")])).status).toBe(200);
    const approved = await call<RegistryShelterView>("registry.verification.approve", {
      shelterId: s.id,
    });
    expect(approved.status).toBe(200);
    expect(approved.body.verification.status).toBe("verified");
  });

  it("is not shown to the shelter: its history omits the entry and its profile is unchanged", async () => {
    const s = await shelter({ verification: STATES.pending });
    const own: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
      shelterId: s.id,
    };
    const profile = () => call("shelter.profile.get", {}, { principal: own });
    const before = await profile();
    await add(s.id, [EDRPOU]);
    const after = await profile();
    // Only the version-bearing fields may differ; the verification the shelter sees is the same.
    expect(JSON.stringify((after.body as { verification: unknown }).verification)).toBe(
      JSON.stringify((before.body as { verification: unknown }).verification),
    );
    const listed = await call<{ items: { kind: string }[]; nextCursor: string | null }>(
      "shelter.history.list",
      { cursor: null, limit: 50 },
      { principal: own },
    );
    expect(listed.status).toBe(200);
    expect(listed.body.items).toEqual([]);
    expect(listed.body.nextCursor).toBeNull();
    // The operator's own history keeps it.
    expect((await history(s.id)).map((e) => e.kind)).toEqual(["evidence_added"]);
  });

  it("does not stall the shelter's paging: an empty page with more behind it is read through", async () => {
    const s = await shelter({ verification: STATES.pending });
    const own: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
      shelterId: s.id,
    };
    await kabinetShelterRepo(db).appendHistory({
      id: crypto.randomUUID(),
      shelterId: s.id,
      entry: {
        kind: "shelter_created",
        at: new Date("2026-10-01T00:00:00.000Z"),
        moderatorId: OPERATOR as ModeratorId,
        via: "registry",
      },
    });
    await add(s.id, [EDRPOU]);
    await add(s.id, [BANK]);
    const listed = await call<{ items: { kind: string }[]; nextCursor: string | null }>(
      "shelter.history.list",
      { cursor: null, limit: 1 },
      { principal: own },
    );
    expect(listed.body.items.map((i) => i.kind)).toEqual(["shelter_created"]);
    expect(listed.body.nextCursor).toBeNull();
  });
});

// ─── donation ───────────────────────────────────────────────────────────────

describe("registry.donation.approve / reject (N20)", () => {
  const url = "https://send.monobank.ua/jar/abc";
  const pending = () => ({
    link: { url, provider: donationProviderOf(url) },
    proposedAt: NOW,
    proposedBy: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
  });

  it("approves the proposal into the live link and records it", async () => {
    const s = await shelter({ pendingDonation: pending() });
    const approved = await call<RegistryShelterView>("registry.donation.approve", {
      shelterId: s.id,
      expectedVersion: 0,
    });
    expect(approved.body.donation).toEqual(pending().link);
    expect(approved.body.pendingDonation).toBeNull();
    expect(await history(s.id)).toEqual([
      expect.objectContaining({
        kind: "donation_decided",
        decision: "approved",
        previousLive: null,
      }),
    ]);
  });

  it("rejects the proposal, leaving the live link as it was", async () => {
    const s = await shelter({ pendingDonation: pending() });
    const rejected = await call<RegistryShelterView>("registry.donation.reject", {
      shelterId: s.id,
      expectedVersion: 0,
    });
    expect(rejected.body.donation).toBeNull();
    expect(rejected.body.pendingDonation).toBeNull();
    expect(await history(s.id)).toEqual([expect.objectContaining({ decision: "rejected" })]);
  });

  /**
   * RG-Q12 (Oleksii): the operator reads link A at version v; the shelter
   * re-proposes (version moves); the operator's decision, carrying v, is
   * CONFLICT and decides nothing, for approve and reject alike: a stale
   * reject would discard a link the operator never saw.
   */
  it.each(["approve", "reject"] as const)(
    "refuses a stale %s with CONFLICT, deciding nothing",
    async (decision) => {
      const s = await shelter({ pendingDonation: pending() });
      const asAdmin: KabinetPrincipal = {
        kind: "shelter_admin",
        shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
        shelterId: s.id,
      };
      const read = await call<RegistryShelterView>("registry.shelters.byId", { shelterId: s.id });
      const other = "https://send.monobank.ua/jar/zzz";
      expect(
        // A K2-era proposal, so writes are opened for it (KH-Q1).
        (await call("shelter.profile.proposeDonation", { url: other }, { principal: asAdmin }))
          .status,
      ).toBe(200);
      const stale = await call(`registry.donation.${decision}`, {
        shelterId: s.id,
        expectedVersion: read.body.version,
      });
      expect(stale.status).toBe(409);
      const after = await reload(s.id);
      expect(after.donation).toBeNull();
      expect(after.pendingDonation?.link.url).toBe(other);
      expect((await history(s.id)).map((entry) => entry.kind)).toEqual(["donation_proposed"]);
      // Reading again and deciding on what is now there works.
      const fresh = await call<RegistryShelterView>(`registry.donation.${decision}`, {
        shelterId: s.id,
        expectedVersion: after.version,
      });
      expect(fresh.status).toBe(200);
      expect(fresh.body.pendingDonation).toBeNull();
    },
  );

  it("refuses to approve while suspended, decides nothing, and still allows a reject", async () => {
    const suspended = {
      status: "suspended",
      suspendedAt: NOW,
      suspendedBy: OPERATOR as ModeratorId,
      reason: { code: "unresponsive", note: null },
      priorState: { status: "verified", verifiedAt: NOW, verifiedBy: OPERATOR as ModeratorId },
      evidence,
    } as const;
    const s = await shelter({ verification: suspended, pendingDonation: pending() });
    const approve = await call<RegistryShelterView>("registry.donation.approve", {
      shelterId: s.id,
      expectedVersion: 0,
    });
    expect(approve.status).toBe(200);
    const after = await reload(s.id);
    expect(after.donation).toBeNull();
    expect(after.pendingDonation?.link).toEqual(pending().link);
    expect(await history(s.id)).toEqual([]);
    const reject = await call<RegistryShelterView>("registry.donation.reject", {
      shelterId: s.id,
      expectedVersion: 0,
    });
    expect(reject.body.pendingDonation).toBeNull();
    expect(await history(s.id)).toEqual([expect.objectContaining({ decision: "rejected" })]);
  });

  it("decides nothing when nothing is pending", async () => {
    const s = await shelter();
    expect(
      (await call("registry.donation.approve", { shelterId: s.id, expectedVersion: 0 })).status,
    ).toBe(200);
    expect(await history(s.id)).toEqual([]);
  });

  /**
   * A proposal stored before the rule existed (the shelter path refuses it now): approving it is
   * refused with the problem named, nothing goes live, and rejecting it still works. Made-up values.
   */
  it.each([
    "https://www.liqpay.ua/uk/checkout/card/checkout_1700000000000_TestToken42",
    "https://liqpay.ua/uk/checkout/card/checkout_1700000000000_TestToken42",
    "https://WWW.LIQPAY.UA/UK/CHECKOUT/CARD/CHECKOUT_1700000000000_TESTTOKEN42",
  ])("refuses to approve the LiqPay checkout session %s", async (session) => {
    const link = { url: session, provider: donationProviderOf(session) };
    const s = await shelter({ pendingDonation: { ...pending(), link } });
    const approve = await call("registry.donation.approve", {
      shelterId: s.id,
      expectedVersion: 0,
    });
    expect(approve.status).toBe(422);
    expect(approve.body).toMatchObject({
      code: "DONATION_LINK_REFUSED",
      data: { problem: "checkout_session" },
    });
    const after = await reload(s.id);
    expect(after.donation).toBeNull();
    expect(after.pendingDonation?.link).toEqual(link);
    expect(after.version).toBe(0);
    expect(await history(s.id)).toEqual([]);
    const reject = await call<RegistryShelterView>("registry.donation.reject", {
      shelterId: s.id,
      expectedVersion: 0,
    });
    expect(reject.body.pendingDonation).toBeNull();
  });

  // Owner, 2026-11-24: a proposal stored before the IP/port rule is refused on approval, kept as is.
  it.each([
    ["https://192.0.2.10/jar", "ip_host"],
    ["https://send.monobank.ua:8443/jar", "port"],
  ])("refuses to approve %s (%s) and changes nothing", async (url, problem) => {
    const link = { url, provider: donationProviderOf(url) };
    const s = await shelter({ pendingDonation: { ...pending(), link } });
    const approve = await call("registry.donation.approve", {
      shelterId: s.id,
      expectedVersion: 0,
    });
    expect(approve.status).toBe(422);
    expect(approve.body).toMatchObject({ code: "DONATION_LINK_REFUSED", data: { problem } });
    const after = await reload(s.id);
    expect(after.donation).toBeNull();
    expect(after.pendingDonation?.link).toEqual(link);
    expect(after.version).toBe(0);
  });

  it("approves a LiqPay page that is not a checkout session", async () => {
    const page = "https://www.liqpay.ua/uk/checkout/domivka";
    const link = { url: page, provider: donationProviderOf(page) };
    const s = await shelter({ pendingDonation: { ...pending(), link } });
    const approved = await call<RegistryShelterView>("registry.donation.approve", {
      shelterId: s.id,
      expectedVersion: 0,
    });
    expect(approved.status).toBe(200);
    expect(approved.body.donation).toEqual(link);
  });
});

describe("registry.donation.remove", () => {
  const live = { url: "https://send.monobank.ua/jar/live", provider: "monobank_jar" } as const;
  const waiting = {
    link: { url: "https://send.monobank.ua/jar/waiting", provider: "monobank_jar" },
    proposedAt: NOW,
    proposedBy: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
  } as const;
  const reason = { code: "wrong_destination", note: "Веде на чужу сторінку" } as const;

  it("clears the live link and a waiting proposal, and records who, what and why", async () => {
    const s = await shelter({
      verification: STATES.verified,
      donation: live,
      pendingDonation: waiting,
    });
    const removed = await call<RegistryShelterView>("registry.donation.remove", {
      shelterId: s.id,
      expectedVersion: 0,
      reason,
    });
    expect(removed.status).toBe(200);
    expect(removed.body.donation).toBeNull();
    expect(removed.body.pendingDonation).toBeNull();
    expect(await history(s.id)).toEqual([
      expect.objectContaining({
        kind: "donation_removed",
        previousLive: live,
        clearedPending: true,
        reason,
      }),
    ]);
    // The stored row, not only the answer: nothing public can read the link any more.
    const after = await reload(s.id);
    expect(after.donation).toBeNull();
    expect(after.pendingDonation).toBeNull();
  });

  it("records that no proposal went with it when none was waiting", async () => {
    const s = await shelter({ verification: STATES.verified, donation: live });
    await call("registry.donation.remove", { shelterId: s.id, expectedVersion: 0, reason });
    expect(await history(s.id)).toEqual([expect.objectContaining({ clearedPending: false })]);
  });

  it("refuses a stale version with CONFLICT and removes nothing", async () => {
    const s = await shelter({ verification: STATES.verified, donation: live });
    const stale = await call("registry.donation.remove", {
      shelterId: s.id,
      expectedVersion: 7,
      reason,
    });
    expect(stale.status).toBe(409);
    expect((await reload(s.id)).donation).toEqual(live);
    expect(await history(s.id)).toEqual([]);
  });

  it("requires a code from the list and a note", async () => {
    const s = await shelter({ verification: STATES.verified, donation: live });
    for (const bad of [
      { code: "wrong_destination", note: "  " },
      { code: "spam", note: "x" },
    ]) {
      expect(
        (
          await call("registry.donation.remove", {
            shelterId: s.id,
            expectedVersion: 0,
            reason: bad,
          })
        ).status,
      ).toBe(400);
    }
    expect((await reload(s.id)).donation).toEqual(live);
  });

  it("writes nothing when there is no live link", async () => {
    const s = await shelter({ verification: STATES.verified, pendingDonation: waiting });
    const result = await call("registry.donation.remove", {
      shelterId: s.id,
      expectedVersion: 0,
      reason,
    });
    expect(result.status).toBe(200);
    expect(await history(s.id)).toEqual([]);
    expect((await reload(s.id)).pendingDonation?.link).toEqual(waiting.link);
  });

  it("gives the shelter its own history line with the code and the note verbatim, no moderator id", async () => {
    const s = await shelter({ verification: STATES.verified, donation: live });
    await call("registry.donation.remove", { shelterId: s.id, expectedVersion: 0, reason });
    const asAdmin: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
      shelterId: s.id,
    };
    const listed = await call<{ items: { kind: string }[] }>(
      "shelter.history.list",
      { cursor: null, limit: 10 },
      { principal: asAdmin },
    );
    expect(listed.body.items).toEqual([
      expect.objectContaining({ kind: "donation_removed", reason, previousLive: live }),
    ]);
    expect(JSON.stringify(listed.body)).not.toContain("moderatorId");
  });
});

describe("registry.verification.suspend and the donation link", () => {
  const live = { url: "https://send.monobank.ua/jar/live", provider: "monobank_jar" } as const;
  const newer = {
    link: { url: "https://send.monobank.ua/jar/newer", provider: "monobank_jar" },
    proposedAt: NOW,
    proposedBy: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
  } as const;
  const reason = { code: "complaint_upheld", note: "Перевіряю скаргу" } as const;

  it("moves the live link to pending when nothing newer waits, in the same write", async () => {
    const s = await shelter({ verification: STATES.verified, donation: live });
    const suspended = await call<RegistryShelterView>("registry.verification.suspend", {
      shelterId: s.id,
      reason,
    });
    expect(suspended.status).toBe(200);
    expect(suspended.body.donation).toBeNull();
    expect(suspended.body.pendingDonation).toEqual(
      expect.objectContaining({ link: live, proposedBy: null }),
    );
    expect((await history(s.id)).map((entry) => entry.kind).sort()).toEqual([
      "donation_suspended",
      "verification",
    ]);
    expect(await history(s.id)).toContainEqual(
      expect.objectContaining({
        kind: "donation_suspended",
        previousLive: live,
        outcome: "moved_to_pending",
      }),
    );
    // One write: one version bump for the status and the link together.
    expect((await reload(s.id)).version).toBe(1);
  });

  it("keeps a newer proposal and only records the old live link", async () => {
    const s = await shelter({
      verification: STATES.verified,
      donation: live,
      pendingDonation: newer,
    });
    const suspended = await call<RegistryShelterView>("registry.verification.suspend", {
      shelterId: s.id,
      reason,
    });
    expect(suspended.body.donation).toBeNull();
    expect(suspended.body.pendingDonation).toEqual(
      expect.objectContaining({ link: newer.link, proposedBy: newer.proposedBy }),
    );
    expect(await history(s.id)).toContainEqual(
      expect.objectContaining({
        kind: "donation_suspended",
        previousLive: live,
        outcome: "pending_kept",
      }),
    );
  });

  it("never revives the link on reinstate: it stays pending until the operator approves it", async () => {
    const s = await shelter({ verification: STATES.verified, donation: live });
    await call("registry.verification.suspend", { shelterId: s.id, reason });
    const reinstated = await call<RegistryShelterView>("registry.verification.reinstate", {
      shelterId: s.id,
    });
    expect(reinstated.body.verification.status).toBe("verified");
    expect(reinstated.body.donation).toBeNull();
    expect(reinstated.body.pendingDonation?.link).toEqual(live);
    const approved = await call<RegistryShelterView>("registry.donation.approve", {
      shelterId: s.id,
      expectedVersion: reinstated.body.version,
    });
    expect(approved.body.donation).toEqual(live);
  });

  it("writes no link entry when there was no live link", async () => {
    const s = await shelter({ verification: STATES.verified, pendingDonation: newer });
    await call("registry.verification.suspend", { shelterId: s.id, reason });
    expect((await history(s.id)).map((entry) => entry.kind)).toEqual(["verification"]);
    expect((await reload(s.id)).pendingDonation?.link).toEqual(newer.link);
  });

  it("demotes a link of a shelter suspended out of a pause as well", async () => {
    const s = await shelter({
      verification: {
        status: "paused",
        verifiedAt: NOW,
        verifiedBy: OPERATOR as ModeratorId,
        pausedAt: NOW,
        pausedBy: { kind: "moderator", moderatorId: OPERATOR as ModeratorId },
        reason: { code: "seasonal_closure", note: null },
        evidence,
      },
      donation: live,
    });
    await call("registry.verification.suspend", { shelterId: s.id, reason });
    const after = await reload(s.id);
    expect(after.donation).toBeNull();
    expect(after.pendingDonation?.link).toEqual(live);
  });
});

// ─── admins ─────────────────────────────────────────────────────────────────

describe("registry.admins.*", () => {
  async function acceptedAdmin(shelterId: string, email: string) {
    const invited = await call<{ id: string }>("registry.admins.invite", {
      shelterId,
      name: "Олена",
      email,
    });
    const [invitation] = await db
      .select()
      .from(authInvitation)
      .then((rows) => rows.filter((row) => row.email === email));
    await db.insert(authMember).values({
      id: crypto.randomUUID(),
      organizationId: invitation?.organizationId ?? "",
      userId: invited.body.id,
      role: "admin",
      createdAt: NOW,
    });
    // The real accept flow flips the invitation to `accepted` in the same
    // statement as the membership - a real accepted admin's own invitation
    // is never still `pending`. Without this, `erasableIf`'s
    // `noLiveInvitationElsewhere` check would (rightly) treat the fixture's
    // own invitation as a live invitation elsewhere.
    await markInvitationAccepted(db, invitation?.id ?? "");
    return invited.body.id;
  }

  it("invites a pending admin and refuses an address that administers a shelter", async () => {
    const s = await shelter();
    const invited = await call<{ email: string; invite: { status: string } }>(
      "registry.admins.invite",
      {
        shelterId: s.id,
        name: "Олена",
        email: "olena@example.org",
      },
    );
    expect(invited.status).toBe(200);
    expect(invited.body).toMatchObject({
      email: "olena@example.org",
      invite: { status: "pending" },
    });
    await acceptedAdmin(s.id, "member@example.org");
    const other = await shelter();
    const asMember = await call<{ data: unknown }>("registry.admins.invite", {
      shelterId: other.id,
      name: "М",
      email: "member@example.org",
    });
    expect(asMember.status).toBe(409);
    expect(asMember.body.data).toEqual({ reason: "shelter_admin" });
    // Olena's invitation to the first shelter is live, so a second shelter can't invite her (IN-Q8).
    const elsewhere = await call<{ data: unknown }>("registry.admins.invite", {
      shelterId: other.id,
      name: "Олена",
      email: "olena@example.org",
    });
    expect(elsewhere.status).toBe(409);
    expect(elsewhere.body.data).toEqual({ reason: "invited_elsewhere" });
    // An operator is never invited (RG-T10).
    await db
      .insert(superAdmins)
      .values({ id: crypto.randomUUID(), userId: OPERATOR, grantedAt: NOW });
    const operator = await call<{ data: unknown }>("registry.admins.invite", {
      shelterId: other.id,
      name: "Оператор",
      email: "op@example.org",
    });
    expect(operator.status).toBe(409);
    expect(operator.body.data).toEqual({ reason: "operator" });
  });

  /**
   * Review of ee847a2, finding 1: invited to A, A's invitation expires, she is
   * invited to B (allowed: A's is dead), then the operator resends A's. A
   * resend revives it, so it is refused, and she keeps exactly one live
   * invitation, B's.
   */
  it("refuses to resend an invitation whose address has since been invited elsewhere", async () => {
    const a = await shelter();
    const b = await shelter();
    const invited = await call<{ id: string }>("registry.admins.invite", {
      shelterId: a.id,
      name: "Олена",
      email: "olena@example.org",
    });
    expect(invited.status).toBe(200);
    const later = new Date(NOW.getTime() + 73 * 60 * 60 * 1000);
    const elsewhere = await call(
      "registry.admins.invite",
      { shelterId: b.id, name: "Олена", email: "olena@example.org" },
      { now: later },
    );
    expect(elsewhere.status).toBe(200);
    const resent = await call<{ data: unknown }>(
      "registry.admins.resendInvite",
      { shelterId: a.id, adminId: invited.body.id },
      { now: later },
    );
    expect(resent.status).toBe(409);
    expect(resent.body.data).toEqual({ reason: "invited_elsewhere" });
    const live = (await db.select().from(authInvitation)).filter(
      (row) => row.status === "pending" && row.expiresAt > later,
    );
    expect(live).toHaveLength(1);
  });

  it("resends a pending invitation for the full window, and NOT_FOUND for a member", async () => {
    const s = await shelter();
    const invited = await call<{ id: string }>("registry.admins.invite", {
      shelterId: s.id,
      name: "Олена",
      email: "olena@example.org",
    });
    const later = new Date(NOW.getTime() + 60 * 60 * 1000);
    const resent = await call(
      "registry.admins.resendInvite",
      { shelterId: s.id, adminId: invited.body.id },
      { now: later },
    );
    expect(resent.status).toBe(200);
    const [invitation] = await db.select().from(authInvitation);
    expect(invitation?.expiresAt).toEqual(new Date(later.getTime() + 72 * 60 * 60 * 1000));
    expect(await history(s.id)).toContainEqual(
      expect.objectContaining({
        kind: "admin_invitation_resent",
        email: "olena@example.org",
        at: later,
      }),
    );
    const member = await acceptedAdmin(s.id, "member@example.org");
    expect(
      (await call("registry.admins.resendInvite", { shelterId: s.id, adminId: member })).status,
    ).toBe(404);
  });

  /**
   * RG-Q6: sessions end at once; the last admin may go; it is recorded.
   *
   * GDPR erasure, option A (`docs/gdpr-analysis.md` §5 item 4; Oleksii,
   * 2026-10-24): this is also the realistic, reachable shape of that
   * decision - a real, accepted admin removed from their only shelter
   * (one person administers at most one shelter, `auth_member_user_id_unique`),
   * who is never a `super_admins` grant either (RG-T10: an operator is
   * never invited as a shelter admin). So the account is erased and this
   * same `admin_removed` entry's own email - the one `removeMember` just
   * wrote - is scrubbed to the placeholder *before this call returns*: "at
   * the moment of removal" means this request, not a later sweep.
   */
  it("removes the last admin, ending every session of theirs, erasing the account, and scrubbing their email from history", async () => {
    const s = await shelter();
    const member = await acceptedAdmin(s.id, "member@example.org");
    const session = (id: string, userId: string) => ({
      id,
      token: `token-${id}`,
      userId,
      expiresAt: new Date(NOW.getTime() + 86_400_000),
      createdAt: NOW,
      updatedAt: NOW,
    });
    // Two sessions of the removed admin, and one of someone else, which must survive.
    await db
      .insert(authSession)
      .values([session("sess-1", member), session("sess-2", member), session("sess-op", OPERATOR)]);
    const removed = await call("registry.admins.remove", { shelterId: s.id, adminId: member });
    expect(removed.status).toBe(200);
    expect((await db.select().from(authSession)).map((row) => row.id)).toEqual(["sess-op"]);
    expect(await db.select().from(authMember)).toEqual([]);
    expect(
      await db
        .select()
        .from(authSession)
        .then((rows) => rows.filter((row) => row.userId === member)),
    ).toEqual([]);
    // The account itself is gone - not just its memberships and sessions.
    expect(
      await db
        .select()
        .from(authUser)
        .then((rows) => rows.filter((row) => row.id === member)),
    ).toEqual([]);
    expect(await history(s.id)).toContainEqual(
      expect.objectContaining({
        kind: "admin_removed",
        email: ERASED_ADMIN_EMAIL,
        wasPending: false,
      }),
    );
    // The earlier admin_invited entry for the same address is scrubbed too, not just admin_removed.
    expect(await history(s.id)).toContainEqual(
      expect.objectContaining({ kind: "admin_invited", email: ERASED_ADMIN_EMAIL }),
    );
    expect(await history(s.id)).not.toContainEqual(
      expect.objectContaining({ email: "member@example.org" }),
    );
  });

  it("withdraws a pending admin, and the clean-up deletes the user the invitation created", async () => {
    const s = await shelter();
    const invited = await call<{ id: string }>("registry.admins.invite", {
      shelterId: s.id,
      name: "Олена",
      email: "olena@example.org",
    });
    const removed = await call("registry.admins.remove", {
      shelterId: s.id,
      adminId: invited.body.id,
    });
    expect(removed.status).toBe(200);
    expect(await history(s.id)).toContainEqual(
      expect.objectContaining({ kind: "admin_removed", wasPending: true }),
    );
    expect(
      await db
        .select()
        .from(authUser)
        .then((rows) => rows.filter((row) => row.email === "olena@example.org")),
    ).toEqual([]);
  });

  it("answers NOT_FOUND for an admin of another shelter", async () => {
    const mine = await shelter();
    const theirs = await shelter();
    await call("registry.admins.invite", { shelterId: mine.id, name: "М", email: "m@example.org" });
    const invited = await call<{ id: string }>("registry.admins.invite", {
      shelterId: theirs.id,
      name: "Т",
      email: "t@example.org",
    });
    expect(
      (await call("registry.admins.remove", { shelterId: mine.id, adminId: invited.body.id }))
        .status,
    ).toBe(404);
  });
});

// ─── support mode (RG-Q4, S5) ───────────────────────────────────────────────

describe("registry.support.enter / session.exitSupport", () => {
  it("starts a view with a hashed token and an HttpOnly cookie, replacing any open one", async () => {
    const a = await shelter();
    const b = await shelter();
    const first = await call("registry.support.enter", { shelterId: a.id });
    expect(first.status).toBe(200);
    expect(first.setCookies).toEqual([
      expect.stringMatching(/^kabinet\.support=[0-9a-f]{64}; HttpOnly; SameSite=Lax; Path=\/$/),
    ]);
    const token = first.setCookies[0]?.split(";")[0]?.split("=")[1] ?? "";
    await call("registry.support.enter", { shelterId: b.id });
    const rows = await db.select().from(supportSessions);
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.shelterId === a.id)).toMatchObject({ endReason: "replaced" });
    expect(rows.find((row) => row.shelterId === b.id)).toMatchObject({ endedAt: null });
    expect(rows.every((row) => row.tokenHash !== token)).toBe(true);
  });

  it("answers NOT_FOUND for an unknown shelter, starting nothing", async () => {
    expect((await call("registry.support.enter", { shelterId: crypto.randomUUID() })).status).toBe(
      404,
    );
    expect(await db.select().from(supportSessions)).toEqual([]);
  });

  it("ends the view and clears the cookie on exit", async () => {
    const a = await shelter();
    const entered = await call("registry.support.enter", { shelterId: a.id });
    const cookie = entered.setCookies[0]?.split(";")[0] ?? "";
    const asSupport: KabinetPrincipal = {
      kind: "support_view",
      moderatorId: OPERATOR as ModeratorId,
      shelterId: a.id,
    };
    const exited = await call("session.exitSupport", {}, { principal: asSupport, cookie });
    expect(exited.status).toBe(200);
    expect(exited.setCookies).toEqual([
      "kabinet.support=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0",
    ]);
    expect((await db.select().from(supportSessions))[0]).toMatchObject({ endReason: "exited" });
  });

  it("refuses every write from a support view, and the registry too, until exit", async () => {
    const a = await shelter();
    const asSupport: KabinetPrincipal = {
      kind: "support_view",
      moderatorId: OPERATOR as ModeratorId,
      shelterId: a.id,
    };
    expect((await call("shelter.profile.get", {}, { principal: asSupport })).status).toBe(200);
    expect(
      (
        await call(
          "shelter.profile.updateContact",
          { contact: a.contact, expectedVersion: 0 },
          { principal: asSupport },
        )
      ).status,
    ).toBe(403);
    expect(
      (await call("registry.shelters.byId", { shelterId: a.id }, { principal: asSupport })).status,
    ).toBe(403);
  });
});

// ─── invitation emails (IN-Q3, IN-E7) ───────────────────────────────────────

describe("invitation emails: every write that makes an invitation live sends one, and the operator sees the outcome (IN-E7)", () => {
  /** PW-2: the link carries a 43-character random token, never the invitation id. */
  const INVITE_URL = /^http:\/\/localhost\/kabinet\/vkhid\?zaproshennia=([A-Za-z0-9_-]{43})$/;

  /** The invitation each emailed link's token names, through its stored hash only. */
  const invitationOfLink = async (url: string | undefined) => {
    const token = INVITE_URL.exec(url ?? "")?.[1];
    if (token === undefined) return undefined;
    return (await kabinetInviteTokenRepo(db).landingOf(token))?.invitationId;
  };

  const pendingInvitationIds = async () =>
    (await db.select().from(authInvitation))
      .filter((row) => row.status === "pending")
      .map((row) => row.id);

  it("invite: emails a link to the invite landing for exactly that invitation, and returns `sent`", async () => {
    const s = await shelter();
    const invited = await call<{ invitationEmail: unknown }>("registry.admins.invite", {
      shelterId: s.id,
      name: "Олена",
      email: "olena@example.org",
    });
    expect(invited.status).toBe(200);
    expect(invited.body.invitationEmail).toEqual({ kind: "sent", blockCheck: "clear" });
    expect(invites.sent).toEqual([
      {
        email: "olena@example.org",
        shelterName: s.displayName,
        operatorName: "Олексій",
        // The fixture shelter is verified (Q-C).
        shelterVerification: "verified",
        url: expect.stringMatching(INVITE_URL),
        validForHours: 72,
      },
    ]);
    const id = await invitationOfLink(invites.sent[0]?.url);
    expect(await pendingInvitationIds()).toEqual([id]);
    // Stored hashed: no verification row holds the token, or the invitation id as its identifier.
    const token = INVITE_URL.exec(invites.sent[0]?.url ?? "")?.[1] ?? "";
    const rows = await db.select().from(authVerification);
    expect(rows.some((row) => row.identifier.includes(token) || row.value.includes(token))).toBe(
      false,
    );
    expect(rows.map((row) => row.value)).toEqual([`invitation:${id}`]);
  });

  /**
   * Q-C (Oleksii, 2026-10-19): the invite's second sentence follows the shelter's verification
   * status when it is sent; PC-T10 (his decision): verified and paused get the verified sentence,
   * every other status the before-verification one.
   */
  const PAUSED: ShelterVerification = {
    status: "paused",
    verifiedAt: NOW,
    verifiedBy: OPERATOR as ModeratorId,
    pausedAt: NOW,
    pausedBy: { kind: "moderator", moderatorId: OPERATOR as ModeratorId },
    reason: { code: "seasonal_closure", note: null },
    evidence,
  };
  const SUSPENDED: ShelterVerification = {
    status: "suspended",
    suspendedAt: NOW,
    suspendedBy: OPERATOR as ModeratorId,
    reason: { code: "complaint_upheld", note: null },
    priorState: { status: "verified", verifiedAt: NOW, verifiedBy: OPERATOR as ModeratorId },
    evidence,
  };
  const REJECTED: ShelterVerification = {
    status: "rejected",
    rejectedAt: NOW,
    rejectedBy: OPERATOR as ModeratorId,
    reason: { code: "spam", note: null },
    stage: "verification",
    evidence,
  };
  /** His decision (PC-T10), written out per status, never derived from the code under test. */
  const BY_STATUS = [
    ["verified", STATES.verified, "verified"],
    ["paused", PAUSED, "verified"],
    ["pending", STATES.pending, "not_yet_verified"],
    ["under review", STATES.under_review, "not_yet_verified"],
    ["suspended", SUSPENDED, "not_yet_verified"],
    ["rejected", REJECTED, "not_yet_verified"],
  ] as const;

  it.each(BY_STATUS)(
    "invite: a %s shelter's invite carries the sentence it should",
    async (_label, verification, expected) => {
      const s = await shelter({ verification });
      const invited = await call("registry.admins.invite", {
        shelterId: s.id,
        name: "Олена",
        email: "olena@example.org",
      });
      expect(invited.status).toBe(200);
      expect(invites.sent.map((message) => message.shelterVerification)).toEqual([expected]);
    },
  );

  it.each(BY_STATUS)(
    "resend: a %s shelter's resent invite carries the sentence it should",
    async (_label, verification, expected) => {
      const s = await shelter({ verification });
      const invited = await call<{ id: string }>("registry.admins.invite", {
        shelterId: s.id,
        name: "Олена",
        email: "olena@example.org",
      });
      expect(invited.status).toBe(200);
      const resent = await call("registry.admins.resendInvite", {
        shelterId: s.id,
        adminId: invited.body.id,
      });
      expect(resent.status).toBe(200);
      expect(invites.sent.map((message) => message.shelterVerification)).toEqual([
        expected,
        expected,
      ]);
    },
  );

  it("create: the first invite, sent at create, is always the before-verification one", async () => {
    const created = await call("registry.shelters.create", createInput());
    expect(created.status).toBe(200);
    expect(invites.sent.map((message) => message.shelterVerification)).toEqual([
      "not_yet_verified",
    ]);
  });

  it("invite: a blocked address is reported as blocked, with the reason, and the invitation still stands", async () => {
    invites = capturingInvitationSender({ kind: "blocked", reason: "unsubscribed" });
    const s = await shelter();
    const invited = await call<{ invitationEmail: unknown; invite: unknown }>(
      "registry.admins.invite",
      { shelterId: s.id, name: "Олена", email: "olena@example.org" },
    );
    expect(invited.status).toBe(200);
    expect(invited.body.invitationEmail).toEqual({ kind: "blocked", reason: "unsubscribed" });
    expect(invited.body.invite).toMatchObject({ status: "pending" });
    expect(await pendingInvitationIds()).toHaveLength(1);
  });

  it("invite: an unchecked send reaches the operator as `sent` with `blockCheck: unknown`, through the contract's output (review of 5f9e7c4, finding 1)", async () => {
    invites = capturingInvitationSender({ kind: "sent", blockCheck: "unknown" });
    const s = await shelter();
    const invited = await call<{ invitationEmail: unknown }>("registry.admins.invite", {
      shelterId: s.id,
      name: "Олена",
      email: "olena@example.org",
    });
    expect(invited.status).toBe(200);
    expect(invited.body.invitationEmail).toEqual({ kind: "sent", blockCheck: "unknown" });
  });

  it("invite: a sender that throws is `failed: provider_error`, never a 500, and the invitation stands", async () => {
    const throwing = capturingInvitationSender();
    invites = Object.assign(throwing, {
      send: async () => {
        throw new Error("provider down");
      },
    });
    const s = await shelter();
    const invited = await call<{ invitationEmail: unknown }>("registry.admins.invite", {
      shelterId: s.id,
      name: "Олена",
      email: "olena@example.org",
    });
    expect(invited.status).toBe(200);
    expect(invited.body.invitationEmail).toEqual({ kind: "failed", reason: "provider_error" });
    expect(await pendingInvitationIds()).toHaveLength(1);
  });

  it("resendInvite: emails the same invitation again and returns the outcome", async () => {
    const s = await shelter();
    const invited = await call<{ id: string }>("registry.admins.invite", {
      shelterId: s.id,
      name: "Олена",
      email: "olena@example.org",
    });
    const firstLink = invites.sent[0]?.url;
    invites = capturingInvitationSender({ kind: "failed", reason: "provider_error" });
    const resent = await call<{ invitationEmail: unknown }>("registry.admins.resendInvite", {
      shelterId: s.id,
      adminId: invited.body.id,
    });
    expect(resent.status).toBe(200);
    expect(resent.body).toEqual({
      invitationEmail: { kind: "failed", reason: "provider_error" },
      invitationReminder: null,
    });
    const [id] = await pendingInvitationIds();
    const [link] = invites.sent.map((m) => m.url);
    expect(invites.sent).toHaveLength(1);
    expect(link).toMatch(INVITE_URL);
    // A new link for the same invitation; the first email's link no longer names anything.
    expect(await invitationOfLink(link)).toBe(id);
    expect(link).not.toBe(firstLink);
    expect(await invitationOfLink(firstLink)).toBeUndefined();
  });

  it("create: emails the first admin and returns the outcome beside the record", async () => {
    invites = capturingInvitationSender({ kind: "blocked", reason: "hard_bounce" });
    const input = createInput();
    const created = await call<{ firstAdminInvitationEmail: unknown; displayName: string }>(
      "registry.shelters.create",
      input,
    );
    expect(created.status).toBe(200);
    expect(created.body.firstAdminInvitationEmail).toEqual({
      kind: "blocked",
      reason: "hard_bounce",
    });
    expect(invites.sent).toEqual([
      expect.objectContaining({
        email: "olena@example.org",
        shelterName: created.body.displayName,
      }),
    ]);
  });

  it("a refused invite sends nothing", async () => {
    const a = await shelter();
    const b = await shelter();
    await call("registry.admins.invite", {
      shelterId: a.id,
      name: "О",
      email: "olena@example.org",
    });
    const refused = await call("registry.admins.invite", {
      shelterId: b.id,
      name: "О",
      email: "olena@example.org",
    });
    expect(refused.status).toBe(409);
    expect(invites.sent).toHaveLength(1);
  });
});
// ─── the reminder after a send (IN-E13) ─────────────────────────────────────

describe("after an invitation email is sent, the operator is reminded to tell the shelter personally (IN-E13)", () => {
  type Reminder = { kind: string; text: string } | null;
  /** Oleksii's final text (2026-10-14, row 77), transcribed, with {sender} filled. */
  const expectReminderFrom = (reminder: Reminder, sender: string) => {
    expect(reminder?.kind).toBe("tell_personally");
    expect(reminder?.text).toBe(
      `Повідомте притулок особисто: запрошення надіслано з ${sender}. Якщо листа не видно – хай перевірить вкладку «Промоакції».`,
    );
  };

  it("invite: a send checked clear carries the reminder, naming the configured From address", async () => {
    invites = capturingInvitationSender(undefined, { fromAddress: "noreply@mail.example.org" });
    const s = await shelter();
    const invited = await call<{ invitationReminder: Reminder }>("registry.admins.invite", {
      shelterId: s.id,
      name: "Олена",
      email: "olena@example.org",
    });
    expect(invited.status).toBe(200);
    expectReminderFrom(invited.body.invitationReminder, "noreply@mail.example.org");
  });

  it("invite: an unchecked send (blockCheck unknown) carries it too (default taken, IN-E13)", async () => {
    invites = capturingInvitationSender({ kind: "sent", blockCheck: "unknown" });
    const s = await shelter();
    const invited = await call<{ invitationReminder: Reminder }>("registry.admins.invite", {
      shelterId: s.id,
      name: "Олена",
      email: "olena@example.org",
    });
    expectReminderFrom(invited.body.invitationReminder, "noreply@mail.example.org");
  });

  it.each([
    { kind: "blocked", reason: "unsubscribed" },
    { kind: "failed", reason: "provider_error" },
    { kind: "failed", reason: "copy_pending" },
  ] as const)("invite: nothing sent ($kind, $reason), no reminder", async (outcome) => {
    invites = capturingInvitationSender(outcome);
    const s = await shelter();
    const invited = await call<{ invitationReminder: Reminder; invitationEmail: unknown }>(
      "registry.admins.invite",
      { shelterId: s.id, name: "Олена", email: "olena@example.org" },
    );
    expect(invited.status).toBe(200);
    expect(invited.body.invitationEmail).toEqual(outcome);
    expect(invited.body.invitationReminder).toBeNull();
  });

  it("resendInvite and create carry it beside their outcome", async () => {
    const s = await shelter();
    const invited = await call<{ id: string }>("registry.admins.invite", {
      shelterId: s.id,
      name: "Олена",
      email: "olena@example.org",
    });
    const resent = await call<{ invitationReminder: Reminder }>("registry.admins.resendInvite", {
      shelterId: s.id,
      adminId: invited.body.id,
    });
    expect(resent.status).toBe(200);
    expectReminderFrom(resent.body.invitationReminder, "noreply@mail.example.org");

    const created = await call<{ firstAdminInvitationReminder: Reminder }>(
      "registry.shelters.create",
      { ...createInput(), firstAdmin: { name: "Ірина", email: "iryna@example.org" } },
    );
    expect(created.status).toBe(200);
    expectReminderFrom(created.body.firstAdminInvitationReminder, "noreply@mail.example.org");
  });
});

// ─── blocked addresses (Oleksii, 2026-10-14, answer 4) ──────────────────────

describe("registry.admins.blockedAddresses: which of a shelter's addresses the provider has blocked (answer 4)", () => {
  /** A reader that answers `snapshot` and counts its reads. */
  const reader = (snapshot: BlockListSnapshot) => {
    let reads = 0;
    const blockList: BlockListReader = {
      read: async () => {
        reads++;
        return snapshot;
      },
    };
    return { blockList, reads: () => reads };
  };
  const READ_AT = new Date("2026-10-13T09:58:00.000Z");

  /** A shelter with two pending invitations. */
  async function shelterWithTwoInvited() {
    const s = await shelter();
    for (const [name, email] of [
      ["Олена", "olena@example.org"],
      ["Ірина", "iryna@example.org"],
    ] as const) {
      const invited = await call("registry.admins.invite", { shelterId: s.id, name, email });
      expect(invited.status).toBe(200);
    }
    return s;
  }

  it("checked: names only this shelter's blocked addresses, with the reason and when the list was read", async () => {
    const s = await shelterWithTwoInvited();
    const r = reader({
      kind: "complete",
      readAt: READ_AT,
      entries: new Map([
        ["olena@example.org", "unsubscribed"],
        ["stranger@example.org", "hard_bounce"],
      ]),
    });
    invites = capturingInvitationSender(undefined, { blockList: r.blockList });
    const result = await call("registry.admins.blockedAddresses", { shelterId: s.id });
    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      kind: "checked",
      asOf: READ_AT,
      blocked: [{ email: "olena@example.org", reason: "unsubscribed" }],
    });
    expect(r.reads()).toBe(1);
  });

  it("checked and empty only when the whole list was read and nobody here is on it", async () => {
    const s = await shelterWithTwoInvited();
    invites = capturingInvitationSender(undefined, {
      blockList: reader({ kind: "complete", readAt: READ_AT, entries: new Map() }).blockList,
    });
    const result = await call("registry.admins.blockedAddresses", { shelterId: s.id });
    expect(result.body).toEqual({ kind: "checked", asOf: READ_AT, blocked: [] });
  });

  it("incomplete: the page cap was hit; what was seen is `blockedSoFar`, never a plain list", async () => {
    const s = await shelterWithTwoInvited();
    invites = capturingInvitationSender(undefined, {
      blockList: reader({
        kind: "incomplete",
        readAt: READ_AT,
        pagesRead: 5,
        entries: new Map([["iryna@example.org", "spam_complaint"]]),
      }).blockList,
    });
    const result = await call("registry.admins.blockedAddresses", { shelterId: s.id });
    expect(result.body).toEqual({
      kind: "incomplete",
      asOf: READ_AT,
      blockedSoFar: [{ email: "iryna@example.org", reason: "spam_complaint" }],
    });
  });

  it("unknown: the provider couldn't be read, so no list at all", async () => {
    const s = await shelterWithTwoInvited();
    for (const why of [
      "provider_error",
      "timed_out",
      "unsupported_provider",
      "provider_suppresses",
    ] as const) {
      invites = capturingInvitationSender(undefined, {
        blockList: reader({ kind: "unknown", why }).blockList,
      });
      const result = await call("registry.admins.blockedAddresses", { shelterId: s.id });
      expect(result.body, why).toEqual({ kind: "unknown", why });
    }
  });

  /**
   * The invite route moves to Resend (Oleksii, 2026-10-15, EM-B10, verbatim:
   * "Decision: invites move to Resend; retire Brevo."). Resend's suppression
   * list isn't read (EM-F1), so the view says so in the same words a
   * Resend-routed send's block check uses, never an empty `checked`.
   */
  it("the invite route on Resend: unknown (provider_suppresses)", async () => {
    const s = await shelterWithTwoInvited();
    invites = capturingInvitationSender(undefined, {
      blockList: blockListReaderOf({
        provider: "resend",
        apiKey: "k",
        fromAddress: "noreply@mail.example.org",
        fromName: null,
        replyTo: "hello@example.org",
      }),
    });
    const result = await call("registry.admins.blockedAddresses", { shelterId: s.id });
    expect(result.body).toEqual({ kind: "unknown", why: "provider_suppresses" });
  });

  it("a shelter with no addresses is an honest empty `checked`, without asking the provider", async () => {
    const s = await shelter();
    const r = reader({ kind: "unknown", why: "provider_error" });
    invites = capturingInvitationSender(undefined, { blockList: r.blockList });
    const result = await call("registry.admins.blockedAddresses", { shelterId: s.id });
    expect(result.body).toEqual({ kind: "checked", asOf: NOW, blocked: [] });
    expect(r.reads()).toBe(0);
  });

  it("an unknown shelter is NOT_FOUND", async () => {
    const result = await call("registry.admins.blockedAddresses", {
      shelterId: "51000000-0000-4000-8000-00000000dead",
    });
    expect(result.status).toBe(404);
  });
});

/**
 * The Ukrainian-phone rule on every operator write path that carries a contact: the shelter's
 * contact on create and on updateProfile, and the evidence's reference contact on create and on
 * resubmit. Each refuses `+380670000002213` and stores a typed local number as +380XXXXXXXXX.
 */
describe("Ukrainian phone rule on the operator's write paths", () => {
  const TOO_LONG = "+380670000002213";
  const LOCAL = "(067) 123-45-67";
  const NORMALISED = "+380671234567";

  it("create: a contact phone with extra digits is refused, a local number is stored normalised", async () => {
    const bad = createInput();
    bad.contact = { primary: { kind: "phone", e164: TOO_LONG }, additional: [] } as never;
    expect((await call("registry.shelters.create", bad)).status).toBe(400);

    const local = createInput();
    local.contact = { primary: { kind: "phone", e164: LOCAL }, additional: [] } as never;
    const created = await call<RegistryShelterView>("registry.shelters.create", local);
    expect(created.status).toBe(200);
    expect((await reload(created.body.id)).contact?.primary).toEqual({
      kind: "phone",
      e164: NORMALISED,
    });
  });

  it("create: a reference contact with extra digits is refused, a local one is stored normalised", async () => {
    const withChannel = (e164: string) => {
      const input = createInput();
      input.evidence[2] = {
        kind: "reference_contact",
        name: "Ветклініка",
        channel: { kind: "viber", e164 },
        relationship: "veterinary_clinic",
      } as never;
      return input;
    };
    expect((await call("registry.shelters.create", withChannel(TOO_LONG))).status).toBe(400);
    const created = await call<RegistryShelterView>("registry.shelters.create", withChannel(LOCAL));
    expect(created.status).toBe(200);
    expect((await reload(created.body.id)).verification.evidence.items).toContainEqual(
      expect.objectContaining({
        kind: "reference_contact",
        channel: { kind: "viber", e164: NORMALISED },
      }),
    );
  });

  it("updateProfile: extra digits are refused and change nothing, a local number is stored normalised", async () => {
    const s = await shelter();
    const send = (e164: string) =>
      call<RegistryShelterView>("registry.shelters.updateProfile", {
        shelterId: s.id,
        expectedVersion: 0,
        contact: { primary: { kind: "phone", e164 }, additional: [] },
      });
    expect((await send(TOO_LONG)).status).toBe(400);
    expect((await reload(s.id)).contact).toEqual(s.contact);
    expect((await send(LOCAL)).status).toBe(200);
    expect((await reload(s.id)).contact?.primary).toEqual({ kind: "phone", e164: NORMALISED });
  });

  it("resubmit: a reference contact with extra digits is refused", async () => {
    const s = await shelter({ verification: STATES.under_review });
    const evidence = createInput().evidence;
    evidence[2] = {
      kind: "reference_contact",
      name: "Ветклініка",
      channel: { kind: "phone", e164: TOO_LONG },
      relationship: "veterinary_clinic",
    } as never;
    expect(
      (await call("registry.verification.resubmit", { shelterId: s.id, evidence })).status,
    ).toBe(400);
  });
});

/**
 * Listing before verification (owner, 2026-11-04): operator-only allow and revoke, beside the
 * verification moves. The permission is a stored instant read against the clock; the periods are
 * counted from history.
 */
describe("registry.earlyListing", () => {
  const DAY = 86_400_000;
  const VISIT = {
    kind: "site_visit",
    visitedAt: new Date("2026-10-01T00:00:00.000Z"),
    visitedBy: OPERATOR as ModeratorId,
    notes: "Був на місці",
  } as const;
  const withVisit = (status: "pending" | "under_review"): ShelterVerification => ({
    ...STATES[status],
    evidence: { items: [VISIT], submittedAt: NOW },
  });
  const allow = (shelterId: string, opts: { note?: string; now?: Date } = {}) =>
    call<RegistryShelterView & { data?: unknown }>(
      "registry.earlyListing.allow",
      { shelterId, ...(opts.note === undefined ? {} : { note: opts.note }) },
      opts.now === undefined ? {} : { now: opts.now },
    );
  const revoke = (shelterId: string, now?: Date) =>
    call<{ data?: unknown }>("registry.earlyListing.revoke", { shelterId }, now ? { now } : {});
  const sinceOf = async (id: string) => (await reload(id)).earlyListingSince;
  const kinds = async (id: string) => (await history(id)).map((e) => e.kind).sort();

  it("allows with a visit on file: stores the instant, records who and which period", async () => {
    const s = await shelter({ verification: withVisit("pending") });
    const done = await allow(s.id);
    expect(done.status).toBe(200);
    expect(await sinceOf(s.id)).toEqual(NOW);
    // The verification state is untouched: allow is not a verification move.
    expect((await reload(s.id)).verification).toEqual(withVisit("pending"));
    expect(await history(s.id)).toEqual([
      { kind: "early_listing_allowed", at: NOW, moderatorId: OPERATOR, period: 1, note: null },
    ]);
  });

  /** Owner, 2026-11-19: any one of open sources (registry part or not), a call or a reference. */
  it("accepts open sources or a reference as the minimum too, and refuses anything below it", async () => {
    const openSources = {
      kind: "open_sources_review",
      registry: null,
      pages: ["https://lapa.example.org/"],
      reviews: null,
      notes: "Сайт",
      checkedAt: NOW,
      checkedBy: OPERATOR as ModeratorId,
    } as const;
    const ok = await shelter({
      verification: { ...STATES.pending, evidence: { items: [openSources], submittedAt: NOW } },
    });
    expect((await allow(ok.id)).status).toBe(200);
    const reference = {
      kind: "reference_contact",
      name: "Ветклініка",
      channel: { kind: "phone", e164: "+380501112233" },
      relationship: "veterinary_clinic",
    } as const;
    const withReference = await shelter({
      verification: { ...STATES.pending, evidence: { items: [reference], submittedAt: NOW } },
    });
    expect((await allow(withReference.id)).status).toBe(200);
    const bare = await shelter({ verification: STATES.pending });
    const refused = await allow(bare.id);
    expect(refused.status).toBe(409);
    expect(refused.body.data).toEqual({ reason: "evidence_below_minimum" });
    expect(await sinceOf(bare.id)).toBeNull();
    expect(await history(bare.id)).toEqual([]);
  });

  it("refuses a verified shelter and a running permission", async () => {
    const verified = await shelter({ verification: STATES.verified });
    expect((await allow(verified.id)).body.data).toEqual({ reason: "wrong_status" });
    const s = await shelter({ verification: withVisit("under_review") });
    await allow(s.id);
    expect((await allow(s.id)).body.data).toEqual({ reason: "already_running" });
    expect(await kinds(s.id)).toEqual(["early_listing_allowed"]);
  });

  it("a second period needs a note; the lapse is recorded at its expiry; a third is refused", async () => {
    const s = await shelter({ verification: withVisit("pending") });
    await allow(s.id);
    const afterFirst = new Date(NOW.getTime() + 61 * DAY);
    expect((await allow(s.id, { now: afterFirst })).body.data).toEqual({ reason: "note_required" });
    expect((await allow(s.id, { now: afterFirst, note: "  " })).status).toBe(400);

    const second = await allow(s.id, { now: afterFirst, note: "Чекаємо на візит" });
    expect(second.status).toBe(200);
    expect(await sinceOf(s.id)).toEqual(afterFirst);
    const lines = await history(s.id);
    expect(lines).toContainEqual({
      kind: "early_listing_lapsed",
      at: new Date(NOW.getTime() + 60 * DAY),
    });
    expect(lines).toContainEqual({
      kind: "early_listing_allowed",
      at: afterFirst,
      moderatorId: OPERATOR,
      period: 2,
      note: "Чекаємо на візит",
    });

    const afterSecond = new Date(afterFirst.getTime() + 61 * DAY);
    const third = await allow(s.id, { now: afterSecond, note: "Ще раз" });
    expect(third.status).toBe(409);
    expect(third.body.data).toEqual({ reason: "limit_reached" });
    expect(await kinds(s.id)).toEqual([
      "early_listing_allowed",
      "early_listing_allowed",
      "early_listing_lapsed",
    ]);
  });

  it("the operator's view carries the state, the days left and the periods used", async () => {
    const s = await shelter({ verification: withVisit("pending") });
    expect(
      (await call<RegistryShelterView>("registry.shelters.byId", { shelterId: s.id })).body
        .earlyListing,
    ).toEqual({
      state: { kind: "none" },
      periodsUsed: 0,
    });
    const allowed = await allow(s.id);
    expect(allowed.body.earlyListing).toEqual({
      state: {
        kind: "running",
        expiresAt: new Date(NOW.getTime() + 60 * DAY),
        daysLeft: 60,
        remind: false,
      },
      periodsUsed: 1,
    });
    const nearEnd = await call<RegistryShelterView>(
      "registry.shelters.byId",
      { shelterId: s.id },
      { now: new Date(NOW.getTime() + 55 * DAY + 1) },
    );
    expect(nearEnd.body.earlyListing.state).toMatchObject({ daysLeft: 5, remind: true });
    const over = await call<RegistryShelterView>(
      "registry.shelters.byId",
      { shelterId: s.id },
      { now: new Date(NOW.getTime() + 61 * DAY) },
    );
    expect(over.body.earlyListing).toEqual({
      state: { kind: "lapsed", expiredAt: new Date(NOW.getTime() + 60 * DAY) },
      periodsUsed: 1,
    });
  });

  it("revoke ends a running permission at once and refuses when none runs", async () => {
    const s = await shelter({ verification: withVisit("pending") });
    expect((await revoke(s.id)).body.data).toEqual({ reason: "not_running" });
    await allow(s.id);
    expect((await revoke(s.id)).status).toBe(200);
    expect(await sinceOf(s.id)).toBeNull();
    expect(await history(s.id)).toContainEqual({
      kind: "early_listing_revoked",
      at: NOW,
      moderatorId: OPERATOR,
    });
    expect((await revoke(s.id)).body.data).toEqual({ reason: "not_running" });
    // Revoked is not lapsed: a later re-allow is the second period and needs its note.
    expect((await allow(s.id)).body.data).toEqual({ reason: "note_required" });
  });

  it("start_review keeps the permission; reject clears it, recording a lapse only if one happened", async () => {
    const kept = await shelter({ verification: withVisit("pending") });
    await allow(kept.id);
    expect((await call("registry.verification.startReview", { shelterId: kept.id })).status).toBe(
      200,
    );
    expect(await sinceOf(kept.id)).toEqual(NOW);
    expect((await reload(kept.id)).verification.status).toBe("under_review");

    // Rejecting while it still runs: cleared, no lapse line.
    const rejected = await call("registry.verification.reject", {
      shelterId: kept.id,
      reason: { code: "spam", note: "Ні" },
    });
    expect(rejected.status).toBe(200);
    expect(await sinceOf(kept.id)).toBeNull();
    expect(await kinds(kept.id)).toEqual(["early_listing_allowed", "verification", "verification"]);

    // Rejecting after it ran out: cleared, and the lapse is on record at its expiry.
    const lapsed = await shelter({ verification: withVisit("under_review") });
    await allow(lapsed.id);
    await call(
      "registry.verification.reject",
      { shelterId: lapsed.id, reason: { code: "spam", note: "Ні" } },
      { now: new Date(NOW.getTime() + 70 * DAY) },
    );
    expect(await sinceOf(lapsed.id)).toBeNull();
    expect(await history(lapsed.id)).toContainEqual({
      kind: "early_listing_lapsed",
      at: new Date(NOW.getTime() + 60 * DAY),
    });
  });

  it("an evidence add leaves the permission alone", async () => {
    const s = await shelter({ verification: withVisit("pending") });
    await allow(s.id);
    const added = await call("registry.verification.addEvidence", {
      shelterId: s.id,
      evidence: [{ kind: "bank_account_holder", holderName: "ГО Лапа" }],
    });
    expect(added.status).toBe(200);
    expect(await sinceOf(s.id)).toEqual(NOW);
  });

  it("is the operator's alone: a shelter admin can neither allow nor revoke", async () => {
    const s = await shelter({ verification: withVisit("pending") });
    const asAdmin: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
      shelterId: s.id,
    };
    for (const path of ["registry.earlyListing.allow", "registry.earlyListing.revoke"]) {
      const refused = await call(path, { shelterId: s.id }, { principal: asAdmin });
      expect(refused.status).toBe(403);
    }
    expect(await sinceOf(s.id)).toBeNull();
    expect(await history(s.id)).toEqual([]);
  });
});

// ─── the shelter's own description (C1) ─────────────────────────────────────

describe("the shelter description: both write paths", () => {
  const ADMIN = "33333333-3333-4333-8333-333333333333" as ShelterAdminId;
  const adminOf = (shelterId: string): KabinetPrincipal => ({
    kind: "shelter_admin",
    shelterAdminId: ADMIN,
    shelterId: shelterId as never,
  });
  const text = (uk: string) => ({ uk, en: null });
  const byShelter = (shelterId: string, description: unknown, expectedVersion = 0) =>
    call<RegistryShelterView>(
      "shelter.profile.updateDescription",
      { description, expectedVersion },
      { principal: adminOf(shelterId) },
    );
  const byOperator = (shelterId: string, description: unknown, expectedVersion = 0) =>
    call<RegistryShelterView>("registry.shelters.updateProfile", {
      shelterId,
      expectedVersion,
      description,
    });

  it("accepts exactly 1,500 characters on both paths and refuses 1,501 with the fixed message", async () => {
    const s = await shelter();
    expect((await byShelter(s.id, text("я".repeat(1500)))).status).toBe(200);
    const t = await shelter();
    expect((await byOperator(t.id, text("я".repeat(1500)))).status).toBe(200);

    const u = await shelter();
    for (const refused of [
      await byShelter(u.id, text("я".repeat(1501))),
      await byOperator(u.id, text("я".repeat(1501))),
    ]) {
      expect(refused.status).toBe(400);
      expect(JSON.stringify(refused.body)).toContain(SHELTER_DESCRIPTION_TOO_LONG_MESSAGE);
    }
    expect((await reload(u.id)).description).toEqual(u.description);
    expect(await history(u.id)).toEqual([]);
  });

  it("null clears it on both paths, recording previous and next with the actor", async () => {
    const s = await shelter({ description: text("Опис притулку") });
    const cleared = await byShelter(s.id, null);
    expect(cleared.status).toBe(200);
    expect(cleared.body.description).toBeNull();
    expect((await reload(s.id)).description).toBeNull();

    const t = await shelter({ description: text("Опис притулку") });
    expect((await byOperator(t.id, null)).status).toBe(200);
    expect((await reload(t.id)).description).toBeNull();

    expect(await history(s.id)).toMatchObject([
      {
        kind: "description_changed",
        previous: text("Опис притулку"),
        next: null,
        actor: { kind: "shelter_admin", shelterAdminId: ADMIN },
      },
    ]);
    expect(await history(t.id)).toMatchObject([
      {
        kind: "description_changed",
        previous: text("Опис притулку"),
        next: null,
        actor: { kind: "moderator", moderatorId: OPERATOR },
      },
    ]);
  });

  it("adds a description to a shelter that has none, and an unchanged operator save records nothing", async () => {
    const s = await shelter({ description: null });
    expect((await byShelter(s.id, text("Новий опис"))).status).toBe(200);
    expect(await history(s.id)).toMatchObject([
      { kind: "description_changed", previous: null, next: text("Новий опис") },
    ]);
    const again = await byOperator(s.id, text("Новий опис"), 1);
    expect(again.status).toBe(200);
    expect(await history(s.id)).toHaveLength(1);
    expect((await reload(s.id)).version).toBe(1);
  });

  it("drops a stale English translation when the Ukrainian changes, on both paths", async () => {
    const stored = { uk: "Старий", en: { text: "Old", provenance: "human" as const } };
    const sent = { uk: "Новий", en: stored.en };
    const s = await shelter({ description: stored });
    expect((await byShelter(s.id, sent)).status).toBe(200);
    expect((await reload(s.id)).description).toEqual(text("Новий"));
    const t = await shelter({ description: stored });
    expect((await byOperator(t.id, sent)).status).toBe(200);
    expect((await reload(t.id)).description).toEqual(text("Новий"));
    const kept = await shelter({ description: stored });
    expect((await byShelter(kept.id, stored)).status).toBe(200);
    expect((await reload(kept.id)).description).toEqual(stored);
  });

  it("a create without a description stores none, whether absent or null", async () => {
    const { description: _dropped, ...without } = createInput();
    const absent = await call<RegistryShelterView>("registry.shelters.create", without);
    expect(absent.status).toBe(200);
    expect((await reload(absent.body.id)).description).toBeNull();
    const explicit = await call<RegistryShelterView>("registry.shelters.create", {
      ...createInput(),
      description: null,
      firstAdmin: { name: "Ірина", email: "iryna@example.org" },
    });
    expect(explicit.status).toBe(200);
    expect((await reload(explicit.body.id)).description).toBeNull();
  });

  it("a create over the cap is refused and creates nothing; at the cap it is stored", async () => {
    const over = await call("registry.shelters.create", {
      ...createInput(),
      description: text("я".repeat(1501)),
    });
    expect(over.status).toBe(400);
    expect(JSON.stringify(over.body)).toContain(SHELTER_DESCRIPTION_TOO_LONG_MESSAGE);
    expect(await db.select().from(shelters)).toHaveLength(0);
    const at = await call<RegistryShelterView>("registry.shelters.create", {
      ...createInput(),
      description: text("я".repeat(1500)),
    });
    expect(at.status).toBe(200);
  });

  it("CONFLICT, shelter first: the operator's stale save is refused and the shelter's text stays", async () => {
    const s = await shelter();
    expect((await byShelter(s.id, text("Від притулку"))).status).toBe(200);
    expect((await byOperator(s.id, text("Від оператора"), 0)).status).toBe(409);
    expect((await reload(s.id)).description).toEqual(text("Від притулку"));
    expect(await history(s.id)).toMatchObject([
      { kind: "description_changed", actor: { kind: "shelter_admin" } },
    ]);
  });

  it("CONFLICT, operator first: the shelter's stale save is refused and the operator's text stays", async () => {
    const s = await shelter();
    expect((await byOperator(s.id, text("Від оператора"))).status).toBe(200);
    expect((await byShelter(s.id, text("Від притулку"), 0)).status).toBe(409);
    expect((await reload(s.id)).description).toEqual(text("Від оператора"));
    expect(await history(s.id)).toMatchObject([
      { kind: "description_changed", actor: { kind: "moderator", moderatorId: OPERATOR } },
    ]);
  });

  it("a support view is refused the write and nothing changes", async () => {
    const s = await shelter();
    const support: KabinetPrincipal = {
      kind: "support_view",
      moderatorId: OPERATOR as ModeratorId,
      shelterId: s.id,
    };
    const result = await call(
      "shelter.profile.updateDescription",
      { description: text("Хтось інший"), expectedVersion: 0 },
      { principal: support },
    );
    expect(result.status).toBe(403);
    expect((await reload(s.id)).description).toEqual(s.description);
  });

  describe("a stored text over the cap (the first real shelter's merged text is longer)", () => {
    const longText = "я".repeat(1737);

    it("reads in full through the public, kabinet and registry views", async () => {
      const s = await shelter({ description: text(longText) });
      const pub = await publicCall<{ description: { uk: string } }>("shelters.byId", {
        shelterId: s.id,
      });
      expect(pub.status).toBe(200);
      expect(pub.body.description.uk).toBe(longText);
      const own = await call<{ description: { uk: string } }>(
        "shelter.profile.get",
        {},
        { principal: adminOf(s.id) },
      );
      expect(own.body.description.uk).toBe(longText);
      const registry = await call<{ description: { uk: string } }>("registry.shelters.byId", {
        shelterId: s.id,
      });
      expect(registry.body.description.uk).toBe(longText);
    });

    it("refuses a save at that length, accepts it trimmed, and never blocks a contacts save", async () => {
      const s = await shelter({ description: text(longText) });
      expect((await byShelter(s.id, text(longText))).status).toBe(400);
      expect((await byOperator(s.id, text(longText))).status).toBe(400);
      const contact = { primary: { kind: "telegram", handle: "lapa_shelter" }, additional: [] };
      const contacts = await call(
        "shelter.profile.updateContact",
        { contact, expectedVersion: 0 },
        { principal: adminOf(s.id) },
      );
      expect(contacts.status).toBe(200);
      expect((await reload(s.id)).description).toEqual(text(longText));
      expect((await byShelter(s.id, text(longText.slice(0, 1500)), 1)).status).toBe(200);
    });

    it("keeps the over-cap text readable in the operator history after a trim", async () => {
      const s = await shelter({ description: text(longText) });
      expect((await byOperator(s.id, text("Коротко"))).status).toBe(200);
      const operatorHistory = await call<{ items: { kind: string; previous: { uk: string } }[] }>(
        "registry.history.list",
        { shelterId: s.id, cursor: null, limit: 10 },
      );
      expect(operatorHistory.status).toBe(200);
      expect(operatorHistory.body.items[0]?.previous.uk).toBe(longText);
    });
  });

  it("an old freshness_sentence_changed line still reads in both histories", async () => {
    const s = await shelter();
    if (s.contact === null) throw new Error("the fixture shelter has a contact");
    // Nothing writes this kind any more; an entry from before is written straight to the log.
    const written = await kabinetShelterRepo(db).applyAudited({
      shelterId: s.id,
      expectedVersion: 0,
      change: { kind: "contact", contact: s.contact },
      entry: {
        kind: "freshness_sentence_changed",
        at: new Date("2026-10-01T00:00:00.000Z"),
        actor: { kind: "shelter_admin", shelterAdminId: ADMIN },
        previous: null,
        next: text("Оновлюємо щосуботи."),
      },
      historyId: "legacy-sentence",
      now: new Date("2026-10-01T00:00:00.000Z"),
    });
    expect(written).toEqual({ kind: "ok" });
    const own = await call<{ items: { kind: string }[] }>(
      "shelter.history.list",
      { cursor: null, limit: 10 },
      { principal: adminOf(s.id) },
    );
    expect(own.body.items.map((item) => item.kind)).toEqual(["freshness_sentence_changed"]);
    const operator = await call<{ items: { kind: string }[] }>("registry.history.list", {
      shelterId: s.id,
      cursor: null,
      limit: 10,
    });
    expect(operator.body.items.map((item) => item.kind)).toEqual(["freshness_sentence_changed"]);
  });
});

describe("registry.shelters.updateProfile: the weekly reminder switch", () => {
  const toggle = (shelterId: string, weeklyReminder: unknown, expectedVersion = 0) =>
    call<RegistryShelterView>("registry.shelters.updateProfile", {
      shelterId,
      expectedVersion,
      weeklyReminder,
    });

  it("turns the mail off with a timestamp and one operator-only history line, and back on", async () => {
    const s = await shelter();
    const off = await toggle(s.id, "off");
    expect(off.status).toBe(200);
    expect(off.body.freshnessReminderOffAt).toEqual(NOW);
    expect(off.body.version).toBe(1);
    expect((await reload(s.id)).freshnessReminderOffAt).toEqual(NOW);
    const on = await toggle(s.id, "on", 1);
    expect(on.status).toBe(200);
    expect(on.body.freshnessReminderOffAt).toBeNull();
    expect((await reload(s.id)).freshnessReminderOffAt).toBeNull();
    // Both lines carry the same instant, so the order between them is not asserted.
    const lines = await history(s.id);
    expect(lines).toHaveLength(2);
    expect(lines).toEqual(
      expect.arrayContaining([
        { kind: "freshness_reminder_changed", at: NOW, moderatorId: OPERATOR, off: false },
        { kind: "freshness_reminder_changed", at: NOW, moderatorId: OPERATOR, off: true },
      ]),
    );
  });

  it("asking for the state it is already in changes nothing and records nothing", async () => {
    const s = await shelter();
    expect((await toggle(s.id, "on")).body.version).toBe(0);
    await toggle(s.id, "off");
    const again = await toggle(s.id, "off", 1);
    expect(again.status).toBe(200);
    expect(again.body.version).toBe(1);
    expect(await history(s.id)).toHaveLength(1);
  });

  it("is refused on a stale version, a bad value, and to anyone but the operator", async () => {
    const s = await shelter();
    expect((await toggle(s.id, "off", 7)).status).toBe(409);
    expect((await toggle(s.id, "sometimes")).status).toBe(400);
    expect((await reload(s.id)).freshnessReminderOffAt).toBeNull();
    const shelterAdmin: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: "33333333-3333-4333-8333-333333333333" as never,
      shelterId: s.id,
    };
    const refused = await call(
      "registry.shelters.updateProfile",
      {
        shelterId: s.id,
        expectedVersion: 0,
        weeklyReminder: "off",
      },
      { principal: shelterAdmin },
    );
    expect(refused.status).toBe(403);
    expect((await reload(s.id)).freshnessReminderOffAt).toBeNull();
  });

  it("the shelter's own history never shows it", async () => {
    const s = await shelter();
    await toggle(s.id, "off");
    const own = await call<{ items: { kind: string }[] }>(
      "shelter.history.list",
      { cursor: null, limit: 20 },
      {
        principal: {
          kind: "shelter_admin",
          shelterAdminId: "33333333-3333-4333-8333-333333333333" as never,
          shelterId: s.id,
        },
      },
    );
    expect(own.body.items.map((item) => item.kind)).not.toContain("freshness_reminder_changed");
  });
});

// ─── «Видалити притулок» (owner, 2026-11-20) ───────────────────────────────

describe("registry.shelters.deletionCounts / delete", () => {
  const grant = () =>
    db.insert(superAdmins).values({ id: crypto.randomUUID(), userId: OPERATOR, grantedAt: NOW });
  const counts = (shelterId: string, principal?: KabinetPrincipal) =>
    call<{ animals: number; published: number; admins: number }>(
      "registry.shelters.deletionCounts",
      { shelterId },
      principal === undefined ? {} : { principal },
    );
  const remove = (
    shelterId: string,
    typedName: string,
    shown: { animals: number; published: number; admins: number },
    principal?: KabinetPrincipal,
  ) =>
    call<{ kind: string; name?: string; counts?: unknown }>(
      "registry.shelters.delete",
      { shelterId, typedName, counts: shown },
      principal === undefined ? {} : { principal },
    );

  it("counts the cards, the published ones and the admins, then deletes with the name typed", async () => {
    await grant();
    const s = await shelter({ displayName: "Лапа допомоги" });
    await animalRepo(db).insert(makeAnimal({ shelterId: s.id }), cityId as never);
    const shown = await counts(s.id);
    expect(shown.body).toEqual({ animals: 1, published: 1, admins: 0 });

    const done = await remove(s.id, " Лапа допомоги ", shown.body);

    expect(done.body).toEqual({ kind: "deleted", name: "Лапа допомоги" });
    expect(await shelterRepo(db).findById(s.id)).toBeNull();
    expect((await counts(s.id)).status).toBe(404);
  });

  it("answers counts_changed with fresh numbers when an animal arrived after the dialog counted", async () => {
    await grant();
    const s = await shelter({ displayName: "Лапа допомоги" });
    const shown = await counts(s.id);
    await animalRepo(db).insert(makeAnimal({ shelterId: s.id }), cityId as never);

    const refused = await remove(s.id, "Лапа допомоги", shown.body);

    expect(refused.body).toEqual({
      kind: "counts_changed",
      counts: { animals: 1, published: 1, admins: 0 },
    });
    expect(await shelterRepo(db).findById(s.id)).not.toBeNull();
  });

  it("answers name_mismatch for any other name, and deletes nothing", async () => {
    await grant();
    const s = await shelter({ displayName: "Лапа допомоги" });
    const shown = await counts(s.id);
    expect((await remove(s.id, "лапа допомоги", shown.body)).body).toEqual({
      kind: "name_mismatch",
    });
    expect(await shelterRepo(db).findById(s.id)).not.toBeNull();
  });

  it("refuses a shelter admin and a support view at the handler, before anything is read", async () => {
    await grant();
    const s = await shelter({ displayName: "Лапа допомоги" });
    const shown = { animals: 0, published: 0, admins: 0 };
    const principals: KabinetPrincipal[] = [
      {
        kind: "shelter_admin",
        shelterAdminId: "33333333-3333-4333-8333-333333333333" as ShelterAdminId,
        shelterId: s.id,
      },
      { kind: "support_view", moderatorId: OPERATOR as ModeratorId, shelterId: s.id },
    ];
    for (const principal of principals) {
      expect((await counts(s.id, principal)).status, principal.kind).toBe(403);
      expect((await remove(s.id, "Лапа допомоги", shown, principal)).status, principal.kind).toBe(
        403,
      );
    }
    expect(await shelterRepo(db).findById(s.id)).not.toBeNull();
  });

  it("answers 404 for a shelter that isn't there", async () => {
    await grant();
    const gone = crypto.randomUUID();
    expect((await counts(gone)).status).toBe(404);
    expect((await remove(gone, "Лапа", { animals: 0, published: 0, admins: 0 })).status).toBe(404);
  });
});
