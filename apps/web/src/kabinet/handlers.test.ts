import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { KabinetAnimalView, KabinetShelterView } from "@opika/contracts";
import {
  adopterRepo,
  animalRepo,
  cityRepo,
  kabinetShelterRepo,
  revealRepo,
  shelterRepo,
} from "@opika/db/repos";
import { shelterHistory } from "@opika/db/schema";
import {
  type AnimalFixtureOverrides,
  makeAdopter,
  makeAnimal,
  makeCity,
  makeDraftAnimal,
  makeReveal,
  makeShelter,
  setupTestDatabase,
  truncateAll,
} from "@opika/db/test";
import { type Animal, type Shelter, type ShelterAdminId, UNDO_WINDOW_MS } from "@opika/domain";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { inMemoryRateLimiter } from "../api/rate-limit";
import { fromRpcBody, toRpcBody } from "../api/test-harness";
import { SHELTER_WRITE_POLICY } from "./access";
import type { KabinetPrincipal } from "./actor";
import { capturingInvitationSender } from "./email-senders";
import { capturingPasswordMail } from "./password-mail";
import { KABINET_RATE_LIMITS, type KabinetLimiters } from "./rate-limits";
import { handleKabinetRpc } from "./rpc-route";
import { roomyCitySearch } from "./test-city-search";
import { TEST_SESSION_COOKIE } from "./test-session-cookie";

/**
 * What each shelter procedure does for its own shelter, through the served
 * router (the cross-tenant half is src/api/kabinet-cross-tenant.test.ts).
 */

let db: Awaited<ReturnType<typeof setupTestDatabase>>["db"];
let cleanup: () => Promise<void>;

beforeAll(async () => {
  ({ db, cleanup } = await setupTestDatabase());
});
afterAll(async () => cleanup?.());

const ADMIN = "33333333-3333-4333-8333-333333333333" as ShelterAdminId;
let shelter: Shelter;
let cityId: string;
let asAdmin: KabinetPrincipal;

beforeEach(async () => {
  await truncateAll(db);
  const city = makeCity();
  await cityRepo(db).insert(city);
  cityId = city.id;
  shelter = makeShelter({ publicLocation: { ...makeShelter().publicLocation, cityId: city.id } });
  await shelterRepo(db).insert(shelter);
  asAdmin = { kind: "shelter_admin", shelterAdminId: ADMIN, shelterId: shelter.id };
});

const generousLimiters = {
  perUser: inMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10_000 }),
  perIp: inMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10_000 }),
};

