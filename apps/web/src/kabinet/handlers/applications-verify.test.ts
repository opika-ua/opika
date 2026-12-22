import { randomUUID } from "node:crypto";
import { apiErrors } from "@opika/contracts";
import { cityRepo, funnelRepo, kabinetShelterRepo, shelterRepo } from "@opika/db/repos";
import { authUser } from "@opika/db/schema";
import { makeCity, makeShelter, setupTestDatabase, truncateAll } from "@opika/db/test";
import {
  type CityId,
  type Edrpou,
  type ModeratorId,
  type Shelter,
  type ShelterAdminId,
  type ShelterId,
  testOnlyLocationPolicy,
} from "@opika/domain";
import { createORPCErrorConstructorMap } from "@orpc/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { inMemoryRateLimiter } from "../../api/rate-limit";
import { fromRpcBody, toRpcBody } from "../../api/test-harness";
import { SHELTER_WRITE_POLICY } from "../access";
import type { KabinetPrincipal } from "../actor";
import { kabinetBeaconBody } from "../beacon-paths";
import { capturingInvitationSender } from "../email-senders";
import { type HistoryLine, planEventIntents } from "../notify/intents";
import { fakeMail } from "../notify/test-utils/fixtures";
import { capturingPasswordMail } from "../password-mail";
import type { TransactionalMail } from "../registration/registration-mail";
import { handleKabinetRpc } from "../rpc-route";
import { roomyCitySearch } from "../test-city-search";
import { TEST_SESSION_COOKIE } from "../test-session-cookie";
import { applicationsAccept } from "./applications";
import {
  type AcceptAndVerifyDeps,
  type AcceptAndVerifyInput,
  applicationsAcceptAndVerify,
} from "./applications-verify";

/**
 * «Схвалити й підтвердити» (owner, 2026-12-22): an application to `verified` in one write, the
 * separate steps' history lines, one «verified» mail, and a decision key that makes a repeat (the
 * timer, then the tab-close beacon) write and mail nothing twice.
 */

let db: Awaited<ReturnType<typeof setupTestDatabase>>["db"];
let cleanup: () => Promise<void>;

beforeAll(async () => {
  ({ db, cleanup } = await setupTestDatabase());
});
afterAll(async () => cleanup?.());

