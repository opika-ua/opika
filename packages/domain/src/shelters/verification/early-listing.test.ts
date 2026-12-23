import { describe, expect, it } from "vitest";
import { EdrpouSchema, ModeratorIdSchema } from "../../primitives/ids";
import type { ShelterLegalEntity } from "../legal-entity";
import {
  allowEarlyListing,
  EARLY_LISTING_DAYS,
  EARLY_LISTING_MAX_PERIODS,
  EARLY_LISTING_REMINDER_DAYS,
  EARLY_LISTING_STATUSES,
  earlyListingCutoff,
  earlyListingExpiresAt,
  earlyListingOf,
  earlyListingRemaining,
  isPubliclyListed,
  keepsEarlyListing,
  lapsedAtOf,
  type PublicListingBasis,
  publicListingBasisOf,
  publicListingBasisOfColumns,
  publicListingLabelAtReveal,
  publicListingLabelOf,
  revokeEarlyListing,
} from "./early-listing";
import { VERIFICATION_EVENT_TYPES } from "./events";
import type { EvidenceItem } from "./evidence";
import { DEFAULT_VERIFICATION_POLICY, evidenceGaps } from "./policy";
import { type ShelterVerification, VERIFICATION_STATUSES } from "./state";

const MOD = ModeratorIdSchema.parse("11111111-1111-4111-8111-111111111111");
const AT = new Date("2026-08-05T00:00:00.000Z");
const NOW = new Date("2026-11-04T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const VISIT: EvidenceItem = { kind: "site_visit", visitedAt: AT, visitedBy: MOD, notes: "n" };
const REFERENCE = {
  kind: "reference_contact",
  name: "Олена",
  channel: { kind: "phone", e164: "+380671234567" },
  relationship: "other",
} as unknown as EvidenceItem;
const BANK = { kind: "bank_account_holder", holderName: "Х", documentKey: null } as EvidenceItem;
const EDRPOU = EdrpouSchema.parse("12345678");
const REGISTRATION: EvidenceItem = {
  kind: "edrpou_registration",
  edrpou: EDRPOU,
  registeredName: "ГО «Лапа»",
  documentKey: null,
};
const OPEN_SOURCES: EvidenceItem = {
  kind: "open_sources_review",
  registry: null,
  pages: ["https://lapa.example.org/"],
  reviews: null,
  notes: "Сторінка ведеться з 2022 року.",
  checkedAt: AT,
  checkedBy: MOD,
};
const OPEN_SOURCES_REGISTRY: EvidenceItem = {
  ...OPEN_SOURCES,
  registry: { edrpou: EDRPOU, registeredName: "ГО «Лапа»", registeredAddress: "м. Київ" },
} as EvidenceItem;
/** An initiative's documented ongoing work (owner, 2026-11-24). */
const ONGOING_WORK = {
  kind: "ongoing_work_record",
  documents: [
    { kind: "vet_receipt", month: "2026-09", issuer: "Ветклініка «Айболить»" },
    { kind: "transport", month: "2026-10", issuer: "Перевізник «Дорога додому»" },
  ],
  notes: "Чеки показали в месенджері",
  checkedAt: AT,
  checkedBy: MOD,
} as EvidenceItem;
/** Any one qualifying item is enough to allow. */
const ENOUGH: EvidenceItem[] = [VISIT];

const pausedFacts = {
  verifiedAt: AT,
  verifiedBy: MOD,
  pausedAt: AT,
  pausedBy: { kind: "moderator", moderatorId: MOD },
  reason: { code: "relocation", note: null },
} as const;

const stateOf = (
  status: (typeof VERIFICATION_STATUSES)[number],
  items: EvidenceItem[] = [],
): ShelterVerification => {
  const evidence = { items, submittedAt: AT };
  switch (status) {
    case "application":
      return { status, appliedAt: AT, evidence };
    case "pending":
      return { status, submittedAt: AT, evidence };
    case "under_review":
      return { status, startedAt: AT, reviewerId: MOD, evidence };
    case "verified":
      return { status, verifiedAt: AT, verifiedBy: MOD, evidence };
    case "rejected":
      return {
        status,
        rejectedAt: AT,
        rejectedBy: MOD,
        reason: { code: "spam", note: null },
        stage: "verification",
        evidence,
      };
    case "paused":
      return { status, ...pausedFacts, evidence };
    case "suspended":
      return {
        status,
        suspendedAt: AT,
        suspendedBy: MOD,
        reason: { code: "unresponsive", note: null },
        priorState: { status: "paused", ...pausedFacts },
        evidence,
      };
  }
};

const sinceOffsets = {
  future: NOW.getTime() + 1,
  now: NOW.getTime(),
  insideByOneMs: NOW.getTime() - EARLY_LISTING_DAYS * DAY + 1,
  exactlyAtExpiry: NOW.getTime() - EARLY_LISTING_DAYS * DAY,
  pastByOneMs: NOW.getTime() - EARLY_LISTING_DAYS * DAY - 1,
};
const LISTED_OFFSETS = new Set(["future", "now", "insideByOneMs"]);
const isOpen = (status: string): boolean =>
  (EARLY_LISTING_STATUSES as readonly string[]).includes(status);

describe("publicListingBasisOf: every status x permission x offset", () => {
  for (const status of VERIFICATION_STATUSES) {
    for (const [name, ms] of Object.entries(sinceOffsets)) {
      it(`${status} with a permission ${name}`, () => {
        const basis = publicListingBasisOf(stateOf(status), earlyListingOf(new Date(ms)), NOW);
        if (status === "verified") {
          expect(basis).toEqual({ kind: "verified" });
        } else if (isOpen(status)) {
          if (LISTED_OFFSETS.has(name)) {
            expect(basis.kind).toBe("listed_before_verification");
          } else {
            expect(basis).toEqual({ kind: "not_listed", why: "expired" });
          }
        } else {
          // A stored value is ignored outside the open statuses.
          expect(basis).toEqual({ kind: "not_listed", why: "status" });
        }
        expect(publicListingBasisOfColumns(status, new Date(ms), NOW)).toBe(basis.kind);
      });
    }
    it(`${status} without a permission`, () => {
      const basis = publicListingBasisOf(stateOf(status), earlyListingOf(null), NOW);
      if (status === "verified") expect(basis.kind).toBe("verified");
      else if (isOpen(status)) expect(basis).toEqual({ kind: "not_listed", why: "not_allowed" });
      else expect(basis).toEqual({ kind: "not_listed", why: "status" });
      expect(publicListingBasisOfColumns(status, null, NOW)).toBe(basis.kind);
    });
  }

  it("expires after exactly EARLY_LISTING_DAYS as an instant sum", () => {
    const since = new Date("2026-10-01T00:00:00.000Z");
    expect(earlyListingExpiresAt(since).getTime() - since.getTime()).toBe(60 * DAY);
    expect(earlyListingCutoff(NOW).getTime()).toBe(NOW.getTime() - 60 * DAY);
  });

  it("carries the dates only on the listed variant, and the label never has them", () => {
    const since = new Date(NOW.getTime() - DAY);
    const basis = publicListingBasisOf(stateOf("pending"), earlyListingOf(since), NOW);
    expect(basis).toEqual({
      kind: "listed_before_verification",
      since,
      expiresAt: earlyListingExpiresAt(since),
    });
    expect(publicListingLabelOf(basis)).toBe("listed_before_verification");
    expect(publicListingLabelOf({ kind: "verified" })).toBe("verified");
    expect(publicListingLabelOf({ kind: "not_listed", why: "status" })).toBeNull();
    const notListed: PublicListingBasis = { kind: "not_listed", why: "expired" };
    expect(isPubliclyListed(notListed)).toBe(false);
    expect(isPubliclyListed(basis)).toBe(true);
  });
});

describe("keepsEarlyListing", () => {
  it("keeps only for a move inside pending and under_review (start_review, an evidence add)", () => {
    for (const from of VERIFICATION_STATUSES) {
      for (const to of VERIFICATION_STATUSES) {
        expect(keepsEarlyListing(from, to)).toBe(isOpen(from) && isOpen(to));
      }
    }
    expect(keepsEarlyListing("pending", "under_review")).toBe(true);
    expect(keepsEarlyListing("under_review", "verified")).toBe(false);
    expect(keepsEarlyListing("under_review", "rejected")).toBe(false);
    expect(keepsEarlyListing("rejected", "pending")).toBe(false);
  });

  it("allow and revoke are not verification events", () => {
    expect(VERIFICATION_EVENT_TYPES as readonly string[]).not.toContain("allow_early_listing");
    expect(VERIFICATION_EVENT_TYPES as readonly string[]).not.toContain("revoke_early_listing");
  });
});

describe("allowEarlyListing", () => {
  const base = {
    early: earlyListingOf(null),
    periodsUsed: 0,
    note: null,
    now: NOW,
  };

  it("refuses every status but pending and under_review", () => {
    for (const status of VERIFICATION_STATUSES) {
      const result = allowEarlyListing({ ...base, verification: stateOf(status, ENOUGH) });
      if (isOpen(status)) {
        expect(result).toEqual({ kind: "ok", since: NOW, period: 1 });
      } else {
        expect(result).toEqual({ kind: "wrong_status", from: status });
      }
    }
  });

  /**
   * Owner, 2026-11-19: any ONE of open sources (registry part or not), a call or a reference
   * allows, whatever the legal form (the input carries none); approval's rule (a′) is not applied.
   * 2026-11-24 (D1): an ongoing-work record allows too.
   */
  const QUALIFYING: Record<string, EvidenceItem> = {
    "open sources, no registry": OPEN_SOURCES,
    "open sources with the registry": OPEN_SOURCES_REGISTRY,
    "a call": VISIT,
    "a reference": REFERENCE,
    "an ongoing-work record": ONGOING_WORK,
  };
  const NOT_QUALIFYING: Record<string, EvidenceItem> = {
    "a bank holder": BANK,
    "a registration": REGISTRATION,
    "a public link": { kind: "public_link", url: "https://lapa.example.org/" },
    "a document": {
      kind: "supporting_document",
      label: { uk: "Статут", en: null },
      documentKey: "evidence/statute.pdf",
    },
  };
  const FORMS: readonly ShelterLegalEntity[] = [
    { kind: "registered_ngo", legalName: "ГО «Лапа»", edrpou: EDRPOU, registeredAt: AT },
    { kind: "sole_proprietor", legalName: "ФОП Лапа", edrpou: EDRPOU },
    { kind: "unregistered_initiative", contactPersonName: "Олена" },
  ];
  const verdict = (items: EvidenceItem[]) =>
    allowEarlyListing({ ...base, verification: stateOf("pending", items) }).kind;

  it.each(Object.keys(QUALIFYING))("%s alone allows, whatever the legal form", (name) => {
    expect(verdict([QUALIFYING[name] as EvidenceItem])).toBe("ok");
  });

  it("leaves approval as it was: one call, reference or record is short for every form", () => {
    for (const item of [VISIT, REFERENCE, ONGOING_WORK]) {
      expect(verdict([item])).toBe("ok");
      for (const entity of FORMS) {
        const approval = evidenceGaps(
          entity,
          { items: [item], submittedAt: AT },
          DEFAULT_VERIFICATION_POLICY,
        );
        expect(approval.length, `${entity.kind} ${item.kind}`).toBeGreaterThan(0);
      }
    }
  });

  it("an open-sources check alone approves every form (owner, 2026-12-23)", () => {
    expect(verdict([OPEN_SOURCES])).toBe("ok");
    for (const entity of FORMS) {
      const approval = evidenceGaps(
        entity,
        { items: [OPEN_SOURCES], submittedAt: AT },
        DEFAULT_VERIFICATION_POLICY,
      );
      expect(approval, entity.kind).toEqual([]);
    }
  });

  it.each(Object.keys(NOT_QUALIFYING))("%s alone does not allow", (name) => {
    expect(verdict([NOT_QUALIFYING[name] as EvidenceItem])).toBe("evidence_below_minimum");
  });

  it("nothing on file allows nothing", () => {
    expect(verdict([])).toBe("evidence_below_minimum");
  });

  it("does not restack a running permission", () => {
    const result = allowEarlyListing({
      ...base,
      verification: stateOf("pending", ENOUGH),
      early: earlyListingOf(new Date(NOW.getTime() - DAY)),
      periodsUsed: 1,
      note: "reason",
    });
    expect(result).toEqual({ kind: "already_running" });
  });

  it("allows a second period only with a written note, and never a third", () => {
    const lapsed = earlyListingOf(new Date(sinceOffsets.exactlyAtExpiry));
    const second = (note: string | null) =>
      allowEarlyListing({
        ...base,
        verification: stateOf("under_review", ENOUGH),
        early: lapsed,
        periodsUsed: 1,
        note,
      });
    expect(second(null)).toEqual({ kind: "note_required" });
    expect(second("   ")).toEqual({ kind: "note_required" });
    expect(second("ще чекаємо")).toEqual({ kind: "ok", since: NOW, period: 2 });
    const third = allowEarlyListing({
      ...base,
      verification: stateOf("under_review", ENOUGH),
      periodsUsed: EARLY_LISTING_MAX_PERIODS,
      note: "reason",
    });
    expect(third).toEqual({ kind: "limit_reached" });
  });

  it("counts allowances made before a reject and resubmit toward the cap (no reset)", () => {
    // Owner-accepted: the count comes from history, and neither reject nor resubmit clears it.
    let periodsUsed = 0;
    const first = allowEarlyListing({
      ...base,
      verification: stateOf("pending", ENOUGH),
      periodsUsed,
    });
    expect(first).toEqual({ kind: "ok", since: NOW, period: 1 });
    periodsUsed += 1;
    // reject then resubmit: the column is cleared (not a move inside the open statuses).
    expect(keepsEarlyListing("pending", "rejected")).toBe(false);
    expect(keepsEarlyListing("rejected", "pending")).toBe(false);
    const resubmitted = stateOf("pending", ENOUGH);
    const second = allowEarlyListing({
      ...base,
      verification: resubmitted,
      periodsUsed,
      note: "ще чекаємо",
    });
    expect(second).toEqual({ kind: "ok", since: NOW, period: 2 });
    periodsUsed += 1;
    expect(
      allowEarlyListing({ ...base, verification: resubmitted, periodsUsed, note: "ще раз" }),
    ).toEqual({ kind: "limit_reached" });
  });

  it("reports a missing evidence minimum before the period limit", () => {
    expect(
      allowEarlyListing({
        ...base,
        verification: stateOf("pending"),
        periodsUsed: EARLY_LISTING_MAX_PERIODS,
      }).kind,
    ).toBe("evidence_below_minimum");
  });
});

describe("revokeEarlyListing and lapsedAtOf", () => {
  it("revokes only a running permission", () => {
    const running = earlyListingOf(new Date(NOW.getTime() - DAY));
    expect(revokeEarlyListing(stateOf("pending"), running, NOW)).toEqual({ kind: "ok" });
    expect(revokeEarlyListing(stateOf("pending"), earlyListingOf(null), NOW).kind).toBe(
      "not_running",
    );
    const lapsed = earlyListingOf(new Date(sinceOffsets.pastByOneMs));
    expect(revokeEarlyListing(stateOf("pending"), lapsed, NOW).kind).toBe("not_running");
    expect(revokeEarlyListing(stateOf("verified"), running, NOW).kind).toBe("not_running");
  });

  it("dates a lapse at the expiry instant, not at the write", () => {
    const since = new Date(sinceOffsets.pastByOneMs);
    expect(lapsedAtOf(earlyListingOf(since), NOW)).toEqual(earlyListingExpiresAt(since));
    expect(lapsedAtOf(earlyListingOf(new Date(sinceOffsets.insideByOneMs)), NOW)).toBeNull();
    expect(lapsedAtOf(earlyListingOf(null), NOW)).toBeNull();
  });
});

describe("publicListingLabelAtReveal", () => {
  it("never answers a raw status, and says verified only for verified", () => {
    for (const status of VERIFICATION_STATUSES) {
      const label = publicListingLabelAtReveal(status);
      expect(["verified", "listed_before_verification"], status).toContain(label);
      expect(label === "verified", status).toBe(status === "verified");
    }
  });
});

describe("earlyListingRemaining", () => {
  const since = new Date(NOW.getTime() - 10 * DAY);
  const allowed = earlyListingOf(since);

  it("is none without a permission, and outside pending and under_review whatever is stored", () => {
    expect(earlyListingRemaining(stateOf("pending"), earlyListingOf(null), NOW)).toEqual({
      kind: "none",
    });
    for (const status of VERIFICATION_STATUSES.filter(
      (s) => !EARLY_LISTING_STATUSES.includes(s as never),
    )) {
      expect(earlyListingRemaining(stateOf(status), allowed, NOW), status).toEqual({
        kind: "none",
      });
    }
  });

  it("counts whole days up, and reminds at the reminder window exactly", () => {
    const left = (days: number, extraMs = 0) =>
      earlyListingRemaining(
        stateOf("under_review"),
        earlyListingOf(new Date(NOW.getTime() - (EARLY_LISTING_DAYS - days) * DAY + extraMs)),
        NOW,
      );
    expect(left(EARLY_LISTING_REMINDER_DAYS + 1)).toMatchObject({ daysLeft: 8, remind: false });
    expect(left(EARLY_LISTING_REMINDER_DAYS)).toMatchObject({ daysLeft: 7, remind: true });
    // One millisecond into the last day still reads as one day left.
    expect(left(0, 1)).toMatchObject({ kind: "running", daysLeft: 1, remind: true });
  });

  it("is lapsed from the expiry instant, dated at the expiry", () => {
    const old = new Date(NOW.getTime() - EARLY_LISTING_DAYS * DAY);
    expect(earlyListingRemaining(stateOf("pending"), earlyListingOf(old), NOW)).toEqual({
      kind: "lapsed",
      expiredAt: NOW,
    });
  });
});
