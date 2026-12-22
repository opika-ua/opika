import { describe, expect, it } from "vitest";
import {
  AnimalIdSchema,
  CityIdSchema,
  InvitationIdSchema,
  ModeratorIdSchema,
  ShelterAdminIdSchema,
} from "../primitives/ids";
import type { ShelterHistoryEntry, ShelterHistoryKind } from "./history";
import { ShelterHistoryEntrySchema } from "./history";
import { ShelterFacingHistoryItemSchema, shelterFacingHistoryOf } from "./history-shelter-facing";

const MOD = ModeratorIdSchema.parse("11111111-1111-4111-8111-111111111111");
const ADMIN_ID = ShelterAdminIdSchema.parse("33333333-3333-4333-8333-333333333333");
const ADMIN = { kind: "shelter_admin", shelterAdminId: ADMIN_ID } as const;
const INVITATION_ID = InvitationIdSchema.parse("44444444-4444-4444-8444-444444444444");
const ANIMAL_ID = AnimalIdSchema.parse("55555555-5555-4555-8555-555555555555");
const AT = new Date("2026-10-13T00:00:00.000Z");
const LINK = { url: "https://send.monobank.ua/jar/x", provider: "monobank_jar" } as const;
const CONTACT = { primary: { kind: "phone", e164: "+380501234567" }, additional: [] } as const;
const OPERATOR = "Олексій";