async function call<T = Record<string, unknown>>(
  path: string,
  input: unknown,
  opts: {
    now?: Date;
    principal?: KabinetPrincipal;
    userId?: string | null;
    cursorSecret?: string;
    limiters?: KabinetLimiters;
    ip?: string;
    /** A wrapped database (statement counting); the suite's own by default. */
    database?: typeof db;
  } = {},
): Promise<{ status: number; body: T }> {
  const request = new Request(`http://localhost/api/kabinet/${path.replaceAll(".", "/")}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost",
      cookie: TEST_SESSION_COOKIE,
    },
    body: JSON.stringify(toRpcBody(input)),
  });
  const response = await handleKabinetRpc(request, {
    availability: {
      kind: "available",
      passwordMail: capturingPasswordMail(),
      sender: { send: async () => {} },
      invites: capturingInvitationSender(),
      secret: "x",
      baseURL: "http://localhost",
    },
    limiters: opts.limiters ?? generousLimiters,
    ip: opts.ip ?? "203.0.113.1",
    resolve: async () => ({
      principal: opts.principal ?? asAdmin,
      userId: opts.userId === undefined ? "user-admin" : opts.userId,
      db: opts.database ?? db,
      cursorSecret: opts.cursorSecret ?? "test-cursor-secret",
    }),
    now: opts.now ?? new Date(),
    newId: () => crypto.randomUUID(),
    operatorDisplayName: "Олексій",
    locationPolicy: null,
    production: false,
    // The served policy: every shelter's own admins write (PR 6).
    shelterWrites: SHELTER_WRITE_POLICY,
    citySearch: roomyCitySearch(),
    transactionalMail: null,
  });
  const text = await response.text();
  return { status: response.status, body: parsed(text) as T };
}

/** RPC bodies are JSON; a limiter's 429 or a 503 is plain text. */
function parsed(text: string): unknown {
  if (!text) return null;
  try {
    return fromRpcBody(JSON.parse(text));
  } catch {
    return text;
  }
}

async function animal(overrides: AnimalFixtureOverrides = {}): Promise<Animal> {
  const a = makeAnimal({ shelterId: shelter.id, ...overrides });
  await animalRepo(db).insert(a, cityId as never);
  return a;
}

type ListBody = {
  items: { id: string }[];
  nextCursor: string | null;
  counts: unknown;
  staleCount: number;
};

const reload = async (id: string) => (await animalRepo(db).findById(id as never)) as Animal;

describe("access, through the served router", () => {
  it("an anonymous caller is UNAUTHENTICATED", async () => {
    expect(
      (await call("shelter.profile.get", {}, { principal: { kind: "anonymous" } })).status,
    ).toBe(401);
  });

  it("a support view reads its shelter and is refused every write", async () => {
    const support: KabinetPrincipal = {
      kind: "support_view",
      moderatorId: "11111111-1111-4111-8111-111111111111" as never,
      shelterId: shelter.id,
    };
    expect((await call("shelter.profile.get", {}, { principal: support })).status).toBe(200);
    expect((await call("shelter.profile.resume", {}, { principal: support })).status).toBe(403);
  });

  it("a super_admin outside support mode reads no shelter's cabinet", async () => {
    const operator: KabinetPrincipal = {
      kind: "super_admin",
      moderatorId: "11111111-1111-4111-8111-111111111111" as never,
    };
    expect((await call("shelter.profile.get", {}, { principal: operator })).status).toBe(403);
  });
});

describe("shelter.profile: the early listing as the shelter is told it", () => {
  const DAY = 86_400_000;
  it("a running permission carries its end date and nothing else about it", async () => {
    const since = new Date(Date.now() - 10 * DAY);
    const s = makeShelter({
      verification: {
        status: "pending",
        submittedAt: new Date(),
        evidence: { items: [], submittedAt: new Date() },
      },
      earlyListingSince: since,
      publicLocation: { ...makeShelter().publicLocation, cityId: cityId as never },
    });
    await shelterRepo(db).insert(s);
    const principal: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: ADMIN,
      shelterId: s.id,
    };
    const { body } = await call<KabinetShelterView>("shelter.profile.get", {}, { principal });
    expect(body.earlyListing).toEqual({
      kind: "running",
      expiresAt: new Date(since.getTime() + 60 * DAY),
      daysLeft: 50,
    });
  });

  it("is ended once the period has run out, and none for a verified shelter whatever is stored", async () => {
    const lapsedSince = new Date(Date.now() - 61 * DAY);
    const lapsed = makeShelter({
      verification: {
        status: "pending",
        submittedAt: new Date(),
        evidence: { items: [], submittedAt: new Date() },
      },
      earlyListingSince: lapsedSince,
      publicLocation: { ...makeShelter().publicLocation, cityId: cityId as never },
    });
    await shelterRepo(db).insert(lapsed);
    const asLapsed: KabinetPrincipal = {
      kind: "shelter_admin",
      shelterAdminId: ADMIN,
      shelterId: lapsed.id,
    };
    expect(
      (await call<KabinetShelterView>("shelter.profile.get", {}, { principal: asLapsed })).body
        .earlyListing,
    ).toEqual({ kind: "ended", endedAt: new Date(lapsedSince.getTime() + 60 * DAY) });
    expect((await call<KabinetShelterView>("shelter.profile.get", {})).body.earlyListing).toEqual({
      kind: "none",
    });
  });
});

describe("shelter.profile", () => {
  it("get returns the shelter-facing view: no evidence, no moderator ids", async () => {
    const result = await call("shelter.profile.get", {});
    expect(result.status).toBe(200);
    expect(result.body.verification).toEqual({ status: "verified", since: expect.any(Date) });
    expect(JSON.stringify(result.body)).not.toContain("evidence");
    expect(JSON.stringify(result.body)).not.toContain("verifiedBy");
  });

  it("updateContact writes, bumps the version and records who changed what", async () => {
    const next = { primary: { kind: "telegram", handle: "lapa_shelter" }, additional: [] };
    const result = await call("shelter.profile.updateContact", {
      contact: next,
      expectedVersion: 0,
    });
    expect(result.status).toBe(200);
    expect(result.body.version).toBe(1);
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toMatchObject([
      {
        kind: "contact_changed",
        previous: shelter.contact,
        next,
        actor: { kind: "shelter_admin", shelterAdminId: ADMIN },
      },
    ]);
  });

  it("updateContact refuses a +380 number with extra digits and writes nothing", async () => {
    const bad = { primary: { kind: "phone", e164: "+380670000002213" }, additional: [] };
    const result = await call("shelter.profile.updateContact", {
      contact: bad,
      expectedVersion: 0,
    });
    expect(result.status).toBe(400);
    expect((await shelterRepo(db).findById(shelter.id))?.contact).toEqual(shelter.contact);
  });

  it("updateContact stores a local-form number as +380XXXXXXXXX", async () => {
    const typed = { primary: { kind: "phone", e164: "(067) 123-45-67" }, additional: [] };
    const result = await call("shelter.profile.updateContact", {
      contact: typed,
      expectedVersion: 0,
    });
    expect(result.status).toBe(200);
    expect((await shelterRepo(db).findById(shelter.id))?.contact?.primary).toEqual({
      kind: "phone",
      e164: "+380671234567",
    });
  });

  it("updateContact from a stale form is CONFLICT and writes nothing", async () => {
    const next = { primary: { kind: "telegram", handle: "lapa_shelter" }, additional: [] };
    expect(
      (await call("shelter.profile.updateContact", { contact: next, expectedVersion: 3 })).status,
    ).toBe(409);
    expect((await shelterRepo(db).findById(shelter.id))?.contact).toEqual(shelter.contact);
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toEqual([]);
  });

  it("updateDescription writes, bumps the version and records previous and next", async () => {
    const next = { uk: "Оновлюємо картки щосуботи.", en: null };
    const result = await call<KabinetShelterView>("shelter.profile.updateDescription", {
      description: next,
      expectedVersion: 0,
    });
    expect(result.status).toBe(200);
    expect(result.body.version).toBe(1);
    expect(result.body.description).toEqual(next);
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toMatchObject([
      {
        kind: "description_changed",
        previous: shelter.description,
        next,
        actor: { kind: "shelter_admin", shelterAdminId: ADMIN },
      },
    ]);
  });

  /**
   * K4 sheet, answer 13 (Oleksii, verbatim: "Clear `en` when `uk` changes; a stale translation
   * would be a false claim."), now for the shelter's text. The shelter starts with a Ukrainian
   * text and its English translation; the requests below send that same English back, as the
   * kabinet editor does.
   */
  describe("the English translation (answer 13)", () => {
    const stored = {
      uk: "Оновлюємо картки щосуботи.",
      en: { text: "We update the cards every Saturday.", provenance: "human" as const },
    };

    const reseed = async (description: Shelter["description"]) => {
      await truncateAll(db);
      const city = makeCity();
      await cityRepo(db).insert(city);
      cityId = city.id;
      shelter = makeShelter({
        id: shelter.id,
        publicLocation: { ...makeShelter().publicLocation, cityId: city.id },
        description,
      });
      await shelterRepo(db).insert(shelter);
    };

    it("is cleared when the Ukrainian changes, even if the request carries the old English", async () => {
      await reseed(stored);
      const changed = { uk: "Пишіть нам у будь-який день.", en: null };
      const result = await call<KabinetShelterView>("shelter.profile.updateDescription", {
        description: { uk: changed.uk, en: stored.en },
        expectedVersion: 0,
      });
      expect(result.status).toBe(200);
      expect(result.body.description).toEqual(changed);
      expect((await shelterRepo(db).findById(shelter.id))?.description).toEqual(changed);
      // History records what was stored, not what was sent.
      expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toMatchObject([
        { kind: "description_changed", previous: stored, next: changed },
      ]);
    });

    it("is kept when the Ukrainian is unchanged", async () => {
      await reseed(stored);
      const result = await call<KabinetShelterView>("shelter.profile.updateDescription", {
        description: stored,
        expectedVersion: 0,
      });
      expect(result.status).toBe(200);
      expect(result.body.description).toEqual(stored);
    });

    it("compares the trimmed Ukrainian: surrounding spaces are not a change", async () => {
      await reseed(stored);
      const result = await call<KabinetShelterView>("shelter.profile.updateDescription", {
        description: { uk: "  Оновлюємо картки щосуботи.  ", en: stored.en },
        expectedVersion: 0,
      });
      expect(result.status).toBe(200);
      expect(result.body.description).toEqual(stored);
    });

    it("takes braces as plain text: the text is shown verbatim", async () => {
      await reseed(stored);
      const text = { uk: "{імʼя} досі шукає дім, пишіть {щодня}.", en: null };
      const result = await call<KabinetShelterView>("shelter.profile.updateDescription", {
        description: text,
        expectedVersion: 0,
      });
      expect(result.status).toBe(200);
      expect((await shelterRepo(db).findById(shelter.id))?.description).toEqual(text);
    });
  });

  it("updateDescription from a stale form is CONFLICT and writes nothing", async () => {
    const result = await call("shelter.profile.updateDescription", {
      description: { uk: "Інше речення.", en: null },
      expectedVersion: 5,
    });
    expect(result.status).toBe(409);
    expect((await shelterRepo(db).findById(shelter.id))?.description).toEqual(shelter.description);
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toEqual([]);
  });

  it("updateOrganisationKind sets the kind, bumps the version and records one line", async () => {
    const result = await call<KabinetShelterView>("shelter.profile.updateOrganisationKind", {
      organisationKind: "charity_fund",
      expectedVersion: 0,
    });
    expect(result.status).toBe(200);
    expect(result.body.version).toBe(1);
    expect(result.body.organisationKind).toBe("charity_fund");
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toMatchObject([
      {
        kind: "organisation_kind_changed",
        previous: null,
        next: "charity_fund",
        actor: { kind: "shelter_admin", shelterAdminId: ADMIN },
      },
    ]);
    // The same kind again changes nothing: no line, no version bump.
    const again = await call<KabinetShelterView>("shelter.profile.updateOrganisationKind", {
      organisationKind: "charity_fund",
      expectedVersion: 1,
    });
    expect(again.status).toBe(200);
    expect(again.body.version).toBe(1);
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toHaveLength(1);
  });

  it("updateOrganisationKind refuses null and an unknown kind, and a stale form is CONFLICT", async () => {
    for (const organisationKind of [null, "kennel"]) {
      expect(
        (
          await call("shelter.profile.updateOrganisationKind", {
            organisationKind,
            expectedVersion: 0,
          })
        ).status,
      ).toBe(400);
    }
    expect(
      (
        await call("shelter.profile.updateOrganisationKind", {
          organisationKind: "shelter",
          expectedVersion: 5,
        })
      ).status,
    ).toBe(409);
    expect((await shelterRepo(db).findById(shelter.id))?.organisationKind).toBeNull();
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toEqual([]);
  });

  it("requestReview sends a rejected shelter back to pending, keeping its evidence", async () => {
    await truncateAll(db);
    const city = makeCity();
    await cityRepo(db).insert(city);
    const evidence = {
      items: [
        {
          kind: "site_visit" as const,
          visitedAt: new Date("2026-08-30T00:00:00Z"),
          visitedBy: "0ec0ec0e-0000-4000-8000-0000000000aa" as never,
          notes: "Дзвінок із волонтеркою.",
        },
      ],
      submittedAt: new Date("2026-09-01T00:00:00Z"),
    };
    shelter = makeShelter({
      id: shelter.id,
      publicLocation: { ...makeShelter().publicLocation, cityId: city.id },
      verification: {
        status: "rejected",
        rejectedAt: new Date("2026-09-10T00:00:00Z"),
        rejectedBy: "0ec0ec0e-0000-4000-8000-0000000000aa" as never,
        reason: { code: "insufficient_evidence", note: null },
        stage: "verification",
        evidence,
      },
    });
    await shelterRepo(db).insert(shelter);

    const result = await call<KabinetShelterView>("shelter.verification.requestReview", {});
    expect(result.status).toBe(200);
    expect(result.body.verification.status).toBe("pending");
    const stored = await shelterRepo(db).findById(shelter.id);
    expect(stored?.verification.evidence.items).toEqual(evidence.items);
    const entries = await kabinetShelterRepo(db).historyOf(shelter.id);
    expect(entries.map((e) => (e.kind === "verification" ? `${e.from}->${e.to}` : e.kind))).toEqual(
      ["rejected->pending"],
    );
  });

  it("requestReview on a refused application is ILLEGAL_TRANSITION: the queue decides it", async () => {
    await truncateAll(db);
    const city = makeCity();
    await cityRepo(db).insert(city);
    shelter = makeShelter({
      id: shelter.id,
      publicLocation: { ...makeShelter().publicLocation, cityId: city.id },
      verification: {
        status: "rejected",
        rejectedAt: new Date("2026-09-10T00:00:00Z"),
        rejectedBy: "0ec0ec0e-0000-4000-8000-0000000000aa" as never,
        reason: { code: "not_animal_welfare", note: null },
        stage: "application",
        evidence: { items: [], submittedAt: new Date("2026-09-01T00:00:00Z") },
      },
    });
    await shelterRepo(db).insert(shelter);

    const result = await call("shelter.verification.requestReview", {});
    expect(result.status).toBe(409);
    expect(result.body.data).toEqual({
      machine: "verification",
      from: "rejected",
      event: "resubmit",
    });
    expect((await shelterRepo(db).findById(shelter.id))?.verification.status).toBe("rejected");
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toEqual([]);
  });

  it("requestReview on a verified shelter is ILLEGAL_TRANSITION and writes nothing", async () => {
    const result = await call("shelter.verification.requestReview", {});
    expect(result.status).toBe(409);
    expect(result.body.data).toEqual({
      machine: "verification",
      from: "verified",
      event: "resubmit",
    });
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toEqual([]);
  });

  it("proposeDonation derives the provider and leaves the live link alone", async () => {
    const result = await call<KabinetShelterView>("shelter.profile.proposeDonation", {
      url: "https://send.monobank.ua/jar/abc",
    });
    expect(result.status).toBe(200);
    expect(result.body.pendingDonation?.link).toEqual({
      url: "https://send.monobank.ua/jar/abc",
      provider: "monobank_jar",
    });
    expect(result.body.donation).toEqual(shelter.donation);
  });

  // Made-up timestamp and token in the real shape (public repo).
  it.each([
    "https://www.liqpay.ua/uk/checkout/card/checkout_1700000000000_TestToken42",
    "https://liqpay.ua/uk/checkout/card/checkout_1700000000000_TestToken42",
    "https://WWW.LIQPAY.UA/UK/CHECKOUT/CARD/CHECKOUT_1700000000000_TESTTOKEN42",
  ])("proposeDonation refuses the LiqPay checkout session %s and writes nothing", async (url) => {
    const result = await call("shelter.profile.proposeDonation", { url });
    expect(result.status).toBe(400);
    expect(JSON.stringify(result.body)).toContain("donation_checkout_session");
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toEqual([]);
  });

  it("proposeDonation takes a LiqPay page that is not a checkout session", async () => {
    const url = "https://www.liqpay.ua/uk/checkout/domivka";
    const result = await call<KabinetShelterView>("shelter.profile.proposeDonation", { url });
    expect(result.status).toBe(200);
    expect(result.body.pendingDonation?.link).toEqual({ url, provider: "liqpay" });
  });

  // Owner, 2026-11-24: an IP host or an explicit port is refused at the contract, nothing written.
  it.each([
    ["https://192.0.2.10/jar/abc", "donation_ip_host"],
    ["https://[2001:db8::1]/jar/abc", "donation_ip_host"],
    ["https://send.monobank.ua:8443/jar/abc", "donation_port"],
    ["https://send.monobank.ua:443/jar/abc", "donation_port"],
  ])("proposeDonation refuses %s (%s) and writes nothing", async (url, code) => {
    const result = await call("shelter.profile.proposeDonation", { url });
    expect(result.status).toBe(400);
    expect(JSON.stringify(result.body)).toContain(code);
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toEqual([]);
  });

  it("cancelDonationProposal clears it; with nothing pending it records nothing", async () => {
    await call("shelter.profile.proposeDonation", { url: "https://example.org/give" });
    expect(
      (await call("shelter.profile.cancelDonationProposal", {})).body.pendingDonation,
    ).toBeNull();
    await call("shelter.profile.cancelDonationProposal", {});
    const kinds = (await kabinetShelterRepo(db).historyOf(shelter.id)).map((e) => e.kind);
    expect(kinds.sort()).toEqual(["donation_proposal_cancelled", "donation_proposed"]);
  });

  /**
   * RG-Q12 (Oleksii): the operator's donation decision compares-and-sets on
   * `version`, so every proposal and cancellation must move it; otherwise a decision made on
   * a stale read would pass the check. One exception, the owner's, 2026-11-11: re-proposing the
   * very link already waiting changes nothing (no history line, no version bump, no mail), since
   * a decision on that link is a decision on the link the operator read.
   */
  it("every change of the proposal bumps the version; the same link again changes nothing", async () => {
    const url = "https://send.monobank.ua/jar/abc";
    const other = "https://send.monobank.ua/jar/def";
    const versionAfter = async (path: string, input: unknown) =>
      (await call<KabinetShelterView>(path, input)).body.version;
    expect(await versionAfter("shelter.profile.proposeDonation", { url })).toBe(1);
    expect(await versionAfter("shelter.profile.proposeDonation", { url })).toBe(1);
    expect(await versionAfter("shelter.profile.proposeDonation", { url: other })).toBe(2);
    expect(await versionAfter("shelter.profile.cancelDonationProposal", {})).toBe(3);
    // Nothing pending: nothing changes, so nothing to bump.
    expect(await versionAfter("shelter.profile.cancelDonationProposal", {})).toBe(3);
    expect(
      (await kabinetShelterRepo(db).historyOf(shelter.id)).filter(
        (e) => e.kind === "donation_proposed",
      ),
    ).toHaveLength(2);
  });

  it("pause then resume, each a verification history entry", async () => {
    const paused = await call<KabinetShelterView>("shelter.profile.pause", {
      reason: { code: "relocation", note: null },
    });
    expect(paused.body.verification.status).toBe("paused");
    const resumed = await call<KabinetShelterView>("shelter.profile.resume", {});
    expect(resumed.body.verification.status).toBe("verified");
    const entries = await kabinetShelterRepo(db).historyOf(shelter.id);
    expect(
      entries.map((e) => (e.kind === "verification" ? `${e.from}->${e.to}` : e.kind)).sort(),
    ).toEqual(["paused->verified", "verified->paused"]);
  });

  /**
   * K4-T15 (Oleksii: "fine") and K4-B4, answer 2: the note is trimmed, blank
   * means none, at most 2,000 characters, and the shelter's own view carries
   * it back (the kabinet shows it under the paused line).
   */
  it("pause: the note is trimmed, kept, and shown back to the shelter; blank is none", async () => {
    const paused = await call<KabinetShelterView>("shelter.profile.pause", {
      reason: { code: "relocation", note: "  Переїжджаємо до Бучі  " },
    });
    expect(paused.status).toBe(200);
    expect(paused.body.verification).toMatchObject({
      status: "paused",
      reason: { code: "relocation", note: "Переїжджаємо до Бучі" },
    });
    expect(
      (await call<KabinetShelterView>("shelter.profile.get", {})).body.verification,
    ).toMatchObject({ reason: { note: "Переїжджаємо до Бучі" } });
    await call("shelter.profile.resume", {});
    const blank = await call<KabinetShelterView>("shelter.profile.pause", {
      reason: { code: "other", note: "   " },
    });
    expect(blank.body.verification).toMatchObject({ reason: { code: "other", note: null } });
  });

  it("pause: a note over 2,000 characters is BAD_REQUEST and writes nothing", async () => {
    const result = await call("shelter.profile.pause", {
      reason: { code: "other", note: "а".repeat(2001) },
    });
    expect(result.status).toBe(400);
    expect((await shelterRepo(db).findById(shelter.id))?.verification.status).toBe("verified");
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toEqual([]);
  });

  it("resume on a shelter that isn't paused is ILLEGAL_TRANSITION, naming the machine", async () => {
    const result = await call("shelter.profile.resume", {});
    expect(result.status).toBe(409);
    expect(result.body.data).toEqual({
      machine: "verification",
      from: "verified",
      event: "resume",
    });
  });
});

describe("shelter.animals", () => {
  /** K-Q5: a name and a species make a draft; D2: its sex starts «Не записано». */
  it("createDraft makes a draft in this shelter from a name and a species, nothing invented", async () => {
    const result = await call<KabinetAnimalView>("shelter.animals.createDraft", {
      name: "  Мурчик ",
      species: "cat",
    });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      name: "Мурчик",
      species: "cat",
      sex: "unknown",
      size: null,
      age: null,
      description: null,
      photos: [],
      listing: { kind: "draft" },
    });
    expect(result.body.vaccination.state).toBe("unknown");
    expect(result.body.spayNeuter.state).toBe("unknown");
    const stored = await reload(result.body.id);
    expect(stored.shelterId).toBe(shelter.id);
    expect(stored).toMatchObject({ size: null, age: null, description: null, sex: "unknown" });
  });

  it("createDraft refuses anything beyond a name and a species (strict)", async () => {
    const result = await call("shelter.animals.createDraft", {
      name: "Мурчик",
      species: "cat",
      sex: "male",
    });
    expect(result.status).toBe(400);
  });

  /** S3-T6: an edit bumps version by exactly one, and a second save from the same read is CONFLICT. */
  it("update bumps version, and a save from the old version is then CONFLICT", async () => {
    const a = await animal();
    const first = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: { name: "Перше" },
    });
    expect(first.status).toBe(200);
    expect(first.body.version).toBe(a.version + 1);
    expect((await reload(a.id)).version).toBe(a.version + 1);
    const second = await call("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: { name: "Друге" },
    });
    expect(second.status).toBe(409);
    expect((await reload(a.id)).name).toBe("Перше");
  });

  /** Commitment #7: an edit moves lastUpdatedAt, never the confirmation date. */
  it("update edits, and leaves confirmedAt exactly where it was", async () => {
    const a = await animal();
    const result = await call("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: { name: "Нове ім'я" },
    });
    expect(result.status).toBe(200);
    const after = await reload(a.id);
    expect(after.name).toBe("Нове ім'я");
    expect(after.listing.kind === "published" && after.listing.confirmedAt).toEqual(
      a.listing.kind === "published" && a.listing.confirmedAt,
    );
    expect(after.lastUpdatedAt.getTime()).toBeGreaterThan(a.lastUpdatedAt.getTime());
  });

  it("update from a stale form is CONFLICT", async () => {
    const a = await animal();
    const result = await call("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version + 1,
      patch: { name: "x" },
    });
    expect(result.status).toBe(409);
  });

  it("a declaration never overwrites a registry-confirmed vaccination", async () => {
    const a = await animal({
      vaccination: {
        source: "registry",
        state: "confirmed",
        registryRef: "R-1",
        verifiedAt: new Date("2026-01-01"),
      },
    });
    const result = await call("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: { vaccination: { state: "unknown" } },
    });
    // Its own code, not 403 (HS-T6): 403 means access, and only access.
    expect(result.status).toBe(409);
    expect((result.body as { code?: string }).code).toBe("REGISTRY_CONFIRMED");
    expect((await reload(a.id)).vaccination.source).toBe("registry");
  });

  it("publishing a draft with no photo is PUBLISH_REQUIREMENTS_UNMET, naming the gap", async () => {
    const a = await animal({ listing: { kind: "draft" }, photos: [] });
    const result = await call("shelter.animals.transition", {
      animalId: a.id,
      event: { type: "publish" },
    });
    expect(result.status).toBe(422);
    expect(result.body.data).toEqual({ gaps: [{ kind: "photo" }] });
  });

  it("confirm moves the confirmation and answers when the undo window closes", async () => {
    const a = await animal();
    const now = new Date();
    const result = await call<{ animal: KabinetAnimalView; undoUntil: Date }>(
      "shelter.animals.confirm",
      { animalId: a.id },
      { now },
    );
    expect(result.status).toBe(200);
    expect((result.body.animal.listing as { confirmedAt: Date }).confirmedAt).toEqual(now);
    expect(result.body.undoUntil).toEqual(new Date(now.getTime() + UNDO_WINDOW_MS));
  });

  /**
   * HS-T8 (Oleksii): «Ще шукає» must not touch last_updated_at; edits and
   * confirmations are separate facts. So the K2 order (most recently edited
   * first) doesn't move when an animal is confirmed.
   */
  it("confirm leaves last_updated_at and the list order exactly as they were", async () => {
    const older = await animal({ lastUpdatedAt: new Date("2026-08-01T00:00:00.000Z") });
    const newer = await animal({ lastUpdatedAt: new Date("2026-08-02T00:00:00.000Z") });
    const order = async () =>
      (
        await call<ListBody>("shelter.animals.list", {
          filter: { kind: "all" },
          cursor: null,
          limit: 10,
        })
      ).body.items.map((item) => item.id);
    const before = await order();
    expect(before).toEqual([newer.id, older.id]);

    const confirmed = await call<{ animal: KabinetAnimalView }>("shelter.animals.confirm", {
      animalId: older.id,
    });
    expect(confirmed.status).toBe(200);
    // Neither stored nor reported as an edit.
    expect(confirmed.body.animal.lastUpdatedAt).toEqual(older.lastUpdatedAt);
    expect((await reload(older.id)).lastUpdatedAt).toEqual(older.lastUpdatedAt);
    expect(await order()).toEqual(before);
  });

  it("an edit form opened before a «Ще шукає» still saves, and the confirmation survives it", async () => {
    const a = await animal();
    const formReadVersion = a.version;
    const confirmedAt = new Date();
    await call("shelter.animals.confirm", { animalId: a.id }, { now: confirmedAt });
    const saved = await call("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: formReadVersion,
      patch: { name: "Збережено після підтвердження" },
    });
    expect(saved.status).toBe(200);
    const after = await reload(a.id);
    expect(after.name).toBe("Збережено після підтвердження");
    expect((after.listing as { confirmedAt: Date }).confirmedAt).toEqual(confirmedAt);
  });

  /** The listing's own compare-and-set: two taps from the same read, the second loses and re-plans. */
  it("a listing move planned on a listing that has since changed doesn't overwrite it", async () => {
    const a = await animal();
    await call("shelter.animals.transition", { animalId: a.id, event: { type: "reserve" } });
    // A second "reserve" now plans on the new state, where reserve is illegal.
    const again = await call("shelter.animals.transition", {
      animalId: a.id,
      event: { type: "reserve" },
    });
    expect(again.status).toBe(409);
    expect((await reload(a.id)).listing.kind).toBe("reserved");
  });

  it("undo inside the window restores the previous confirmation exactly; after it, UNDO_EXPIRED", async () => {
    const a = await animal();
    const previous = a.listing.kind === "published" ? a.listing.confirmedAt : null;
    const t = new Date();
    await call("shelter.animals.confirm", { animalId: a.id }, { now: t });
    const undone = await call<KabinetAnimalView>(
      "shelter.animals.undoConfirm",
      { animalId: a.id },
      { now: new Date(t.getTime() + UNDO_WINDOW_MS) },
    );
    expect(undone.status).toBe(200);
    expect((undone.body.listing as { confirmedAt: Date }).confirmedAt).toEqual(previous);

    const b = await animal();
    const t2 = new Date();
    await call("shelter.animals.confirm", { animalId: b.id }, { now: t2 });
    const late = await call(
      "shelter.animals.undoConfirm",
      { animalId: b.id },
      { now: new Date(t2.getTime() + UNDO_WINDOW_MS + 1) },
    );
    expect(late.status).toBe(409);
    expect(late.body.code).toBe("UNDO_EXPIRED");
  });

  it("deleteDraft deletes a draft, and refuses anything else as ILLEGAL_TRANSITION", async () => {
    const draft = await animal({ listing: { kind: "draft" } });
    expect((await call("shelter.animals.deleteDraft", { animalId: draft.id })).status).toBe(200);
    expect(await animalRepo(db).findById(draft.id)).toBeNull();

    const published = await animal();
    const refused = await call("shelter.animals.deleteDraft", { animalId: published.id });
    expect(refused.status).toBe(409);
    expect(refused.body.data).toEqual({
      machine: "listing",
      from: "published",
      event: "delete_draft",
    });
  });

  it("list pages by last edit, counts every kind, and counts stale listings by the freshness policy", async () => {
    const now = new Date();
    const day = 24 * 60 * 60 * 1000;
    // Literal ages, not values derived from staleBefore(): the strip says
    // "понад 30 днів", so 31 days unconfirmed is stale and 30 days is not.
    const stale = await animal({
      listing: {
        kind: "published",
        publishedAt: new Date("2026-01-01"),
        confirmedAt: new Date(now.getTime() - 31 * day - 60_000),
        undoable: null,
      },
    });
    await animal({
      listing: {
        kind: "published",
        publishedAt: new Date("2026-01-01"),
        confirmedAt: new Date(now.getTime() - 30 * day - 60_000),
        undoable: null,
      },
    });
    await animal({ listing: { kind: "draft" } });

    const first = await call<ListBody>(
      "shelter.animals.list",
      { filter: { kind: "all" }, cursor: null, limit: 2 },
      { now },
    );
    expect(first.status).toBe(200);
    expect(first.body.counts).toEqual({
      draft: 1,
      published: 2,
      reserved: 0,
      adopted: 0,
      withdrawn: 0,
    });
    expect(first.body.staleCount).toBe(1);
    expect(first.body.items).toHaveLength(2);
    expect(first.body.nextCursor).not.toBeNull();

    const second = await call<ListBody>(
      "shelter.animals.list",
      { filter: { kind: "all" }, cursor: first.body.nextCursor, limit: 2 },
      { now },
    );
    expect(second.body.items).toHaveLength(1);
    expect(second.body.nextCursor).toBeNull();
    const seen = [...first.body.items, ...second.body.items].map((i: { id: string }) => i.id);
    expect(new Set(seen).size).toBe(3);
    expect(seen).toContain(stale.id);
  });

  it("a cursor is bound to its filter and its signature", async () => {
    await animal();
    await animal();
    const first = await call<ListBody>("shelter.animals.list", {
      filter: { kind: "all" },
      cursor: null,
      limit: 1,
    });
    const otherFilter = await call("shelter.animals.list", {
      filter: { kind: "listing", listing: "published" },
      cursor: first.body.nextCursor,
      limit: 1,
    });
    expect(otherFilter.status).toBe(400);
    const forged = await call(
      "shelter.animals.list",
      { filter: { kind: "all" }, cursor: first.body.nextCursor, limit: 1 },
      { cursorSecret: "a-different-secret" },
    );
    expect(forged.status).toBe(400);
  });
});

describe("deleting a draft (HS-Q9: only one that has never been public)", () => {
  /** Oleksii's test: publish → withdraw → back to draft → delete refused. */
  it("refuses a draft that was once published, with WAS_PUBLISHED, and keeps it", async () => {
    const a = await animal({
      listing: { kind: "draft" },
      photos: [{ storageKey: "a/1.jpg", width: 1200, height: 900, alt: null }],
    });
    expect(
      (await call("shelter.animals.transition", { animalId: a.id, event: { type: "publish" } }))
        .status,
    ).toBe(200);
    expect(
      (
        await call("shelter.animals.transition", {
          animalId: a.id,
          event: { type: "withdraw", reason: { code: "listing_error", note: null } },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await call("shelter.animals.transition", {
          animalId: a.id,
          event: { type: "restore_to_draft" },
        })
      ).status,
    ).toBe(200);
    expect((await reload(a.id)).listing.kind).toBe("draft");

    const refused = await call<{ code: string; data: unknown }>("shelter.animals.deleteDraft", {
      animalId: a.id,
    });
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("WAS_PUBLISHED");
    expect(refused.body.data).toBeUndefined();
    expect(await animalRepo(db).findById(a.id)).not.toBeNull();
  });

  it("deletes a draft that has never been public", async () => {
    const a = await animal({ listing: { kind: "draft" } });
    expect((await call("shelter.animals.deleteDraft", { animalId: a.id })).status).toBe(200);
    expect(await animalRepo(db).findById(a.id)).toBeNull();
  });

  /**
   * HS-Q9: "map the FK violation (reveal reference) to a typed error
   * regardless, so no path returns an untyped 500." A never-published draft
   * can't normally have a reveal; this plants one to reach the database's own
   * refusal and proves it comes back typed.
   */
  it("answers WAS_PUBLISHED, not a 500, when a reveal still references the draft", async () => {
    const a = await animal({ listing: { kind: "draft" } });
    const adopter = makeAdopter();
    await adopterRepo(db).insert(adopter);
    await revealRepo(db).insert(
      makeReveal({ adopterId: adopter.id, animalId: a.id, shelterId: a.shelterId }),
    );
    const result = await call<{ code: string; data: unknown }>("shelter.animals.deleteDraft", {
      animalId: a.id,
    });
    expect(result.status).toBe(409);
    expect(result.body.code).toBe("WAS_PUBLISHED");
    expect(await animalRepo(db).findById(a.id)).not.toBeNull();
  });

  /**
   * K-Q9 (Oleksii: "one refusal for both cases"): a once-public draft and a
   * draft with activity get byte-identical answers, so the refusal can't tell
   * a shelter that an adopter acted on its animal (commitment #2).
   */
  it("refuses a once-public draft and a referenced draft with the same answer", async () => {
    const wasPublished = await animal({
      listing: { kind: "draft" },
      photos: [{ storageKey: "a/1.jpg", width: 1200, height: 900, alt: null }],
    });
    await call("shelter.animals.transition", {
      animalId: wasPublished.id,
      event: { type: "publish" },
    });
    await call("shelter.animals.transition", {
      animalId: wasPublished.id,
      event: { type: "withdraw", reason: { code: "listing_error", note: null } },
    });
    await call("shelter.animals.transition", {
      animalId: wasPublished.id,
      event: { type: "restore_to_draft" },
    });
    const withActivity = await animal({ listing: { kind: "draft" } });
    const adopter = makeAdopter();
    await adopterRepo(db).insert(adopter);
    await revealRepo(db).insert(
      makeReveal({
        adopterId: adopter.id,
        animalId: withActivity.id,
        shelterId: withActivity.shelterId,
      }),
    );

    const first = await call("shelter.animals.deleteDraft", { animalId: wasPublished.id });
    const second = await call("shelter.animals.deleteDraft", { animalId: withActivity.id });
    expect(first.status).toBe(409);
    expect(first.body.code).toBe("WAS_PUBLISHED");
    expect(second).toEqual(first);
    expect(JSON.stringify(second.body)).not.toMatch(/activity|reason/i);
  });
});

/**
 * K-Q7 (Oleksii: "creation, deletion, every listing move; edits record field
 * names only; never adopter data"). Each write's line is read back from the
 * table, the way the operator's history will show it.
 */
describe("a shelter's animal writes are history (K-Q7)", () => {
  const animalLines = async () =>
    (await kabinetShelterRepo(db).historyOf(shelter.id)).filter((entry) =>
      entry.kind.startsWith("animal_"),
    );
  const ACTOR = { kind: "shelter_admin", shelterAdminId: ADMIN };
  const PHOTO = { storageKey: "a/1.jpg", width: 1200, height: 900, alt: null };

  it("createDraft records animal_created, by the shelter's admin", async () => {
    const now = new Date("2026-10-16T10:00:00.000Z");
    const created = await call<KabinetAnimalView>(
      "shelter.animals.createDraft",
      { name: "Мурчик", species: "cat" },
      { now },
    );
    expect(created.status).toBe(200);
    expect(await animalLines()).toEqual([
      {
        kind: "animal_created",
        at: now,
        actor: ACTOR,
        animalId: created.body.id,
        animalName: "Мурчик",
      },
    ]);
  });

  it("update records the changed field names and none of their values", async () => {
    const a = await animal({ size: "small" });
    const now = new Date("2026-10-16T11:00:00.000Z");
    const SECRET = "Опис, якого в історії бути не може";
    const result = await call(
      "shelter.animals.update",
      {
        animalId: a.id,
        expectedVersion: a.version,
        patch: { size: "large", description: { uk: SECRET, en: null } },
      },
      { now },
    );
    expect(result.status).toBe(200);
    const lines = await animalLines();
    expect(lines).toEqual([
      {
        kind: "animal_edited",
        at: now,
        actor: ACTOR,
        animalId: a.id,
        animalName: a.name,
        fields: ["size", "description"],
      },
    ]);
    const stored = JSON.stringify(lines);
    expect(stored).not.toContain(SECRET);
    expect(stored).not.toContain('"large"');
    expect(stored).not.toContain('"small"');
  });

  /** Review finding 4: a form that sends every field names only the one that changed. */
  it("update names only the fields whose value changed, not every key the form sent", async () => {
    const a = await animal({ size: "small" });
    const now = new Date("2026-10-16T11:30:00.000Z");
    const result = await call(
      "shelter.animals.update",
      {
        animalId: a.id,
        expectedVersion: a.version,
        patch: {
          name: a.name,
          species: a.species,
          sex: a.sex,
          size: "large",
          // The fixture's birth date, as the form sends it back.
          age: { kind: "birth_date", date: "2024-01-15" },
          description: a.description,
          vaccination: { state: a.vaccination.state },
          spayNeuter: { state: a.spayNeuter.state },
        },
      },
      { now },
    );
    expect(result.status).toBe(200);
    expect(await animalLines()).toEqual([
      {
        kind: "animal_edited",
        at: now,
        actor: ACTOR,
        animalId: a.id,
        animalName: a.name,
        fields: ["size"],
      },
    ]);
  });

  it("a save that changes nothing writes nothing: same version, same edit time, no line", async () => {
    const a = await animal();
    const result = await call<KabinetAnimalView>(
      "shelter.animals.update",
      {
        animalId: a.id,
        expectedVersion: a.version,
        patch: { name: a.name, size: a.size, description: a.description },
      },
      { now: new Date(a.lastUpdatedAt.getTime() + 60_000) },
    );
    expect(result.status).toBe(200);
    expect(result.body.version).toBe(a.version);
    expect(result.body.lastUpdatedAt).toEqual(a.lastUpdatedAt);
    const after = await reload(a.id);
    expect(after.version).toBe(a.version);
    expect(after.lastUpdatedAt).toEqual(a.lastUpdatedAt);
    expect(await animalLines()).toEqual([]);
  });

  /**
   * DR1 (S3): fur is set and cleared through the patch, on a listed card too
   * (DR1-D10: «Не вказано» is an answer, not a gap), and history names the
   * field, never its value (K-Q7).
   */
  it("fur is set, then cleared on a published card, each a recorded edit of «coatLength»", async () => {
    const a = await animal();
    expect(a.listing.kind).toBe("published");
    const set = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: { coatLength: "long" },
    });
    expect(set.status).toBe(200);
    expect(set.body.coatLength).toBe("long");
    expect((await reload(a.id)).coatLength).toBe("long");

    const cleared = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: set.body.version,
      patch: { coatLength: null },
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body.coatLength).toBeNull();
    expect((await reload(a.id)).coatLength).toBeNull();

    const lines = await animalLines();
    expect(lines.map((l) => (l.kind === "animal_edited" ? l.fields : l.kind))).toEqual([
      ["coatLength"],
      ["coatLength"],
    ]);
    expect(JSON.stringify(lines)).not.toContain('"long"');
  });

  it("re-sending the stored fur, or leaving it out, changes nothing", async () => {
    const a = await animal({ coatLength: "short" });
    const same = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: { coatLength: "short" },
    });
    expect(same.body.version).toBe(a.version);
    const other = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: { sex: a.sex === "male" ? "female" : "male" },
    });
    expect(other.body.coatLength).toBe("short");
    expect(
      (await animalLines()).map((l) => (l.kind === "animal_edited" ? l.fields : l.kind)),
    ).toEqual([["sex"]]);
  });

  /**
   * The pet card's temperament, colour and medical note: set and cleared on a
   * published card (none is a listing fact), stored as sent, and named in
   * history by field only, never by value (K-Q7).
   */
  it("temperament, colour and the medical note are set, then cleared on a published card, recorded by name only", async () => {
    const a = await animal();
    expect(a.listing.kind).toBe("published");
    const set = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: {
        temperament: [
          { kind: "preset", trait: "shy" },
          { kind: "preset", trait: "calm" },
          { kind: "custom", text: { uk: "Боїться грози", en: null } },
        ],
        colour: { kind: "custom", text: { uk: "Димчасте", en: null } },
        medicalNotes: { uk: "Потребує гіпоалергенного корму.", en: null },
      },
    });
    expect(set.status).toBe(200);
    const stored = await reload(a.id);
    expect(stored.temperament).toEqual([
      { kind: "preset", trait: "shy" },
      { kind: "preset", trait: "calm" },
      { kind: "custom", text: { uk: "Боїться грози", en: null } },
    ]);
    expect(stored.colour).toEqual({ kind: "custom", text: { uk: "Димчасте", en: null } });
    expect(stored.medicalNotes).toEqual({ uk: "Потребує гіпоалергенного корму.", en: null });
    expect(set.body.temperament).toEqual(stored.temperament);

    const cleared = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: set.body.version,
      patch: { temperament: [], colour: null, medicalNotes: null },
    });
    expect(cleared.status).toBe(200);
    const after = await reload(a.id);
    expect(after.temperament).toEqual([]);
    expect(after.colour).toBeNull();
    expect(after.medicalNotes).toBeNull();
    expect(after.listing.kind).toBe("published");

    const lines = await animalLines();
    expect(lines.map((l) => (l.kind === "animal_edited" ? l.fields : l.kind))).toEqual([
      ["colour", "temperament", "medicalNotes"],
      ["colour", "temperament", "medicalNotes"],
    ]);
    const recorded = JSON.stringify(lines);
    for (const value of ["Боїться грози", "Димчасте", "гіпоалергенного", "shy"]) {
      expect(recorded).not.toContain(value);
    }
  });

  it("a custom text keeps its English while its Ukrainian is unchanged, and drops it once it changes", async () => {
    const english = { text: "Smoky", provenance: "human" } as const;
    const a = await animal({
      colour: { kind: "custom", text: { uk: "Димчасте", en: english } },
      medicalNotes: {
        uk: "Без особливостей.",
        en: { text: "Nothing special.", provenance: "human" },
      },
    });
    const kept = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: { colour: { kind: "custom", text: { uk: "Димчасте", en: english } } },
    });
    expect(kept.body.version).toBe(a.version);
    const changed = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: {
        colour: { kind: "custom", text: { uk: "Сіро-димчасте", en: english } },
        medicalNotes: { uk: "Потребує дієти.", en: { text: "Needs a diet.", provenance: "human" } },
      },
    });
    expect(changed.status).toBe(200);
    const after = await reload(a.id);
    expect(after.colour).toEqual({ kind: "custom", text: { uk: "Сіро-димчасте", en: null } });
    expect(after.medicalNotes).toEqual({ uk: "Потребує дієти.", en: null });
  });

  it("refuses a custom temperament over its cap with BAD_REQUEST, writing nothing", async () => {
    const a = await animal();
    const refused = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: { temperament: [{ kind: "custom", text: { uk: "я".repeat(41), en: null } }] },
    });
    expect(refused.status).toBe(400);
    expect((await reload(a.id)).temperament).toEqual([]);
    expect(await animalLines()).toEqual([]);
  });

  /**
   * D3 (Oleksii: "keep the chosen «Станом на» date"): the form shows the
   * stored bucket and its date, so re-sending them is "no change", even for a
   * bucket stamped at save time before D3 (compared as Kyiv calendar dates).
   */
  it("re-sending the stored bucket and «as of» date keeps the stored age and records no change", async () => {
    const declaredAt = new Date("2026-10-15T21:30:00.000Z"); // 00:30 on the 16th in Kyiv
    const a = await animal({ age: { kind: "declared_bucket", bucket: "young", declaredAt } });
    const result = await call<KabinetAnimalView>(
      "shelter.animals.update",
      {
        animalId: a.id,
        expectedVersion: a.version,
        patch: { age: { kind: "declared_bucket", bucket: "young", asOf: "2026-10-16" } },
      },
      { now: new Date("2026-10-17T09:00:00.000Z") },
    );
    expect(result.status).toBe(200);
    expect(result.body.version).toBe(a.version);
    expect((await reload(a.id)).age).toEqual({
      kind: "declared_bucket",
      bucket: "young",
      declaredAt,
    });
    expect(await animalLines()).toEqual([]);
  });

  it("a bucket is stored as of the date the shelter chose, not the save time (D3), and recorded", async () => {
    const a = await animal({
      age: {
        kind: "declared_bucket",
        bucket: "young",
        declaredAt: new Date("2019-01-01T00:00:00.000Z"),
      },
    });
    const result = await call<KabinetAnimalView>(
      "shelter.animals.update",
      {
        animalId: a.id,
        expectedVersion: a.version,
        patch: { age: { kind: "declared_bucket", bucket: "adult", asOf: "2026-03-02" } },
      },
      { now: new Date("2026-10-17T09:00:00.000Z") },
    );
    expect(result.status).toBe(200);
    expect(result.body.version).toBe(a.version + 1);
    expect((await reload(a.id)).age).toEqual({
      kind: "declared_bucket",
      bucket: "adult",
      declaredAt: new Date("2026-03-02T00:00:00.000Z"),
    });
    expect(
      (await animalLines()).map((l) => (l.kind === "animal_edited" ? l.fields : l.kind)),
    ).toEqual([["age"]]);
  });

  it("a birth date is stored at day precision", async () => {
    const a = await animal();
    const result = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: a.id,
      expectedVersion: a.version,
      patch: { age: { kind: "birth_date", date: "2025-05-20" } },
    });
    expect(result.status).toBe(200);
    expect((await reload(a.id)).age).toEqual({
      kind: "birth_date",
      date: new Date("2025-05-20T00:00:00.000Z"),
      precision: "day",
    });
  });

  /** Age as a declared range (owner, 2026-11-12): stored with its «as of» date, as a bucket is. */
  describe("a declared range", () => {
    const now = new Date("2026-10-17T09:00:00.000Z");
    const save = (a: { id: string; version: number }, age: unknown, at = now) =>
      call<KabinetAnimalView>(
        "shelter.animals.update",
        { animalId: a.id, expectedVersion: a.version, patch: { age } },
        { now: at },
      );

    it("is stored with the date the shelter chose, at UTC midnight, and recorded", async () => {
      const a = await animal();
      const result = await save(a, { kind: "declared_range", range: "3_4", asOf: "2026-09-01" });
      expect(result.status).toBe(200);
      expect((await reload(a.id)).age).toEqual({
        kind: "declared_range",
        range: "3_4",
        declaredAt: new Date("2026-09-01T00:00:00.000Z"),
      });
      expect(
        (await animalLines()).map((l) => (l.kind === "animal_edited" ? l.fields : l.kind)),
      ).toEqual([["age"]]);
    });

    it("declared today before 03:00 Kyiv is anchored at now, not at the UTC midnight still ahead", async () => {
      const kyivAt0130 = new Date("2026-10-16T22:30:00.000Z");
      const a = await animal();
      const result = await save(
        a,
        { kind: "declared_range", range: "1_2", asOf: "2026-10-17" },
        kyivAt0130,
      );
      expect(result.status).toBe(200);
      expect((await reload(a.id)).age).toEqual({
        kind: "declared_range",
        range: "1_2",
        declaredAt: kyivAt0130,
      });
    });

    it("re-sent with the same range and date is no change: nothing restamped or recorded", async () => {
      const declaredAt = new Date("2026-09-01T00:00:00.000Z");
      const a = await animal({ age: { kind: "declared_range", range: "5_7", declaredAt } });
      const result = await save(a, { kind: "declared_range", range: "5_7", asOf: "2026-09-01" });
      expect(result.status).toBe(200);
      expect(result.body.version).toBe(a.version);
      expect((await reload(a.id)).age).toEqual({
        kind: "declared_range",
        range: "5_7",
        declaredAt,
      });
      expect(await animalLines()).toEqual([]);
    });

    it("replaces a stored bucket", async () => {
      const a = await animal({
        age: {
          kind: "declared_bucket",
          bucket: "young",
          declaredAt: new Date("2026-09-01T00:00:00.000Z"),
        },
      });
      const result = await save(a, { kind: "declared_range", range: "1_2", asOf: "2026-09-01" });
      expect(result.status).toBe(200);
      expect(result.body.version).toBe(a.version + 1);
      expect((await reload(a.id)).age).toEqual({
        kind: "declared_range",
        range: "1_2",
        declaredAt: new Date("2026-09-01T00:00:00.000Z"),
      });
    });
  });

  /** D3: "Refuse a date in the future (Kyiv) or older than 30 years." */
  describe("the age date is refused outside Kyiv's today and thirty years back", () => {
    // 01:30 on 17 October in Kyiv, while UTC's date is still the 16th.
    const now = new Date("2026-10-16T22:30:00.000Z");
    const update = async (age: unknown) => {
      const a = await animal();
      const result = await call<{ data?: unknown }>(
        "shelter.animals.update",
        { animalId: a.id, expectedVersion: a.version, patch: { age } },
        { now },
      );
      return { result, stored: await reload(a.id), before: a };
    };

    it.each([
      [
        "Kyiv's today as an «as of»",
        { kind: "declared_bucket", bucket: "baby", asOf: "2026-10-17" },
      ],
      ["exactly thirty years ago as a birth date", { kind: "birth_date", date: "1996-10-17" }],
    ])("accepts %s", async (_label, age) => {
      expect((await update(age)).result.status).toBe(200);
    });

    it.each([
      [
        "Kyiv's tomorrow as an «as of»",
        { kind: "declared_bucket", bucket: "baby", asOf: "2026-10-18" },
        "future",
      ],
      ["Kyiv's tomorrow as a birth date", { kind: "birth_date", date: "2026-10-18" }, "future"],
      ["thirty years and a day back", { kind: "birth_date", date: "1996-10-16" }, "too_old"],
      [
        "Kyiv's tomorrow as a range's «as of»",
        { kind: "declared_range", range: "1_2", asOf: "2026-10-18" },
        "future",
      ],
      [
        "a range's «as of» thirty years and a day back",
        { kind: "declared_range", range: "10_plus", asOf: "1996-10-16" },
        "too_old",
      ],
    ])("refuses %s with AGE_DATE_OUT_OF_RANGE, writing nothing", async (_label, age, problem) => {
      const { result, stored, before } = await update(age);
      expect(result.status).toBe(422);
      expect(result.body).toMatchObject({ code: "AGE_DATE_OUT_OF_RANGE", data: { problem } });
      expect(stored.age).toEqual(before.age);
      expect(stored.version).toBe(before.version);
    });
  });

  it("each of the six moves records animal_listing_changed with from and to", async () => {
    /** K-Q18 (review finding 5): a note can name an adopter, and history can't be erased. */
    const NOTE = "Забрала пані Олена";
    const base = Date.now();
    const at = (i: number) => new Date(base + i * 1000);
    const a = await animal({ listing: { kind: "draft" }, photos: [PHOTO] });
    const moves = [
      { event: { type: "publish" }, from: "draft", to: "published" },
      { event: { type: "reserve" }, from: "published", to: "reserved" },
      { event: { type: "release" }, from: "reserved", to: "published" },
      {
        event: { type: "withdraw", reason: { code: "transferred", note: NOTE } },
        recorded: { type: "withdraw", reason: { code: "transferred" } },
        from: "published",
        to: "withdrawn",
      },
      { event: { type: "restore_to_draft" }, from: "withdrawn", to: "draft" },
    ] as const;
    for (const [i, move] of moves.entries()) {
      const moved = await call(
        "shelter.animals.transition",
        { animalId: a.id, event: move.event },
        { now: at(i) },
      );
      expect(moved.status, move.event.type).toBe(200);
    }
    const b = await animal();
    expect(
      (
        await call(
          "shelter.animals.transition",
          { animalId: b.id, event: { type: "adopt" } },
          { now: at(moves.length) },
        )
      ).status,
    ).toBe(200);

    const expected = [
      ...moves.map(({ event, from, to, ...move }, i) => ({
        kind: "animal_listing_changed",
        at: at(i),
        actor: ACTOR,
        animalId: a.id,
        animalName: a.name,
        event: "recorded" in move ? move.recorded : event,
        from,
        to,
      })),
      {
        kind: "animal_listing_changed",
        at: at(moves.length),
        actor: ACTOR,
        animalId: b.id,
        animalName: b.name,
        event: { type: "adopt" },
        from: "published",
        to: "adopted",
      },
    ];
    // historyOf is newest first.
    expect((await animalLines()).reverse()).toEqual(expected);
    // The stored history jsonb holds no trace of the note.
    const stored = JSON.stringify(
      await db.select({ entry: shelterHistory.entry }).from(shelterHistory),
    );
    expect(stored).toContain('"transferred"');
    expect(stored).not.toContain(NOTE);
    expect(stored).not.toContain('"note"');
  });

  it("a withdrawal keeps its note on the listing, not in history (K-Q18)", async () => {
    const NOTE = "Забрала пані Олена";
    const a = await animal();
    const moved = await call("shelter.animals.transition", {
      animalId: a.id,
      event: { type: "withdraw", reason: { code: "other", note: NOTE } },
    });
    expect(moved.status).toBe(200);
    const after = await reload(a.id);
    expect(after.listing).toMatchObject({
      kind: "withdrawn",
      reason: { code: "other", note: NOTE },
    });
    const stored = JSON.stringify(
      await db.select({ entry: shelterHistory.entry }).from(shelterHistory),
    );
    expect(stored).toContain('"other"');
    expect(stored).not.toContain(NOTE);
  });

  /**
   * S1 (Oleksii: "no history for «Ще шукає» / undo"), which /pro now states
   * (his Q1 answer: «Натискання «Ще шукає» чи «Ще домовляються» в історію не
   * потрапляють…»): no line of any kind, not only no animal line.
   */
  it("confirm and undo record nothing", async () => {
    const a = await animal();
    const before = await kabinetShelterRepo(db).historyOf(shelter.id);
    const t = new Date();
    expect((await call("shelter.animals.confirm", { animalId: a.id }, { now: t })).status).toBe(
      200,
    );
    expect(
      (
        await call(
          "shelter.animals.undoConfirm",
          { animalId: a.id },
          { now: new Date(t.getTime() + 1000) },
        )
      ).status,
    ).toBe(200);
    expect(await animalLines()).toEqual([]);
    expect(await kabinetShelterRepo(db).historyOf(shelter.id)).toEqual(before);
  });

  it("deleteDraft records animal_deleted with the name it had", async () => {
    const draft = await animal({ listing: { kind: "draft" }, name: "Пиріжок" });
    const now = new Date("2026-10-16T12:00:00.000Z");
    expect(
      (await call("shelter.animals.deleteDraft", { animalId: draft.id }, { now })).status,
    ).toBe(200);
    expect(await animalLines()).toEqual([
      { kind: "animal_deleted", at: now, actor: ACTOR, animalId: draft.id, animalName: "Пиріжок" },
    ]);
  });

  it("a refused write records nothing: a stale edit, an illegal move, a refused delete", async () => {
    const a = await animal();
    expect(
      (
        await call("shelter.animals.update", {
          animalId: a.id,
          expectedVersion: a.version + 1,
          patch: { name: "x" },
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await call("shelter.animals.transition", {
          animalId: a.id,
          event: { type: "restore_to_draft" },
        })
      ).status,
    ).toBe(409);
    const referenced = await animal({ listing: { kind: "draft" } });
    const adopter = makeAdopter();
    await adopterRepo(db).insert(adopter);
    await revealRepo(db).insert(
      makeReveal({
        adopterId: adopter.id,
        animalId: referenced.id,
        shelterId: referenced.shelterId,
      }),
    );
    expect((await call("shelter.animals.deleteDraft", { animalId: referenced.id })).status).toBe(
      409,
    );
    expect(await animalLines()).toEqual([]);
  });

  /** The shelter's own history view returns them by name, with no ids (RG-Q8). */
  it("shelter.history.list returns the lines by animal name, without the animal id", async () => {
    const draft = await animal({ listing: { kind: "draft" }, name: "Пиріжок" });
    await call("shelter.animals.deleteDraft", { animalId: draft.id });
    const listed = await call<{ items: unknown[] }>("shelter.history.list", {
      cursor: null,
      limit: 10,
    });
    expect(listed.status).toBe(200);
    expect(listed.body.items).toEqual([
      expect.objectContaining({
        kind: "animal_deleted",
        actor: { kind: "shelter" },
        animalName: "Пиріжок",
      }),
    ]);
    expect(JSON.stringify(listed.body)).not.toContain(draft.id);
  });
});

describe("the kabinet's own rate limits (HS-Q10)", () => {
  const tight = (perUser: number, perIp: number): KabinetLimiters => ({
    perUser: inMemoryRateLimiter({ windowMs: 60_000, maxRequests: perUser }),
    perIp: inMemoryRateLimiter({ windowMs: 60_000, maxRequests: perIp }),
  });

  it("pins Oleksii's numbers: 100 a minute per user, 300 a minute per IP", () => {
    expect(KABINET_RATE_LIMITS).toEqual({
      perUser: { windowMs: 60_000, maxRequests: 100 },
      perIp: { windowMs: 60_000, maxRequests: 300 },
    });
  });

  it("limits per signed-in user, whatever the IP", async () => {
    const limiters = tight(2, 1000);
    const as = (ip: string) => call("shelter.profile.get", {}, { limiters, ip, userId: "u1" });
    expect((await as("198.51.100.1")).status).toBe(200);
    expect((await as("198.51.100.2")).status).toBe(200);
    expect((await as("198.51.100.3")).status).toBe(429);
    // Another user is a separate budget.
    expect((await call("shelter.profile.get", {}, { limiters, userId: "u2" })).status).toBe(200);
  });

  it("backstops per IP for everyone, signed in or not", async () => {
    const limiters = tight(1000, 2);
    const ip = "198.51.100.9";
    expect((await call("shelter.profile.get", {}, { limiters, ip, userId: "u1" })).status).toBe(
      200,
    );
    expect((await call("shelter.profile.get", {}, { limiters, ip, userId: "u2" })).status).toBe(
      200,
    );
    expect(
      (
        await call(
          "shelter.profile.get",
          {},
          { limiters, ip, userId: null, principal: { kind: "anonymous" } },
        )
      ).status,
    ).toBe(429);
  });

  /** Carrier NAT puts shelters and adopters behind one IP: the two budgets must never be one. */
  it("the kabinet route never uses the adopter limiter", () => {
    const route = readFileSync(join(__dirname, "../app/api/kabinet/[...rpc]/route.ts"), "utf8");
    expect(route).not.toContain("apiRateLimiter");
    expect(route).toContain("kabinetLimiters");
  });
});

/**
 * HS-T9 (Oleksii): "No listing move (publish, reserve, release, adopt,
 * withdraw, back-to-draft, confirm, undo) touches last_updated_at. Add one
 * test per move." Each starts from the state the move needs, makes the move
 * through the served router, and checks the edit time both as stored and as
 * returned.
 */
describe("no listing move touches last_updated_at (HS-T9)", () => {
  const EDITED = new Date("2026-08-01T00:00:00.000Z");
  const PUBLISHED = new Date("2026-07-01T00:00:00.000Z");
  const photo = { storageKey: "a/1.jpg", width: 1200, height: 900, alt: null };
  const published = {
    kind: "published",
    publishedAt: PUBLISHED,
    confirmedAt: PUBLISHED,
    undoable: null,
  } as const;
  const reserved = {
    kind: "reserved",
    since: PUBLISHED,
    publishedAt: PUBLISHED,
    confirmedAt: PUBLISHED,
    undoable: null,
  } as const;
  const withdrawn = {
    kind: "withdrawn",
    withdrawnAt: PUBLISHED,
    reason: { code: "listing_error", note: null },
  } as const;

  // [move, starting state, procedure, input, what the stored listing must show afterwards]
  const cases: [
    string,
    AnimalFixtureOverrides,
    string,
    (id: string) => unknown,
    (after: Animal) => void,
  ][] = [
    [
      "publish",
      { listing: { kind: "draft" }, photos: [photo] },
      "shelter.animals.transition",
      (id) => ({ animalId: id, event: { type: "publish" } }),
      (after) => expect(after.listing.kind).toBe("published"),
    ],
    [
      "reserve",
      { listing: published },
      "shelter.animals.transition",
      (id) => ({ animalId: id, event: { type: "reserve" } }),
      (after) => expect(after.listing.kind).toBe("reserved"),
    ],
    [
      "release",
      { listing: reserved },
      "shelter.animals.transition",
      (id) => ({ animalId: id, event: { type: "release" } }),
      (after) => expect(after.listing.kind).toBe("published"),
    ],
    [
      "adopt",
      { listing: published },
      "shelter.animals.transition",
      (id) => ({ animalId: id, event: { type: "adopt" } }),
      (after) => expect(after.listing.kind).toBe("adopted"),
    ],
    [
      "withdraw",
      { listing: published },
      "shelter.animals.transition",
      (id) => ({
        animalId: id,
        event: { type: "withdraw", reason: { code: "transferred", note: null } },
      }),
      (after) => expect(after.listing.kind).toBe("withdrawn"),
    ],
    [
      "back-to-draft",
      { listing: withdrawn },
      "shelter.animals.transition",
      (id) => ({ animalId: id, event: { type: "restore_to_draft" } }),
      (after) => expect(after.listing.kind).toBe("draft"),
    ],
    [
      "confirm",
      { listing: published },
      "shelter.animals.confirm",
      (id) => ({ animalId: id }),
      // Still published, so the kind proves nothing: the confirmation must have moved.
      (after) =>
        expect((after.listing as { confirmedAt: Date }).confirmedAt.getTime()).toBeGreaterThan(
          PUBLISHED.getTime(),
        ),
    ],
  ];

  for (const [move, start, procedure, input, reached] of cases) {
    it(`${move} leaves last_updated_at as it was`, async () => {
      const a = await animal({ ...start, lastUpdatedAt: EDITED });
      const result = await call<{ lastUpdatedAt?: Date; animal?: { lastUpdatedAt: Date } }>(
        procedure,
        input(a.id),
      );
      expect(result.status).toBe(200);
      expect(result.body.lastUpdatedAt ?? result.body.animal?.lastUpdatedAt).toEqual(EDITED);
      const after = await reload(a.id);
      expect(after.lastUpdatedAt).toEqual(EDITED);
      // RG-Q7: a move never bumps the edit guard either.
      expect(after.version).toBe(a.version);
      // The move really happened: "unchanged" proves nothing about a write that never ran.
      reached(after);
    });
  }

  it("undo leaves last_updated_at as it was", async () => {
    const a = await animal({ listing: published, lastUpdatedAt: EDITED });
    const t = new Date();
    expect((await call("shelter.animals.confirm", { animalId: a.id }, { now: t })).status).toBe(
      200,
    );
    const undone = await call<KabinetAnimalView>(
      "shelter.animals.undoConfirm",
      { animalId: a.id },
      { now: t },
    );
    expect(undone.status).toBe(200);
    expect(undone.body.lastUpdatedAt).toEqual(EDITED);
    const after = await reload(a.id);
    expect(after.lastUpdatedAt).toEqual(EDITED);
    // The undo really happened: the stored confirmation is back where it was.
    expect(after.listing).toMatchObject({ kind: "published", confirmedAt: PUBLISHED });
  });
});

describe("shelter.history.list (RG-Q8)", () => {
  const MOD = "11111111-1111-4111-8111-111111111111";

  it("shows the shelter its own history: operator by display name, no ids, newest first, paged", async () => {
    const repo = kabinetShelterRepo(db);
    // The operator's change, then the shelter's own: the newer one must come first.
    expect(
      (
        await repo.applyAudited({
          shelterId: shelter.id,
          expectedVersion: 0,
          change: { kind: "description", description: { uk: "Щосуботи", en: null } },
          entry: {
            kind: "description_changed",
            at: new Date("2026-10-01T00:00:00.000Z"),
            actor: { kind: "moderator", moderatorId: MOD as never },
            previous: null,
            next: { uk: "Щосуботи", en: null },
          },
          historyId: "h1",
          now: new Date("2026-10-01T00:00:00.000Z"),
        })
      ).kind,
    ).toBe("ok");
    const contact = { primary: { kind: "telegram", handle: "lapa_shelter" }, additional: [] };
    expect(
      (await call("shelter.profile.updateContact", { contact, expectedVersion: 1 })).status,
    ).toBe(200);

    const first = await call<{
      items: { kind: string; actor: unknown }[];
      nextCursor: string | null;
    }>("shelter.history.list", { cursor: null, limit: 1 });
    expect(first.status).toBe(200);
    expect(first.body.items).toHaveLength(1);
    expect(first.body.items[0]).toMatchObject({
      kind: "contact_changed",
      actor: { kind: "shelter" },
    });
    expect(first.body.nextCursor).not.toBeNull();

    const second = await call<{
      items: { kind: string; actor: unknown }[];
      nextCursor: string | null;
    }>("shelter.history.list", { cursor: first.body.nextCursor, limit: 1 });
    expect(second.body.items[0]).toMatchObject({
      kind: "description_changed",
      actor: { kind: "operator", displayName: "Олексій" },
    });
    expect(second.body.nextCursor).toBeNull();
    const json = JSON.stringify([first.body, second.body]);
    expect(json).not.toContain(MOD);
    expect(json).not.toContain(ADMIN);
  });
});

/**
 * K3 (PR 4) through the served router: a name-and-species draft filled in
 * and published (K-Q5, F-B1), clearing the description (T4), and the English
 * cleared when the Ukrainian changes (T5).
 */
describe("K3: drafts, readiness and the description", () => {
  const PHOTO = { storageKey: "animals/k3/1", width: 800, height: 1000, alt: null };
  const DESCRIPTION = { uk: "Спокійна, любить гуляти.", en: null };
  const AGE = {
    kind: "declared_bucket",
    bucket: "young",
    declaredAt: new Date("2026-09-01"),
  } as const;
  const lines = async () =>
    (await kabinetShelterRepo(db).historyOf(shelter.id)).filter((entry) =>
      entry.kind.startsWith("animal_"),
    );

  async function bareDraft(overrides: Parameters<typeof makeDraftAnimal>[0] = {}) {
    const draft = makeDraftAnimal({ shelterId: shelter.id, ...overrides });
    await animalRepo(db).insert(draft, cityId as never);
    return draft;
  }

  const publish = (animalId: string) =>
    call<{ code?: string; data?: { gaps: { kind: string }[] } }>("shelter.animals.transition", {
      animalId,
      event: { type: "publish" },
    });

  it("publishing a name-and-species draft answers every gap, in form order", async () => {
    const draft = await bareDraft();
    const result = await publish(draft.id);
    expect(result.status).toBe(422);
    expect(result.body).toMatchObject({
      code: "PUBLISH_REQUIREMENTS_UNMET",
      data: {
        gaps: [
          { kind: "sex" },
          { kind: "size" },
          { kind: "age" },
          { kind: "description" },
          { kind: "photo" },
        ],
      },
    });
    expect((await reload(draft.id)).listing.kind).toBe("draft");
    expect(await lines()).toEqual([]);
  });

  it.each([
    ["sex", { size: "small", age: AGE, description: DESCRIPTION, photos: [PHOTO] }],
    ["size", { sex: "male", age: AGE, description: DESCRIPTION, photos: [PHOTO] }],
    ["age", { sex: "male", size: "small", description: DESCRIPTION, photos: [PHOTO] }],
    ["description", { sex: "male", size: "small", age: AGE, photos: [PHOTO] }],
    ["photo", { sex: "male", size: "small", age: AGE, description: DESCRIPTION }],
  ] as const)("a draft missing only its %s answers exactly that gap", async (kind, filled) => {
    const draft = await bareDraft(filled);
    const result = await publish(draft.id);
    expect(result.status).toBe(422);
    expect(result.body.data?.gaps).toEqual([{ kind }]);
  });

  it("a draft filled in through update then publishes, with its facts on the listed animal", async () => {
    const draft = await bareDraft({ photos: [PHOTO] });
    const filled = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: draft.id,
      expectedVersion: draft.version,
      patch: {
        sex: "male",
        size: "small",
        age: { kind: "declared_bucket", bucket: "young", asOf: "2026-09-01" },
        description: DESCRIPTION,
      },
    });
    expect(filled.status).toBe(200);
    expect(filled.body.listing.kind).toBe("draft");
    const published = await publish(draft.id);
    expect(published.status).toBe(200);
    const stored = await reload(draft.id);
    expect(stored).toMatchObject({ size: "small", description: DESCRIPTION });
    expect(stored.listing.kind).toBe("published");
  });

  it("clearing a draft's description stores null and records one description edit", async () => {
    const draft = await bareDraft({ description: DESCRIPTION });
    const result = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: draft.id,
      expectedVersion: draft.version,
      patch: { description: null },
    });
    expect(result.status).toBe(200);
    expect(result.body.description).toBeNull();
    expect((await reload(draft.id)).description).toBeNull();
    expect((await lines()).map((l) => (l.kind === "animal_edited" ? l.fields : l.kind))).toEqual([
      ["description"],
    ]);
  });

  it("clearing a published animal's description is LISTING_FACT_REQUIRED, writing nothing", async () => {
    const listed = await animal();
    const result = await call<{ code?: string; data?: unknown }>("shelter.animals.update", {
      animalId: listed.id,
      expectedVersion: listed.version,
      patch: { description: null },
    });
    expect(result.status).toBe(422);
    expect(result.body).toMatchObject({
      code: "LISTING_FACT_REQUIRED",
      data: { field: "description" },
    });
    const stored = await reload(listed.id);
    expect(stored.description).toEqual(listed.description);
    expect(stored.version).toBe(listed.version);
    expect(await lines()).toEqual([]);
  });

  it("setting a published animal's sex to unknown is LISTING_FACT_REQUIRED, writing nothing (SF-F1)", async () => {
    const listed = await animal();
    const result = await call<{ code?: string; data?: unknown }>("shelter.animals.update", {
      animalId: listed.id,
      expectedVersion: listed.version,
      patch: { sex: "unknown" },
    });
    expect(result.status).toBe(422);
    expect(result.body).toMatchObject({
      code: "LISTING_FACT_REQUIRED",
      data: { field: "sex" },
    });
    const stored = await reload(listed.id);
    expect(stored.sex).toBe(listed.sex);
    expect(stored.version).toBe(listed.version);
    expect(await lines()).toEqual([]);
  });

  it("a draft can be saved and stay at sex unknown (SF-F1, must not regress)", async () => {
    const draft = await bareDraft({ photos: [PHOTO] });
    const result = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: draft.id,
      expectedVersion: draft.version,
      patch: {
        size: "small",
        age: { kind: "declared_bucket", bucket: "young", asOf: "2026-09-01" },
        description: DESCRIPTION,
      },
    });
    expect(result.status).toBe(200);
    expect(result.body.sex).toBe("unknown");
    const stored = await reload(draft.id);
    expect(stored.sex).toBe("unknown");
    expect(stored.listing.kind).toBe("draft");
  });

  it("a changed Ukrainian description drops the English; an unchanged one keeps it (T5)", async () => {
    const english = { text: "Calm, likes walks.", provenance: "human" } as const;
    const listed = await animal({ description: { uk: "Спокійна.", en: english } });
    const same = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: listed.id,
      expectedVersion: listed.version,
      patch: { description: { uk: "Спокійна.", en: english }, name: "Інше імʼя" },
    });
    expect(same.status).toBe(200);
    expect((await reload(listed.id)).description).toEqual({ uk: "Спокійна.", en: english });
    const changed = await call<KabinetAnimalView>("shelter.animals.update", {
      animalId: listed.id,
      expectedVersion: listed.version + 1,
      patch: { description: { uk: "Спокійна й лагідна.", en: english } },
    });
    expect(changed.status).toBe(200);
    expect((await reload(listed.id)).description).toEqual({ uk: "Спокійна й лагідна.", en: null });
  });
});
/**
 * K2 (PR 5) through the served router: N5's stale filter (K2 sheet P7), the
 * row's age and gaps (P3), one page as a fixed number of statements, and the
 * withdrawal reason as the kabinet takes it (P6, question 10).
 */
describe("K2: the animal list", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const NOW = new Date("2026-10-18T12:00:00.000Z");
  const PHOTO = { storageKey: "animals/k2/1", width: 800, height: 1000, alt: null };
  /** A visible listing last confirmed `days` days (and a minute) before NOW. */
  const confirmedDaysAgo = (kind: "published" | "reserved", days: number) => {
    const confirmedAt = new Date(NOW.getTime() - days * DAY - 60_000);
    return kind === "published"
      ? ({ kind, publishedAt: confirmedAt, confirmedAt, undoable: null } as const)
      : ({
          kind,
          since: confirmedAt,
          publishedAt: confirmedAt,
          confirmedAt,
          undoable: null,
        } as const);
  };
  type Row = { id: string; age: unknown; publishGaps: { kind: string }[] };
  type Page = {
    items: Row[];
    nextCursor: string | null;
    counts: Record<string, number>;
    staleCount: number;
  };
  const list = (filter: unknown, cursor: string | null = null, limit = 50) =>
    call<Page>("shelter.animals.list", { filter, cursor, limit }, { now: NOW });

  /**
   * Literal ages, as in the strip's own test: "понад 30 днів", so 31 days
   * unconfirmed is stale and 30 days is not, published or reserved alike.
   */
  it("the stale filter pages exactly the cards the strip counts, past the first page", async () => {
    const stale = [
      await animal({ listing: confirmedDaysAgo("published", 31) }),
      await animal({ listing: confirmedDaysAgo("published", 90) }),
      await animal({ listing: confirmedDaysAgo("reserved", 31) }),
    ];
    await animal({ listing: confirmedDaysAgo("published", 30) });
    await animal({ listing: confirmedDaysAgo("reserved", 30) });
    await animal({ listing: { kind: "draft" } });

    const first = await list({ kind: "stale" }, null, 2);
    expect(first.status).toBe(200);
    expect(first.body.items).toHaveLength(2);
    expect(first.body.nextCursor).not.toBeNull();
    const second = await list({ kind: "stale" }, first.body.nextCursor, 2);
    expect(second.status).toBe(200);
    expect(second.body.nextCursor).toBeNull();
    const listed = [...first.body.items, ...second.body.items].map((row) => row.id);
    expect(listed.sort()).toEqual(stale.map((a) => a.id).sort());
    expect(first.body.staleCount).toBe(3);
    // The chips show the whole inventory whatever the filter.
    expect(first.body.counts).toEqual({
      draft: 1,
      published: 3,
      reserved: 2,
      adopted: 0,
      withdrawn: 0,
    });
  });

  it("a stale page's cursor can't page the whole list or a kind, nor theirs the stale list", async () => {
    for (let i = 0; i < 3; i += 1) await animal({ listing: confirmedDaysAgo("published", 40) });
    const stalePage = await list({ kind: "stale" }, null, 1);
    const allPage = await list({ kind: "all" }, null, 1);
    expect(stalePage.body.nextCursor).not.toBeNull();
    expect(allPage.body.nextCursor).not.toBeNull();
    for (const [filter, cursor] of [
      [{ kind: "all" }, stalePage.body.nextCursor],
      [{ kind: "listing", listing: "published" }, stalePage.body.nextCursor],
      [{ kind: "stale" }, allPage.body.nextCursor],
    ] as const) {
      const result = await list(filter, cursor, 1);
      expect(result.status, JSON.stringify(filter)).toBe(400);
      expect((result.body as unknown as { code: string }).code).toBe("INVALID_CURSOR");
    }
  });

  /** Decision #15's filter binding, kind to kind (review of #126, finding 2). */
  it("a draft page's cursor can't page the published list: the kind is part of the binding", async () => {
    for (let i = 0; i < 3; i += 1) await animal({ listing: { kind: "draft" } });
    for (let i = 0; i < 3; i += 1) await animal({ listing: confirmedDaysAgo("published", 1) });
    const drafts = await list({ kind: "listing", listing: "draft" }, null, 1);
    expect(drafts.body.nextCursor).not.toBeNull();
    const replayed = await list(
      { kind: "listing", listing: "published" },
      drafts.body.nextCursor,
      1,
    );
    expect(replayed.status).toBe(400);
    expect((replayed.body as unknown as { code: string }).code).toBe("INVALID_CURSOR");
  });

  /**
   * Commitment #2 (review of #126, finding 1): nothing the list answers may vary with what
   * adopters did, the stale strip and its filter included.
   */
  it("an adopter's reveal changes nothing the list answers", async () => {
    const watched = await animal({ listing: confirmedDaysAgo("published", 40) });
    await animal({ listing: confirmedDaysAgo("published", 2) });
    await animal({ listing: { kind: "draft" } });
    const read = async () => ({
      all: (await list({ kind: "all" })).body,
      stale: (await list({ kind: "stale" })).body,
      published: (await list({ kind: "listing", listing: "published" })).body,
    });
    const before = await read();
    const adopter = makeAdopter();
    await adopterRepo(db).insert(adopter);
    await revealRepo(db).insert(
      makeReveal({
        adopterId: adopter.id,
        animalId: watched.id,
        shelterId: shelter.id,
        revealedAt: NOW,
      }),
    );
    expect(await read()).toEqual(before);
  });

  it("each row carries its age and its own publish gaps, in form order", async () => {
    const bare = makeDraftAnimal({ shelterId: shelter.id });
    await animalRepo(db).insert(bare, cityId as never);
    const partial = makeDraftAnimal({
      shelterId: shelter.id,
      sex: "male",
      size: "small",
      age: { kind: "declared_bucket", bucket: "young", declaredAt: new Date("2026-09-01") },
    });
    await animalRepo(db).insert(partial, cityId as never);
    const shownWithout = await animal({ photos: [] });
    const shownWith = await animal({ photos: [PHOTO] });

    const rows = new Map((await list({ kind: "all" })).body.items.map((row) => [row.id, row]));
    expect(rows.get(bare.id)).toMatchObject({
      age: null,
      publishGaps: [
        { kind: "sex" },
        { kind: "size" },
        { kind: "age" },
        { kind: "description" },
        { kind: "photo" },
      ],
    });
    expect(rows.get(partial.id)).toMatchObject({
      age: partial.age,
      publishGaps: [{ kind: "description" }, { kind: "photo" }],
    });
    expect(rows.get(shownWithout.id)).toMatchObject({
      age: shownWithout.age,
      publishGaps: [{ kind: "photo" }],
    });
    expect(rows.get(shownWith.id)).toMatchObject({ age: shownWith.age, publishGaps: [] });
  });

  /**
   * No N+1: every statement a list call starts is counted at the database
   * handle, and a page of thirteen costs what a page of one does.
   */
  it("a page costs the same three statements whatever its size", async () => {
    const counting = () => {
      let statements = 0;
      const STARTS = new Set(["select", "insert", "update", "delete", "with", "execute"]);
      const wrapped = new Proxy(db, {
        get(target, property) {
          const value = Reflect.get(target, property, target);
          if (typeof value !== "function") return value;
          return (...args: unknown[]) => {
            if (typeof property === "string" && STARTS.has(property)) statements += 1;
            return value.apply(target, args);
          };
        },
      });
      return { wrapped, statements: () => statements };
    };
    const statementsFor = async () => {
      const { wrapped, statements } = counting();
      const result = await call<Page>(
        "shelter.animals.list",
        { filter: { kind: "all" }, cursor: null, limit: 50 },
        { now: NOW, database: wrapped },
      );
      expect(result.status).toBe(200);
      return { rows: result.body.items.length, statements: statements() };
    };
    await animal({ photos: [PHOTO] });
    const one = await statementsFor();
    for (let i = 0; i < 11; i += 1) {
      await animal({ photos: [PHOTO] });
    }
    await animal({ listing: { kind: "draft" } });
    const many = await statementsFor();
    expect(one.rows).toBe(1);
    expect(many.rows).toBe(13);
    expect(many.statements).toBe(one.statements);
    expect(one.statements).toBe(3);
  });

  it("withdrawing stores the note trimmed, and a blank note as none", async () => {
    const trimmed = await animal();
    const withdrawn = await call("shelter.animals.transition", {
      animalId: trimmed.id,
      event: {
        type: "withdraw",
        reason: { code: "transferred", note: "  До притулку в Бучі  " },
      },
    });
    expect(withdrawn.status).toBe(200);
    expect((await reload(trimmed.id)).listing).toMatchObject({
      kind: "withdrawn",
      reason: { code: "transferred", note: "До притулку в Бучі" },
    });

    const blank = await animal();
    const blankWithdrawn = await call("shelter.animals.transition", {
      animalId: blank.id,
      event: { type: "withdraw", reason: { code: "other", note: "   " } },
    });
    expect(blankWithdrawn.status).toBe(200);
    expect((await reload(blank.id)).listing).toMatchObject({
      kind: "withdrawn",
      reason: { code: "other", note: null },
    });
  });

  it.each([
    ["a note over 2,000 characters", { code: "other", note: "а".repeat(2001) }],
    ["adopted_elsewhere, which «Уже вдома» covers", { code: "adopted_elsewhere", note: null }],
  ])("a withdrawal with %s is BAD_REQUEST and writes nothing", async (_what, reason) => {
    const a = await animal();
    const result = await call("shelter.animals.transition", {
      animalId: a.id,
      event: { type: "withdraw", reason },
    });
    expect(result.status).toBe(400);
    expect(result.body.code).toBe("BAD_REQUEST");
    expect((await reload(a.id)).listing).toEqual(a.listing);
    expect(
      (await kabinetShelterRepo(db).historyOf(shelter.id)).filter((entry) =>
        entry.kind.startsWith("animal_"),
      ),
    ).toEqual([]);
  });
});

/**
 * Oleksii, verbatim: "add the endpoint test to #129. Two shelters seeded, an
 * admin of A calls shelter.animals.list through the served router: gets only
 * A's rows, and counts only A's." The list's rows, its chip counts and the
 * strip's stale count all come from the actor's shelter (the scope), never
 * from anything a caller sends; a support view entered on A reads A alike.
 */
describe("shelter.animals.list answers for the caller's shelter only (endpoint)", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const NOW = new Date("2026-10-18T12:00:00.000Z");
  const confirmed = (days: number) => {
    const at = new Date(NOW.getTime() - days * DAY - 60_000);
    return { kind: "published", publishedAt: at, confirmedAt: at, undoable: null } as const;
  };
  type Page = { items: { id: string }[]; counts: Record<string, number>; staleCount: number };

  it("an admin of A, and a support view entered on A, get A's rows, A's counts and A's stale cards", async () => {
    const other = makeShelter({
      displayName: "Притулок Б",
      publicLocation: { ...shelter.publicLocation, cityId: cityId as never },
    });
    await shelterRepo(db).insert(other);
    const seed = async (shelterId: string, overrides: AnimalFixtureOverrides) => {
      const a =
        overrides.listing?.kind === "draft"
          ? makeDraftAnimal({ shelterId: shelterId as never })
          : makeAnimal({ shelterId: shelterId as never, ...overrides });
      await animalRepo(db).insert(a, cityId as never);
      return a.id;
    };
    const mine = [
      await seed(shelter.id, { listing: { kind: "draft" } }),
      await seed(shelter.id, { listing: confirmed(2) }),
      await seed(shelter.id, { listing: confirmed(40) }),
      await seed(shelter.id, {
        listing: {
          kind: "reserved",
          since: NOW,
          publishedAt: NOW,
          confirmedAt: NOW,
          undoable: null,
        },
      }),
      await seed(shelter.id, {
        listing: { kind: "adopted", adoptedAt: NOW, showcase: { kind: "hidden" } },
      }),
    ];
    // B's: one of every kind but reserved, and two stale published cards.
    await seed(other.id, { listing: { kind: "draft" } });
    await seed(other.id, { listing: confirmed(40) });
    await seed(other.id, { listing: confirmed(90) });
    await seed(other.id, {
      listing: { kind: "adopted", adoptedAt: NOW, showcase: { kind: "hidden" } },
    });
    await seed(other.id, {
      listing: { kind: "withdrawn", withdrawnAt: NOW, reason: { code: "other", note: null } },
    });

    const support: KabinetPrincipal = {
      kind: "support_view",
      moderatorId: "11111111-1111-4111-8111-111111111111" as never,
      shelterId: shelter.id,
    };
    for (const principal of [asAdmin, support]) {
      const result = await call<Page>(
        "shelter.animals.list",
        { filter: { kind: "all" }, cursor: null, limit: 50 },
        { now: NOW, principal },
      );
      expect(result.status, principal.kind).toBe(200);
      expect(result.body.items.map((row) => row.id).sort(), principal.kind).toEqual(
        [...mine].sort(),
      );
      expect(result.body.counts, principal.kind).toEqual({
        draft: 1,
        published: 2,
        reserved: 1,
        adopted: 1,
        withdrawn: 0,
      });
      expect(result.body.staleCount, principal.kind).toBe(1);
    }
  });
});