const NOW = new Date("2026-12-22T10:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const OPERATOR = "0ec0ec0e-0000-4000-8000-000000000001" as ModeratorId;
const LINK = "https://www.instagram.com/lapa_help/";
const POLICY = testOnlyLocationPolicy(process.env.NODE_ENV, "applications-verify-test");
const errors = createORPCErrorConstructorMap({
  CONFLICT: apiErrors.CONFLICT,
  NOT_FOUND: apiErrors.NOT_FOUND,
  VERIFIED_DATA_MISSING: apiErrors.VERIFIED_DATA_MISSING,
  EVIDENCE_INSUFFICIENT: apiErrors.EVIDENCE_INSUFFICIENT,
});

let cityId: CityId;
let handed: HistoryLine[][];
let provider: ReturnType<typeof fakeMail>;
let sends: Promise<unknown>[];

beforeEach(async () => {
  await truncateAll(db);
  const city = makeCity();
  await cityRepo(db).insert(city);
  cityId = city.id;
  handed = [];
  provider = fakeMail();
  sends = [];
});

const deps = (): AcceptAndVerifyDeps => ({
  db,
  now: NOW,
  newId: () => randomUUID(),
  notify: (_shelter, lines) => {
    handed.push([...lines]);
  },
});

/** The real send-once path for the accept's own «pending» mail, which this path must not send. */
const transactional = (): TransactionalMail => ({
  mail: {
    deps: { db, mail: provider.mail, now: () => NOW, log: () => {} },
    baseURL: "https://example.org",
    operatorName: "Олексій",
  },
  schedule: (work) => {
    sends.push(work());
  },
});

const raw = (strings: TemplateStringsArray, ...values: unknown[]) =>
  (
    db as unknown as { $client: (s: TemplateStringsArray, ...v: unknown[]) => Promise<unknown> }
  ).$client(strings, ...values);

async function application(
  input: { confirmed?: boolean; withLink?: boolean } = {},
): Promise<{ id: ShelterId; version: number }> {
  const appliedAt = new Date(NOW.getTime() - HOUR);
  const items = input.withLink === false ? [] : [{ kind: "public_link" as const, url: LINK }];
  const shelter = makeShelter({
    publicLocation: { ...makeShelter().publicLocation, cityId },
    displayName: "Лапа допомоги",
    verification: { status: "application", appliedAt, evidence: { items, submittedAt: appliedAt } },
  } as never);
  await shelterRepo(db).insert(shelter);
  const registrant = randomUUID();
  await db.insert(authUser).values({
    id: registrant,
    name: "Олена",
    email: "lapa@example.org",
    emailVerified: input.confirmed ?? true,
    createdAt: NOW,
    updatedAt: NOW,
  });
  await raw`UPDATE shelters SET registrant_user_id = ${registrant} WHERE id = ${shelter.id}`;
  return { id: shelter.id, version: shelter.version };
}

const EDRPOU = "12345678" as Edrpou;

const verifyInput = (
  app: { id: ShelterId; version: number },
  overrides: Partial<AcceptAndVerifyInput> = {},
): AcceptAndVerifyInput => ({
  shelterId: app.id,
  expectedVersion: app.version,
  idempotencyKey: randomUUID(),
  legalEntity: {
    kind: "registered_ngo",
    legalName: "ГО «Лапа допомоги»",
    edrpou: EDRPOU,
    registeredOn: "2021-03-15",
  },
  street: "вул. Липова, 3",
  openSourcesChecked: true,
  ...overrides,
});

const historyOf = (id: ShelterId) => kabinetShelterRepo(db).historyOf(id);
const intentsOf = (lines: readonly HistoryLine[], shelter: Shelter) =>
  planEventIntents(shelter, lines).map((intent) => intent.kind);

describe("registry.applications.acceptAndVerify", () => {
  it("ends verified with the separate steps' lines in order, one «verified» mail and no other", async () => {
    const app = await application();
    const before = (await shelterRepo(db).findById(app.id)) as Shelter;
    const result = await applicationsAcceptAndVerify(
      deps(),
      OPERATOR,
      POLICY,
      verifyInput(app),
      errors,
    );
    expect(result).toEqual({ kind: "decided", status: "verified" });

    const shelter = await shelterRepo(db).findById(app.id);
    expect(shelter?.verification.status).toBe("verified");
    expect(shelter?.earlyListingSince).toBeNull();
    expect(shelter?.legalEntity).toEqual({
      kind: "registered_ngo",
      legalName: "ГО «Лапа допомоги»",
      edrpou: EDRPOU,
      registeredAt: new Date("2021-03-15T00:00:00.000Z"),
    });
    expect(shelter?.premises).toMatchObject({
      kind: "address",
      address: { line1: "вул. Липова, 3", cityId, coordinates: null },
    });
    expect(shelter?.verification.evidence.items.map((item) => item.kind)).toEqual([
      "public_link",
      "edrpou_registration",
      "open_sources_review",
    ]);
    const openSources = shelter?.verification.evidence.items.find(
      (item) => item.kind === "open_sources_review",
    );
    expect(openSources).toMatchObject({
      pages: [LINK],
      registry: null,
      checkedAt: new Date("2026-12-22T00:00:00.000Z"),
      checkedBy: OPERATOR,
    });

    // Newest first on read; oldest first is the order the steps ran in.
    const history = (await historyOf(app.id)).reverse();
    expect(
      history.map((entry) =>
        entry.kind === "verification" ? `verification:${entry.event.type}` : entry.kind,
      ),
    ).toEqual([
      "verification:accept_application",
      "verification:start_review",
      "verified_data_changed",
      "premises_changed",
      "evidence_added",
      "verification:approve",
    ]);
    expect(history[4]).toMatchObject({
      items: [{ kind: "edrpou_registration" }, { kind: "open_sources_review" }],
      statusAt: "under_review",
    });

    expect(handed).toHaveLength(1);
    expect(intentsOf(handed[0] ?? [], before)).toEqual(["approved"]);
    expect((await funnelRepo(db).countsSince(NOW)).approved).toBe(1);
  });

  it("takes a ФОП on its ЄДР entry and open sources, with no registration date", async () => {
    const app = await application();
    const result = await applicationsAcceptAndVerify(
      deps(),
      OPERATOR,
      POLICY,
      verifyInput(app, {
        legalEntity: { kind: "sole_proprietor", legalName: "ФОП Коваль О. І.", edrpou: EDRPOU },
      }),
      errors,
    );
    expect(result).toEqual({ kind: "decided", status: "verified" });
    expect((await shelterRepo(db).findById(app.id))?.legalEntity).toEqual({
      kind: "sole_proprietor",
      legalName: "ФОП Коваль О. І.",
      edrpou: EDRPOU,
    });
  });

  it("allows no early listing: the column stays NULL and no allow line is written", async () => {
    const app = await application();
    await applicationsAcceptAndVerify(deps(), OPERATOR, POLICY, verifyInput(app), errors);
    const [row] = await db.query.shelters.findMany({ where: (t, { eq }) => eq(t.id, app.id) });
    expect(row?.earlyListingSince).toBeNull();
    expect((await historyOf(app.id)).some((entry) => entry.kind === "early_listing_allowed")).toBe(
      false,
    );
    expect(await kabinetShelterRepo(db).earlyListingPeriodsUsed(app.id)).toBe(0);
  });

  it("is refused while the email is unconfirmed (D1), and writes and hands over nothing", async () => {
    const app = await application({ confirmed: false });
    const result = await applicationsAcceptAndVerify(
      deps(),
      OPERATOR,
      POLICY,
      verifyInput(app),
      errors,
    );
    expect(result).toEqual({ kind: "email_unconfirmed" });
    expect((await shelterRepo(db).findById(app.id))?.verification.status).toBe("application");
    expect(await historyOf(app.id)).toEqual([]);
    expect(handed).toEqual([]);
  });

  it.each([
    ["the open sources unticked", { openSourcesChecked: false }, {}],
    ["no link on the application", {}, { withLink: false }],
  ] as const)("%s: approvalGaps refuses it and nothing is written", async (_label, input, app) => {
    const shelter = await application(app);
    const refused = await applicationsAcceptAndVerify(
      deps(),
      OPERATOR,
      POLICY,
      verifyInput(shelter, input),
      errors,
    ).catch((error: unknown) => error);
    expect(refused).toMatchObject({
      code: "EVIDENCE_INSUFFICIENT",
      data: { gaps: [{ rule: "any_of", kinds: ["site_visit", "open_sources_review"] }] },
    });
    expect((await shelterRepo(db).findById(shelter.id))?.verification.status).toBe("application");
    expect(await historyOf(shelter.id)).toEqual([]);
    expect(handed).toEqual([]);
  });

  it("a stale version is CONFLICT, and nothing is written", async () => {
    const app = await application();
    await expect(
      applicationsAcceptAndVerify(
        deps(),
        OPERATOR,
        POLICY,
        verifyInput(app, { expectedVersion: app.version + 1 }),
        errors,
      ),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await shelterRepo(db).findById(app.id))?.verification.status).toBe("application");
    expect(await historyOf(app.id)).toEqual([]);
    expect(handed).toEqual([]);
  });

  it("the same key twice is one decision: one set of lines, one hand-over, the same answer", async () => {
    const app = await application();
    const input = verifyInput(app);
    const first = await applicationsAcceptAndVerify(deps(), OPERATOR, POLICY, input, errors);
    const second = await applicationsAcceptAndVerify(deps(), OPERATOR, POLICY, input, errors);
    expect(second).toEqual(first);
    expect(await historyOf(app.id)).toHaveLength(6);
    expect(handed).toHaveLength(1);
    expect((await funnelRepo(db).countsSince(NOW)).approved).toBe(1);
  });

  it("the same key twice at once (timer and beacon racing) is still one decision", async () => {
    const app = await application();
    const input = verifyInput(app);
    const results = await Promise.all([
      applicationsAcceptAndVerify(deps(), OPERATOR, POLICY, input, errors),
      applicationsAcceptAndVerify(deps(), OPERATOR, POLICY, input, errors),
    ]);
    expect(results).toEqual([
      { kind: "decided", status: "verified" },
      { kind: "decided", status: "verified" },
    ]);
    expect(await historyOf(app.id)).toHaveLength(6);
    expect(handed).toHaveLength(1);
  });

  it("a different decision after it answers already_decided and writes nothing", async () => {
    const app = await application();
    await applicationsAcceptAndVerify(deps(), OPERATOR, POLICY, verifyInput(app), errors);
    const again = await applicationsAcceptAndVerify(
      deps(),
      OPERATOR,
      POLICY,
      verifyInput(app),
      errors,
    );
    expect(again).toEqual({ kind: "already_decided", status: "verified" });
    expect(await historyOf(app.id)).toHaveLength(6);
    expect(handed).toHaveLength(1);
  });

  it("a key that landed as another decision (a plain accept) is CONFLICT, not a replay", async () => {
    const app = await application();
    const input = verifyInput(app);
    const accepted = await applicationsAccept(
      { db, now: NOW, newId: () => randomUUID(), transactionalMail: null },
      OPERATOR,
      { shelterId: app.id, expectedVersion: app.version, idempotencyKey: input.idempotencyKey },
      errors,
    );
    expect(accepted).toEqual({ kind: "decided", status: "pending" });
    await expect(
      applicationsAcceptAndVerify(deps(), OPERATOR, POLICY, input, errors),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await shelterRepo(db).findById(app.id))?.verification.status).toBe("pending");
    expect(await historyOf(app.id)).toHaveLength(2);
    expect(handed).toEqual([]);
  });

  it("a key on a stored line that fails the schema is refused, never taken as landed", async () => {
    const app = await application();
    const input = verifyInput(app);
    // Shaped like the approve line `recordsDecision` looks for, but missing its at, from and to.
    const malformed = JSON.stringify({ kind: "verification", event: { type: "approve" } });
    await raw`INSERT INTO shelter_history (id, shelter_id, kind, at, entry)
      VALUES (${input.idempotencyKey}, ${app.id}, 'verification', ${NOW.toISOString()}::timestamptz, ${malformed}::text::jsonb)`;
    await expect(
      applicationsAcceptAndVerify(deps(), OPERATOR, POLICY, input, errors),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await shelterRepo(db).findById(app.id))?.verification.status).toBe("application");
    expect(handed).toEqual([]);
  });

  it("a key already used on another shelter is CONFLICT, and nothing is written", async () => {
    const one = await application();
    const input = verifyInput(one);
    await applicationsAcceptAndVerify(deps(), OPERATOR, POLICY, input, errors);
    const other = makeShelter({
      publicLocation: { ...makeShelter().publicLocation, cityId },
    } as never);
    await shelterRepo(db).insert(other);
    await expect(
      applicationsAcceptAndVerify(
        deps(),
        OPERATOR,
        POLICY,
        { ...input, shelterId: other.id, expectedVersion: other.version },
        errors,
      ),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await historyOf(other.id)).toEqual([]);
  });
});