/** One entry per kind; the resubmission carries evidence, which must not survive projection. */
const ENTRIES: Record<ShelterHistoryKind, ShelterHistoryEntry> = {
  verification: {
    kind: "verification",
    event: {
      type: "resubmit",
      at: AT,
      actor: ADMIN,
      evidence: {
        items: [
          {
            kind: "site_visit",
            visitedAt: AT,
            visitedBy: MOD,
            note: "Візит: усе гаразд",
            recordedAt: AT,
            recordedBy: MOD,
          } as never,
        ],
        submittedAt: AT,
      },
    },
    from: "rejected",
    to: "pending",
  },
  contact_changed: {
    kind: "contact_changed",
    at: AT,
    actor: ADMIN,
    previous: CONTACT,
    next: CONTACT,
  },
  freshness_sentence_changed: {
    kind: "freshness_sentence_changed",
    at: AT,
    actor: { kind: "moderator", moderatorId: MOD },
    previous: null,
    next: { uk: "Щосуботи", en: null },
  },
  description_changed: {
    kind: "description_changed",
    at: AT,
    actor: ADMIN,
    previous: { uk: "Було", en: null },
    next: { uk: "Стало", en: null },
  },
  organisation_kind_changed: {
    kind: "organisation_kind_changed",
    at: AT,
    actor: ADMIN,
    previous: "shelter",
    next: "charity_fund",
  },
  logo_changed: {
    kind: "logo_changed",
    at: AT,
    actor: ADMIN,
    previous: null,
    next: { storageKey: "shelters/s/logo/0", width: 160, height: 160 },
  },
  donation_proposed: { kind: "donation_proposed", at: AT, actor: ADMIN, link: LINK },
  donation_proposal_cancelled: { kind: "donation_proposal_cancelled", at: AT, actor: ADMIN },
  donation_decided: {
    kind: "donation_decided",
    at: AT,
    moderatorId: MOD,
    decision: "approved",
    link: LINK,
    previousLive: null,
  },
  donation_removed: {
    kind: "donation_removed",
    at: AT,
    moderatorId: MOD,
    previousLive: LINK,
    clearedPending: false,
    reason: { code: "wrong_destination", note: "Веде на інший сайт" },
  },
  donation_suspended: {
    kind: "donation_suspended",
    at: AT,
    moderatorId: MOD,
    previousLive: LINK,
    outcome: "pending_kept",
  },
  verified_data_changed: {
    kind: "verified_data_changed",
    at: AT,
    moderatorId: MOD,
    change: {
      field: "legal_entity",
      previous: { kind: "unregistered_initiative", contactPersonName: "Олена" },
      next: { kind: "unregistered_initiative", contactPersonName: "Олена К." },
    },
  },
  premises_changed: {
    kind: "premises_changed",
    at: AT,
    moderatorId: MOD,
    previous: { kind: "not_recorded" },
    next: { kind: "foster_homes" },
  },
  shelter_created: { kind: "shelter_created", at: AT, moderatorId: MOD, via: "script" },
  shelter_registered: { kind: "shelter_registered", at: AT, shelterAdminId: ADMIN_ID },
  not_me_after_approval: { kind: "not_me_after_approval", at: AT },
  login_email_changed: {
    kind: "login_email_changed",
    at: AT,
    by: { kind: "operator", moderatorId: MOD, reason: "Заявник написав з іншої адреси" },
  },
  admin_invited: { kind: "admin_invited", at: AT, moderatorId: MOD, email: "olena@example.org" },
  admin_invitation_resent: {
    kind: "admin_invitation_resent",
    at: AT,
    moderatorId: MOD,
    email: "olena@example.org",
  },
  admin_removed: {
    kind: "admin_removed",
    at: AT,
    moderatorId: MOD,
    email: "olena@example.org",
    wasPending: true,
  },
  admin_joined: {
    kind: "admin_joined",
    at: AT,
    shelterAdminId: ADMIN_ID,
    invitationId: INVITATION_ID,
    email: "olena@example.org",
  },
  animals_imported: { kind: "animals_imported", at: AT, moderatorId: MOD, count: 4 },
  animal_created: {
    kind: "animal_created",
    at: new Date("2026-10-14T00:00:00.000Z"),
    actor: ADMIN,
    animalId: ANIMAL_ID,
    animalName: "Барсик",
  },
  animal_edited: {
    kind: "animal_edited",
    at: new Date("2026-10-15T00:00:00.000Z"),
    actor: ADMIN,
    animalId: ANIMAL_ID,
    animalName: "Барсик",
    fields: ["name", "age"],
  },
  animal_listing_changed: {
    kind: "animal_listing_changed",
    at: new Date("2026-10-16T00:00:00.000Z"),
    actor: ADMIN,
    animalId: ANIMAL_ID,
    animalName: "Барсик",
    event: { type: "withdraw", reason: { code: "other" } },
    from: "reserved",
    to: "withdrawn",
  },
  animal_deleted: {
    kind: "animal_deleted",
    at: new Date("2026-10-17T00:00:00.000Z"),
    actor: ADMIN,
    animalId: ANIMAL_ID,
    animalName: "Барсик",
  },
  city_changed: {
    kind: "city_changed",
    at: AT,
    actor: ADMIN,
    from: CityIdSchema.parse("c1000000-0000-4000-8000-000000000001"),
    to: CityIdSchema.parse("c2000000-0000-4000-8000-000000000002"),
  },
  display_name_changed: {
    kind: "display_name_changed",
    at: AT,
    actor: { kind: "moderator", moderatorId: MOD },
    from: "Лапа",
    to: "Лапа допомоги",
  },
  freshness_reminder_changed: {
    kind: "freshness_reminder_changed",
    at: AT,
    moderatorId: MOD,
    off: false,
  },
  evidence_added: {
    kind: "evidence_added",
    at: AT,
    moderatorId: MOD,
    items: [{ kind: "reference_contact" }, { kind: "site_visit" }],
    statusAt: "under_review",
  },
  early_listing_allowed: {
    kind: "early_listing_allowed",
    at: AT,
    moderatorId: MOD,
    period: 2,
    note: "чекаємо на візит",
  },
  early_listing_revoked: { kind: "early_listing_revoked", at: AT, moderatorId: MOD },
  early_listing_lapsed: { kind: "early_listing_lapsed", at: AT },
};

const OPERATOR_ONLY: string[] = [
  "evidence_added",
  "freshness_reminder_changed",
  "shelter_registered",
  "not_me_after_approval",
];

/** The projection of an entry the shelter does see; fails the test on `null`. */
const facing = (entry: ShelterHistoryEntry, operatorName: string) => {
  const item = shelterFacingHistoryOf(entry, operatorName);
  if (item === null) throw new Error(`${entry.kind} is hidden from the shelter`);
  // The lapse line is the one item with no actor; the tests that read `.actor` never ask for it.
  return item as Exclude<typeof item, { kind: "early_listing_lapsed" }>;
};

