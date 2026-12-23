import { randomUUID } from "node:crypto";
import { apiErrors } from "@opika/contracts";
import { cityRepo, funnelRepo, kabinetShelterRepo, shelterRepo } from "@opika/db/repos";
import { authUser } from "@opika/db/schema";
import { makeCity, makeShelter, setupTestDatabase, truncateAll } from "@opika/db/test";
import {
  type CityId,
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
 * The queue's one-click verify (owner, 2026-12-22; one click since 2026-12-23): an application to
 * `verified` in one write, the form alone and one open-sources check, the separate steps' history
 * lines, one «verified» mail, and a decision key that makes a repeat (the timer, then the
 * tab-close beacon) write and mail nothing twice.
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

/**
 * A self-registered application as it arrives: no legal entity, no premises, the city alone.
 * `onFile` keeps the fixture's full registered NGO at an address (an operator's S4 edit).
 */
async function application(
  input: { confirmed?: boolean; withLink?: boolean; onFile?: boolean } = {},
): Promise<{ id: ShelterId; version: number }> {
  const appliedAt = new Date(NOW.getTime() - HOUR);
  const items = input.withLink === false ? [] : [{ kind: "public_link" as const, url: LINK }];
  const asRegistered = input.onFile
    ? { publicLocation: { ...makeShelter().publicLocation, cityId } }
    : {
        legalEntity: null,
        premises: { kind: "not_recorded" },
        publicLocation: { precision: "city", cityId, district: null },
      };
  const shelter = makeShelter({
    ...asRegistered,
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

const verifyInput = (
  app: { id: ShelterId; version: number },
  overrides: Partial<AcceptAndVerifyInput> = {},
): AcceptAndVerifyInput => ({
  shelterId: app.id,
  expectedVersion: app.version,
  idempotencyKey: randomUUID(),
  legalForm: "registered_ngo",
  ...overrides,
});

/** The form alone, as the click records it. */
const FORM_ONLY = {
  registered_ngo: { kind: "registered_ngo", legalName: null, edrpou: null, registeredAt: null },
  sole_proprietor: { kind: "sole_proprietor", legalName: null, edrpou: null },
  unregistered_initiative: { kind: "unregistered_initiative", contactPersonName: null },
} as const;

const keyedLine = async (key: string) =>
  (await raw`SELECT kind, entry->'event'->>'type' AS event FROM shelter_history WHERE id = ${key}`) as {
    kind: string;
    event: string | null;
  }[];

const historyOf = (id: ShelterId) => kabinetShelterRepo(db).historyOf(id);
const intentsOf = (lines: readonly HistoryLine[], shelter: Shelter) =>
  planEventIntents(shelter, lines).map((intent) => intent.kind);

describe("registry.applications.acceptAndVerify", () => {
  it.each(["registered_ngo", "sole_proprietor", "unregistered_initiative"] as const)(
    "%s: verified on the form alone and one open-sources check, one «verified» mail",
    async (legalForm) => {
      const app = await application();
      const before = (await shelterRepo(db).findById(app.id)) as Shelter;
      const input = verifyInput(app, { legalForm });
      const result = await applicationsAcceptAndVerify(deps(), OPERATOR, input, errors);
      expect(result).toEqual({ kind: "decided", status: "verified" });

      const shelter = await shelterRepo(db).findById(app.id);
      expect(shelter?.verification.status).toBe("verified");
      expect(shelter?.earlyListingSince).toBeNull();
      expect(shelter?.legalEntity).toEqual(FORM_ONLY[legalForm]);
      // The premises stay as registered: none, the city alone.
      expect(shelter?.premises).toEqual({ kind: "not_recorded" });
      expect(shelter?.publicLocation).toEqual(before.publicLocation);
      expect(shelter?.verification.evidence.items.map((item) => item.kind)).toEqual([
        "public_link",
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
        "evidence_added",
        "verification:approve",
      ]);
      expect(history[2]).toMatchObject({
        change: { field: "legal_entity", previous: null, next: FORM_ONLY[legalForm] },
      });
      expect(history[3]).toMatchObject({
        items: [{ kind: "open_sources_review" }],
        statusAt: "under_review",
      });
      // The key is the approve line's id.
      expect(await keyedLine(input.idempotencyKey)).toEqual([
        { kind: "verification", event: "approve" },
      ]);

      expect(handed).toHaveLength(1);
      expect(intentsOf(handed[0] ?? [], before)).toEqual(["approved"]);
      expect((await funnelRepo(db).countsSince(NOW)).approved).toBe(1);
    },
  );

  it("keeps a form already on file of the same kind, and its premises, untouched", async () => {
    const app = await application({ onFile: true });
    const before = (await shelterRepo(db).findById(app.id)) as Shelter;
    await applicationsAcceptAndVerify(deps(), OPERATOR, verifyInput(app), errors);
    const shelter = await shelterRepo(db).findById(app.id);
    expect(shelter?.verification.status).toBe("verified");
    expect(shelter?.legalEntity).toEqual(before.legalEntity);
    expect(shelter?.premises).toEqual(before.premises);
    expect((await historyOf(app.id)).some((entry) => entry.kind === "verified_data_changed")).toBe(
      false,
    );
  });

  it.each([
    [
      "a registered NGO on file, the initiative clicked",
      { onFile: true },
      "unregistered_initiative",
    ],
    ["a registered NGO on file, the ФОП clicked", { onFile: true }, "sole_proprietor"],
  ] as const)(
    "another form on file is CONFLICT, never replaced: %s",
    async (_label, setup, legalForm) => {
      const app = await application(setup);
      const before = (await shelterRepo(db).findById(app.id)) as Shelter;
      const input = verifyInput(app, { legalForm });
      await expect(
        applicationsAcceptAndVerify(deps(), OPERATOR, input, errors),
      ).rejects.toMatchObject({ code: "CONFLICT" });
      const after = await shelterRepo(db).findById(app.id);
      expect(after?.verification.status).toBe("application");
      expect(after?.legalEntity).toEqual(before.legalEntity);
      expect(after?.version).toBe(before.version);
      expect(await historyOf(app.id)).toEqual([]);
      expect(await keyedLine(input.idempotencyKey)).toEqual([]);
      expect(handed).toEqual([]);
    },
  );

  it("an initiative on file in foster homes, the initiative clicked: kept, verified", async () => {
    const app = await application();
    const initiative = { kind: "unregistered_initiative", contactPersonName: "Олена" };
    await raw`UPDATE shelters SET legal_entity = ${JSON.stringify(initiative)}::jsonb, premises = 'foster_homes' WHERE id = ${app.id}`;
    const result = await applicationsAcceptAndVerify(
      deps(),
      OPERATOR,
      verifyInput(app, { legalForm: "unregistered_initiative" }),
      errors,
    );
    expect(result).toEqual({ kind: "decided", status: "verified" });
    const after = await shelterRepo(db).findById(app.id);
    expect(after?.legalEntity).toEqual(initiative);
    expect(after?.premises).toEqual({ kind: "foster_homes" });
  });

  it("allows no early listing: the column stays NULL and no allow line is written", async () => {
    const app = await application();
    await applicationsAcceptAndVerify(deps(), OPERATOR, verifyInput(app), errors);
    const [row] = await db.query.shelters.findMany({ where: (t, { eq }) => eq(t.id, app.id) });
    expect(row?.earlyListingSince).toBeNull();
    expect((await historyOf(app.id)).some((entry) => entry.kind === "early_listing_allowed")).toBe(
      false,
    );
    expect(await kabinetShelterRepo(db).earlyListingPeriodsUsed(app.id)).toBe(0);
  });

  it("is refused while the email is unconfirmed (D1), and writes and hands over nothing", async () => {
    const app = await application({ confirmed: false });
    const result = await applicationsAcceptAndVerify(deps(), OPERATOR, verifyInput(app), errors);
    expect(result).toEqual({ kind: "email_unconfirmed" });
    expect((await shelterRepo(db).findById(app.id))?.verification.status).toBe("application");
    expect(await historyOf(app.id)).toEqual([]);
    expect(handed).toEqual([]);
  });

  it("no link on the application: no check to record, so approvalGaps refuses it", async () => {
    const shelter = await application({ withLink: false });
    const refused = await applicationsAcceptAndVerify(
      deps(),
      OPERATOR,
      verifyInput(shelter),
      errors,
    ).catch((error: unknown) => error);
    expect(refused).toMatchObject({
      code: "EVIDENCE_INSUFFICIENT",
      data: {
        gaps: [
          { rule: "any_of", kinds: ["open_sources_review", "edrpou_registration"] },
          { rule: "any_of", kinds: ["site_visit", "open_sources_review"] },
        ],
      },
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
    const first = await applicationsAcceptAndVerify(deps(), OPERATOR, input, errors);
    const second = await applicationsAcceptAndVerify(deps(), OPERATOR, input, errors);
    expect(second).toEqual(first);
    expect(await historyOf(app.id)).toHaveLength(5);
    expect(handed).toHaveLength(1);
    expect((await funnelRepo(db).countsSince(NOW)).approved).toBe(1);
  });

  it("the same key twice at once (timer and beacon racing) is still one decision", async () => {
    const app = await application();
    const input = verifyInput(app);
    const results = await Promise.all([
      applicationsAcceptAndVerify(deps(), OPERATOR, input, errors),
      applicationsAcceptAndVerify(deps(), OPERATOR, input, errors),
    ]);
    expect(results).toEqual([
      { kind: "decided", status: "verified" },
      { kind: "decided", status: "verified" },
    ]);
    expect(await historyOf(app.id)).toHaveLength(5);
    expect(handed).toHaveLength(1);
  });

  it("a different decision after it answers already_decided and writes nothing", async () => {
    const app = await application();
    await applicationsAcceptAndVerify(deps(), OPERATOR, verifyInput(app), errors);
    const again = await applicationsAcceptAndVerify(deps(), OPERATOR, verifyInput(app), errors);
    expect(again).toEqual({ kind: "already_decided", status: "verified" });
    expect(await historyOf(app.id)).toHaveLength(5);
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
      applicationsAcceptAndVerify(deps(), OPERATOR, input, errors),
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
      applicationsAcceptAndVerify(deps(), OPERATOR, input, errors),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await shelterRepo(db).findById(app.id))?.verification.status).toBe("application");
    expect(handed).toEqual([]);
  });

  it("a key already used on another shelter is CONFLICT, and nothing is written", async () => {
    const one = await application();
    const input = verifyInput(one);
    await applicationsAcceptAndVerify(deps(), OPERATOR, input, errors);
    const other = makeShelter({
      publicLocation: { ...makeShelter().publicLocation, cityId },
    } as never);
    await shelterRepo(db).insert(other);
    await expect(
      applicationsAcceptAndVerify(
        deps(),
        OPERATOR,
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

  const wire = (app: { id: ShelterId; version: number }) => verifyInput(app);

  /** Owner's review, 2026-12-23: the applicant's own link is a lead, never evidence on its own. */
  it("S4's approve on a self-registered application holding only its public link is EVIDENCE_INSUFFICIENT", async () => {
    // The fixture's full registered NGO on file, so the evidence is what is measured.
    const app = await application({ onFile: true });
    await applicationsAccept(
      { db, now: NOW, newId: () => randomUUID(), transactionalMail: null },
      OPERATOR,
      { shelterId: app.id, expectedVersion: app.version, idempotencyKey: randomUUID() },
      errors,
    );
    expect((await json("registry/verification/startReview", { shelterId: app.id })).status).toBe(
      200,
    );
    const items = (await shelterRepo(db).findById(app.id))?.verification.evidence.items ?? [];
    expect(items.map((item) => item.kind)).toEqual(["public_link"]);
    const refused = await json("registry/verification/approve", { shelterId: app.id });
    expect(refused.status).toBe(422);
    expect(String(refused.body)).toContain("EVIDENCE_INSUFFICIENT");
    expect((await shelterRepo(db).findById(app.id))?.verification.status).toBe("under_review");
  });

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
    expect(await historyOf(app.id)).toHaveLength(5);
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
    ["an unknown form", { legalForm: "charity_fund" }],
    ["no form", { legalForm: undefined }],
    // #636's form fields: the input is strict, so they are refused, not dropped.
    ["the old street field", { street: "вул. Липова, 3" }],
    ["the old legal entity", { legalEntity: FORM_ONLY.registered_ngo }],
  ])("%s is refused by the input, and nothing is written", async (_label, override) => {
    const app = await application();
    const refused = await json("registry/applications/acceptAndVerify", {
      ...wire(app),
      ...override,
    });
    expect(refused.status).toBe(400);
    expect(await historyOf(app.id)).toEqual([]);
  });

  const proposing = async (legalEntity?: unknown) => {
    const shelter = makeShelter({
      ...(legalEntity === undefined ? {} : { legalEntity }),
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

  it.each([
    [
      "a registered form with no legal name",
      FORM_ONLY.registered_ngo,
      {
        kind: "registered_ngo",
        legalName: "ГО «Лапа допомоги»",
        edrpou: "12345678",
        registeredAt: new Date("2021-03-15T00:00:00.000Z"),
      },
    ],
    [
      "an initiative with no contact person",
      FORM_ONLY.unregistered_initiative,
      {
        kind: "unregistered_initiative",
        contactPersonName: "Олена",
      },
    ],
  ] as const)(
    "donation approve: %s is LEGAL_NAME_MISSING, then approved once it is written",
    async (_label, formOnly, full) => {
      const shelter = await proposing(formOnly);
      const refused = await json("registry/donation/approve", {
        shelterId: shelter.id,
        expectedVersion: shelter.version,
        idempotencyKey: randomUUID(),
      });
      expect(refused.status).toBe(409);
      expect(String(refused.body)).toContain("LEGAL_NAME_MISSING");
      expect(await historyOf(shelter.id)).toEqual([]);
      expect((await shelterRepo(db).findById(shelter.id))?.donation).toBeNull();

      const recorded = await json("registry/shelters/updateVerifiedData", {
        shelterId: shelter.id,
        expectedVersion: shelter.version,
        change: { field: "legal_entity", next: full },
      });
      expect(recorded.status).toBe(200);
      const after = await shelterRepo(db).findById(shelter.id);
      const approved = await json("registry/donation/approve", {
        shelterId: shelter.id,
        expectedVersion: after?.version,
        idempotencyKey: randomUUID(),
      });
      expect(approved.status).toBe(200);
      expect((await shelterRepo(db).findById(shelter.id))?.donation?.url).toBe(
        "https://send.monobank.ua/jar/abc",
      );
    },
  );

  it("the S4 editor stays strict: a legal entity with a null name is refused by the input", async () => {
    const shelter = await proposing();
    const refused = await json("registry/shelters/updateVerifiedData", {
      shelterId: shelter.id,
      expectedVersion: shelter.version,
      change: { field: "legal_entity", next: FORM_ONLY.registered_ngo },
    });
    expect(refused.status).toBe(400);
    expect(await historyOf(shelter.id)).toEqual([]);
  });
});