describe("registry.applications.accept with a decision key", () => {
  it("the same key twice: one decision, one «pending» mail, the same answer", async () => {
    const app = await application();
    const input = { shelterId: app.id, expectedVersion: app.version, idempotencyKey: randomUUID() };
    const accept = () =>
      applicationsAccept(
        { db, now: NOW, newId: () => randomUUID(), transactionalMail: transactional() },
        OPERATOR,
        input,
        errors,
      );
    expect(await accept()).toEqual({ kind: "decided", status: "pending" });
    expect(await accept()).toEqual({ kind: "decided", status: "pending" });
    expect(await historyOf(app.id)).toHaveLength(2);
    await Promise.all(sends);
    expect(provider.sent).toHaveLength(1);
  });
});

describe("through the served route", () => {
  const limiters = {
    perUser: inMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10_000 }),
    perIp: inMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10_000 }),
  };
  const asOperator: KabinetPrincipal = { kind: "super_admin", moderatorId: OPERATOR };

  async function post(
    path: string,
    body: string,
    headers: Record<string, string>,
    principal: KabinetPrincipal = asOperator,
  ) {
    const response = await handleKabinetRpc(
      new Request(`http://localhost/api/kabinet/${path}`, {
        method: "POST",
        headers: { origin: "http://localhost", cookie: TEST_SESSION_COOKIE, ...headers },
        body,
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
        resolve: async () => ({ principal, userId: OPERATOR, db, cursorSecret: "test-cursor" }),
        limiters,
        ip: "203.0.113.1",
        now: NOW,
        newId: () => randomUUID(),
        operatorDisplayName: "Олексій",
        locationPolicy: POLICY,
        production: false,
        shelterWrites: SHELTER_WRITE_POLICY,
        citySearch: roomyCitySearch(),
        notify: (_shelter, lines) => {
          handed.push([...lines]);
        },
        transactionalMail: () => transactional(),
      },
    );
    const text = await response.text();
    return { status: response.status, body: response.ok ? fromRpcBody(JSON.parse(text)) : text };
  }
  const json = (path: string, input: unknown, principal?: KabinetPrincipal) =>
    post(path, JSON.stringify(toRpcBody(input)), { "content-type": "application/json" }, principal);
  /** What `navigator.sendBeacon(url, string)` sends: the same-origin Origin, text/plain. */
  const beacon = (path: string, input: Record<string, unknown>, origin = "http://localhost") =>
    post(path, kabinetBeaconBody(input), {
      "content-type": "text/plain;charset=UTF-8",
      origin,
    });

  const wire = (app: { id: ShelterId; version: number }) => {
    const { legalEntity, ...rest } = verifyInput(app);
    return { ...rest, legalEntity };
  };

  it("operator only: a shelter admin is refused and nothing moves", async () => {
    const app = await application();
    const admin: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: randomUUID() as ShelterAdminId,
      shelterId: app.id,
    };
    const refused = await json("registry/applications/acceptAndVerify", wire(app), admin);
    expect(refused.status).toBe(403);
    expect((await shelterRepo(db).findById(app.id))?.verification.status).toBe("application");
  });

  it("the timer's call and then the tab-close beacon: one decision, one mail, the «pending» one never", async () => {
    const app = await application();
    const input = wire(app);
    const sent = await json("registry/applications/acceptAndVerify", input);
    expect(sent).toEqual({ status: 200, body: { kind: "decided", status: "verified" } });
    const again = await beacon("registry/applications/acceptAndVerify", input);
    expect(again).toEqual({ status: 200, body: { kind: "decided", status: "verified" } });
    expect(await historyOf(app.id)).toHaveLength(6);
    expect(handed).toHaveLength(1);
    await Promise.all(sends);
    expect(provider.sent).toEqual([]);
  });

  it("a beacon alone passes the Origin and session checks and lands the decision", async () => {
    const app = await application();
    const landed = await beacon("registry/applications/accept", {
      shelterId: app.id,
      expectedVersion: app.version,
      idempotencyKey: randomUUID(),
    });
    expect(landed).toEqual({ status: 200, body: { kind: "decided", status: "pending" } });
  });

  it("a beacon from another site is refused before anything is read", async () => {
    const app = await application();
    const refused = await beacon(
      "registry/applications/acceptAndVerify",
      wire(app),
      "https://evil.example",
    );
    expect(refused.status).toBe(403);
    expect(await historyOf(app.id)).toEqual([]);
  });

  it("text/plain anywhere else stays unread as JSON: the relabel is for the beacon paths only", async () => {
    const app = await application();
    const refused = await beacon("registry/applications/reject", {
      shelterId: app.id,
      expectedVersion: app.version,
      reason: { code: "duplicate_submission", note: null },
    });
    expect(refused.status).toBe(400);
    expect(await historyOf(app.id)).toEqual([]);
  });

  it.each([
    [
      "an initiative",
      { legalEntity: { kind: "unregistered_initiative", contactPersonName: "Олена" } },
    ],
    ["no ЄДРПОУ", { legalEntity: { kind: "sole_proprietor", legalName: "ФОП Коваль О. І." } }],
    ["a blank street", { street: "   " }],
  ])("%s is refused by the input, and nothing is written", async (_label, override) => {
    const app = await application();
    const refused = await json("registry/applications/acceptAndVerify", {
      ...wire(app),
      ...override,
    });
    expect(refused.status).toBe(400);
    expect(await historyOf(app.id)).toEqual([]);
  });

  const proposing = async () => {
    const shelter = makeShelter({
      publicLocation: { ...makeShelter().publicLocation, cityId },
      verification: {
        status: "verified",
        verifiedAt: NOW,
        verifiedBy: OPERATOR,
        evidence: { items: [], submittedAt: NOW },
      },
      pendingDonation: {
        link: { url: "https://send.monobank.ua/jar/abc", provider: "monobank_jar" },
        proposedAt: NOW,
        proposedBy: randomUUID() as ShelterAdminId,
      },
    } as never);
    await shelterRepo(db).insert(shelter);
    return shelter;
  };

  it("donation approve with a key: the same key twice is one decision and one hand-over", async () => {
    const shelter = await proposing();
    const input = {
      shelterId: shelter.id,
      expectedVersion: shelter.version,
      idempotencyKey: randomUUID(),
    };
    expect((await json("registry/donation/approve", input)).status).toBe(200);
    expect((await beacon("registry/donation/approve", input)).status).toBe(200);
    const lines = await historyOf(shelter.id);
    expect(lines.map((entry) => entry.kind)).toEqual(["donation_decided"]);
    expect(handed).toHaveLength(1);
    expect((await shelterRepo(db).findById(shelter.id))?.donation?.url).toBe(
      "https://send.monobank.ua/jar/abc",
    );
  });

  it("donation approve: the same key racing itself (timer and beacon) is one decision, both 200", async () => {
    const shelter = await proposing();
    const input = {
      shelterId: shelter.id,
      expectedVersion: shelter.version,
      idempotencyKey: randomUUID(),
    };
    const [one, two] = await Promise.all([
      json("registry/donation/approve", input),
      beacon("registry/donation/approve", input),
    ]);
    expect([one.status, two.status]).toEqual([200, 200]);
    expect((await historyOf(shelter.id)).map((entry) => entry.kind)).toEqual(["donation_decided"]);
    expect(handed).toHaveLength(1);
  });
});