/** Every key name at any depth of a value, so a nested id can't hide from the check. */
const keysAtAnyDepth = (value: unknown): string[] =>
  value === null || typeof value !== "object"
    ? []
    : Object.entries(value).flatMap(([key, child]) => [key, ...keysAtAnyDepth(child)]);

describe("shelterFacingHistoryOf", () => {
  it("covers every kind the history union defines", () => {
    expect(Object.keys(ENTRIES).length).toBe(ShelterHistoryEntrySchema.options.length);
  });

  for (const [kind, entry] of Object.entries(ENTRIES).filter(
    ([kind]) => !OPERATOR_ONLY.includes(kind),
  )) {
    it(`${kind}: parses as a shelter-facing item and carries no id or evidence`, () => {
      const item = facing(entry, OPERATOR);
      expect(ShelterFacingHistoryItemSchema.parse(item)).toEqual(item);
      const json = JSON.stringify(item);
      expect(json).not.toContain(MOD);
      expect(json).not.toContain(ADMIN_ID);
      expect(json).not.toContain(INVITATION_ID);
      expect(json).not.toContain(ANIMAL_ID);
      expect(
        keysAtAnyDepth(item).filter((key) =>
          ["moderatorId", "shelterAdminId", "invitationId", "animalId"].includes(key),
        ),
      ).toEqual([]);
      expect(json).not.toContain("evidence");
      expect(json).not.toContain("Візит");
      expect(item.kind).toBe(kind);
    });
  }

  /** Owner, 2026-11-04: the shelter learns nothing of evidence the operator adds. */
  it("freshness_reminder_changed: hidden from the shelter entirely", () => {
    expect(shelterFacingHistoryOf(ENTRIES.freshness_reminder_changed, OPERATOR)).toBeNull();
  });

  it("evidence_added: hidden from the shelter entirely", () => {
    expect(shelterFacingHistoryOf(ENTRIES.evidence_added, OPERATOR)).toBeNull();
  });

  /** The shelter sees that and when, never the period, the operator's note or who. */
  it("early listing lines: allowed and revoked by the operator, lapsed by nobody, no note or period", () => {
    const allowed = facing(ENTRIES.early_listing_allowed, OPERATOR);
    expect(allowed).toEqual({
      kind: "early_listing_allowed",
      at: AT,
      actor: { kind: "operator", displayName: OPERATOR },
    });
    expect(JSON.stringify(allowed)).not.toContain("візит");
    expect(facing(ENTRIES.early_listing_revoked, OPERATOR)).toEqual({
      kind: "early_listing_revoked",
      at: AT,
      actor: { kind: "operator", displayName: OPERATOR },
    });
    expect(facing(ENTRIES.early_listing_lapsed, OPERATOR)).toEqual({
      kind: "early_listing_lapsed",
      at: AT,
    });
  });

  it("every other kind is shown", () => {
    const hidden = Object.values(ENTRIES)
      .filter((entry) => shelterFacingHistoryOf(entry, OPERATOR) === null)
      .map((entry) => entry.kind);
    expect(hidden.sort()).toEqual([...OPERATOR_ONLY].sort());
  });

  /** D6: that the login address changed and who did it; no address, never the operator's reason. */
  it("login_email_changed: the actor only, no reason and no address at any depth", () => {
    const byOperator = facing(ENTRIES.login_email_changed, OPERATOR);
    expect(byOperator).toEqual({
      kind: "login_email_changed",
      at: AT,
      actor: { kind: "operator", displayName: OPERATOR },
    });
    expect(JSON.stringify(byOperator)).not.toContain("Заявник");
    expect(keysAtAnyDepth(byOperator)).not.toContain("reason");
    const bySelf = facing(
      { kind: "login_email_changed", at: AT, by: { kind: "self", shelterAdminId: ADMIN_ID } },
      OPERATOR,
    );
    expect(bySelf).toEqual({ kind: "login_email_changed", at: AT, actor: { kind: "shelter" } });
    for (const item of [byOperator, bySelf]) expect(JSON.stringify(item)).not.toContain("@");
  });

  /**
   * IN-Q14: the shelter is shown the email stored at join time and nothing
   * else, with its own admin as the actor. The ids stay operator-only.
   */
  it("admin_joined: the stored email, the shelter as actor, and no id", () => {
    expect(facing(ENTRIES.admin_joined, OPERATOR)).toEqual({
      kind: "admin_joined",
      at: AT,
      actor: { kind: "shelter" },
      email: "olena@example.org",
    });
  });

  /** K-Q7: the animal by name, its own instant, and a withdrawal's reason code (never its note, K-Q18). */
  it("animal_listing_changed: name, instant, move and reason, flattened", () => {
    expect(facing(ENTRIES.animal_listing_changed, OPERATOR)).toEqual({
      kind: "animal_listing_changed",
      at: new Date("2026-10-16T00:00:00.000Z"),
      actor: { kind: "shelter" },
      animalName: "Барсик",
      event: "withdraw",
      reason: { code: "other" },
      from: "reserved",
      to: "withdrawn",
    });
    expect(
      facing(
        {
          ...ENTRIES.animal_listing_changed,
          event: { type: "publish" },
          from: "draft",
          to: "published",
        } as ShelterHistoryEntry,
        OPERATOR,
      ),
    ).toMatchObject({ event: "publish", reason: null });
  });

  it("animal_listing_changed: a note on an unparsed entry still never reaches the view (K-Q18)", () => {
    // A row written before K-Q18, or built in memory: the type no longer allows a note.
    const unparsed = {
      ...ENTRIES.animal_listing_changed,
      event: { type: "withdraw", reason: { code: "other", note: "Забрала пані Олена" } },
    } as unknown as ShelterHistoryEntry;
    const view = facing(unparsed, OPERATOR);
    expect(view).toMatchObject({ reason: { code: "other" } });
    expect(JSON.stringify(view)).not.toContain("Олена");
  });

  it("animal_edited and animal_created/deleted keep their own instant and the field names", () => {
    expect(facing(ENTRIES.animal_edited, OPERATOR)).toEqual({
      kind: "animal_edited",
      at: new Date("2026-10-15T00:00:00.000Z"),
      actor: { kind: "shelter" },
      animalName: "Барсик",
      fields: ["name", "age"],
    });
    expect(facing(ENTRIES.animal_created, OPERATOR).at).toEqual(
      new Date("2026-10-14T00:00:00.000Z"),
    );
    expect(facing(ENTRIES.animal_deleted, OPERATOR)).toEqual({
      kind: "animal_deleted",
      at: new Date("2026-10-17T00:00:00.000Z"),
      actor: { kind: "shelter" },
      animalName: "Барсик",
    });
  });

  /** §4: the shelter sees its own move, as its own action, with both city ids and no admin id. */
  it("city_changed: the shelter as actor, both cities", () => {
    expect(facing(ENTRIES.city_changed, OPERATOR)).toEqual({
      kind: "city_changed",
      at: AT,
      actor: { kind: "shelter" },
      from: "c1000000-0000-4000-8000-000000000001",
      to: "c2000000-0000-4000-8000-000000000002",
    });
  });

  /** R-UI 4: both names, the operator as the actor, and no moderator id. */
  it("premises_changed: both premises, the operator by display name, no address for foster homes", () => {
    const item = shelterFacingHistoryOf(ENTRIES.premises_changed, OPERATOR);
    expect(item).toEqual({
      kind: "premises_changed",
      at: AT,
      actor: { kind: "operator", displayName: OPERATOR },
      previous: { kind: "not_recorded" },
      next: { kind: "foster_homes" },
    });
    expect(JSON.stringify(item)).not.toContain("line1");
    expect(JSON.stringify(item)).not.toContain(MOD);
  });

  it("display_name_changed: both names, the operator by display name", () => {
    expect(facing(ENTRIES.display_name_changed, OPERATOR)).toEqual({
      kind: "display_name_changed",
      at: AT,
      actor: { kind: "operator", displayName: OPERATOR },
      from: "Лапа",
      to: "Лапа допомоги",
    });
  });

  it("projects an organisation kind change with both kinds and the shelter as actor", () => {
    expect(facing(ENTRIES.organisation_kind_changed, OPERATOR)).toEqual({
      kind: "organisation_kind_changed",
      at: AT,
      actor: { kind: "shelter" },
      previous: "shelter",
      next: "charity_fund",
    });
  });

  it("projects a description added or cleared, and an old sentence entry, for the shelter", () => {
    const text = { uk: "Опис", en: null };
    const base = ENTRIES.description_changed;
    expect(
      facing({ ...base, previous: null, next: text } as ShelterHistoryEntry, OPERATOR),
    ).toMatchObject({
      kind: "description_changed",
      previous: null,
      next: text,
    });
    expect(
      facing({ ...base, previous: text, next: null } as ShelterHistoryEntry, OPERATOR),
    ).toMatchObject({
      kind: "description_changed",
      previous: text,
      next: null,
    });
    expect(facing(ENTRIES.freshness_sentence_changed, OPERATOR).kind).toBe(
      "freshness_sentence_changed",
    );
  });

  it("shows the operator by the display name it was given, never by id", () => {
    expect(facing(ENTRIES.admin_invited, OPERATOR).actor).toEqual({
      kind: "operator",
      displayName: OPERATOR,
    });
    expect(facing(ENTRIES.freshness_sentence_changed, OPERATOR).actor).toEqual({
      kind: "operator",
      displayName: OPERATOR,
    });
  });

  it("shows the shelter's own admin as the shelter", () => {
    expect(facing(ENTRIES.contact_changed, OPERATOR).actor).toEqual({
      kind: "shelter",
    });
    expect(facing(ENTRIES.verification, OPERATOR).actor).toEqual({
      kind: "shelter",
    });
  });

  it("keeps a rejection's reason, which the shelter already sees verbatim", () => {
    const rejected = facing(
      {
        kind: "verification",
        event: {
          type: "reject",
          at: AT,
          moderatorId: MOD,
          reason: { code: "insufficient_evidence", note: "Я не зміг перевірити адресу." },
        },
        from: "under_review",
        to: "rejected",
      },
      OPERATOR,
    );
    expect(rejected).toMatchObject({
      event: "reject",
      reason: { code: "insufficient_evidence", note: "Я не зміг перевірити адресу." },
      actor: { kind: "operator", displayName: OPERATOR },
    });
  });
});

describe("who the shelter sees as the actor of a verification move", () => {
  const MOD_ACTOR = { kind: "moderator", moderatorId: MOD } as const;
  const move = (event: unknown, from = "verified", to = "paused") =>
    facing({ kind: "verification", event, from, to } as ShelterHistoryEntry, OPERATOR).actor;
  const reason = { code: "relocation", note: null } as const;
  const operator = { kind: "operator", displayName: OPERATOR };

  it("a pause by the shelter's admin is the shelter; by the operator, the operator", () => {
    expect(move({ type: "pause", at: AT, actor: ADMIN, reason })).toEqual({ kind: "shelter" });
    expect(move({ type: "pause", at: AT, actor: MOD_ACTOR, reason })).toEqual(operator);
  });

  it("a resume by the shelter's admin is the shelter; by the operator, the operator", () => {
    expect(move({ type: "resume", at: AT, actor: ADMIN }, "paused", "verified")).toEqual({
      kind: "shelter",
    });
    expect(move({ type: "resume", at: AT, actor: MOD_ACTOR }, "paused", "verified")).toEqual(
      operator,
    );
  });

  it("a resubmission by the operator is the operator", () => {
    expect(
      move(
        { type: "resubmit", at: AT, actor: MOD_ACTOR, evidence: { items: [], submittedAt: AT } },
        "rejected",
        "pending",
      ),
    ).toEqual(operator);
  });

  it("every moderator-only move is the operator", () => {
    expect(
      move({ type: "start_review", at: AT, reviewerId: MOD }, "pending", "under_review"),
    ).toEqual(operator);
    expect(move({ type: "approve", at: AT, moderatorId: MOD }, "under_review", "verified")).toEqual(
      operator,
    );
  });
});
