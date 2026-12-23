import { describe, expect, it } from "vitest";
import { CityIdSchema, EdrpouSchema, ModeratorIdSchema } from "../../primitives/ids";
import type { ShelterLegalEntity } from "../legal-entity";
import type { ExactAddress } from "../location";
import type { ShelterPremises } from "../premises";
import type { EvidenceItem, VerificationEvidence } from "./evidence";
import {
  approvalGaps,
  DEFAULT_VERIFICATION_POLICY,
  type EvidenceGap,
  EvidenceGapSchema,
  evidenceGaps,
  meetsEvidenceRequirements,
  type VerificationPolicy,
  verifiedDataGapOf,
} from "./policy";

const AT = new Date("2026-01-01T00:00:00.000Z");
const MODERATOR = ModeratorIdSchema.parse("11111111-1111-4111-8111-111111111111");
const EDRPOU = EdrpouSchema.parse("12345678");

const evidence = (items: readonly EvidenceItem[]): VerificationEvidence => ({
  items,
  submittedAt: AT,
});

const reference = (name: string): EvidenceItem => ({
  kind: "reference_contact",
  name,
  channel: { kind: "phone", e164: "+380501234567" },
  relationship: "veterinary_clinic",
});

const NGO: ShelterLegalEntity = {
  kind: "registered_ngo",
  legalName: "Тестовий притулок",
  edrpou: EDRPOU,
  registeredAt: AT,
};

const INITIATIVE: ShelterLegalEntity = {
  kind: "unregistered_initiative",
  contactPersonName: "Оксана",
};

const EDRPOU_ITEM: EvidenceItem = {
  kind: "edrpou_registration",
  edrpou: EDRPOU,
  registeredName: "ГО «Тестовий притулок»",
  documentKey: null,
};
const VIDEO_CALL: EvidenceItem = {
  kind: "site_visit",
  visitedAt: AT,
  visitedBy: MODERATOR,
  notes: "Відеодзвінок",
};
const BANK: EvidenceItem = {
  kind: "bank_account_holder",
  holderName: "Тестовий притулок",
  documentKey: null,
};

const FOP: ShelterLegalEntity = { kind: "sole_proprietor", legalName: "ФОП Тест", edrpou: EDRPOU };

/** An initiative's open-sources check: no ЄДР entry to record. */
const OPEN_SOURCES: EvidenceItem = {
  kind: "open_sources_review",
  registry: null,
  pages: ["https://prytulok.example.org/"],
  reviews: "Відгуки в Google: тварин віддають після стерилізації",
  notes: "Сторінка ведеться з 2022 року, тварин віддають після стерилізації",
  checkedAt: AT,
  checkedBy: MODERATOR,
};
/** A registered form's: the same check with its ЄДР entry. */
const OPEN_SOURCES_REGISTRY: EvidenceItem = {
  ...OPEN_SOURCES,
  registry: {
    edrpou: EDRPOU,
    registeredName: "ГО «Тестовий притулок»",
    registeredAddress: "м. Київ, вул. Тестова, 1",
  },
} as EvidenceItem;

/** A registered form's first line (owner, 2026-12-23): open sources, or the ЄДР registration. */
const REGISTRATION_OR_OPEN_SOURCES_GAP = {
  rule: "any_of",
  kinds: ["open_sources_review", "edrpou_registration"],
  minimum: 1,
  provided: 0,
} as const;
const CALL_OR_OPEN_SOURCES_GAP = {
  rule: "any_of",
  kinds: ["site_visit", "open_sources_review"],
  minimum: 1,
  provided: 0,
} as const;
/**
 * An initiative's second line (owner, 2026-12-23): open sources, or (with a call) a reference or
 * documented ongoing work.
 */
const OPEN_SOURCES_REFERENCE_OR_RECORD_GAP = {
  rule: "any_of",
  kinds: ["open_sources_review", "reference_contact", "ongoing_work_record"],
  minimum: 1,
  provided: 0,
} as const;

/** Vet receipts from two different months, the owner's example. */
const ONGOING_WORK: EvidenceItem = {
  kind: "ongoing_work_record",
  documents: [
    { kind: "vet_receipt", month: "2025-11", issuer: "Ветклініка «Айболить»" },
    { kind: "vet_receipt", month: "2025-12", issuer: "Ветклініка «Айболить»" },
  ],
  notes: "Чеки на стерилізацію двох собак",
  checkedAt: AT,
  checkedBy: MODERATOR,
};

/**
 * Every legal form against every evidence set that matters to the rule, with the exact gaps.
 * The table is the policy as data: a changed line shows up here as a changed row.
 */
const TABLE: ReadonlyArray<{
  name: string;
  items: readonly EvidenceItem[];
  registered: readonly EvidenceGap[];
  initiative: readonly EvidenceGap[];
}> = [
  {
    name: "nothing",
    items: [],
    registered: [REGISTRATION_OR_OPEN_SOURCES_GAP, CALL_OR_OPEN_SOURCES_GAP],
    initiative: [CALL_OR_OPEN_SOURCES_GAP, OPEN_SOURCES_REFERENCE_OR_RECORD_GAP],
  },
  {
    // Owner's review, 2026-12-23: the applicant's own link is a lead, never evidence on its own.
    name: "a self-registered application's public link alone",
    items: [{ kind: "public_link", url: "https://www.instagram.com/lapa_help/" }],
    registered: [REGISTRATION_OR_OPEN_SOURCES_GAP, CALL_OR_OPEN_SOURCES_GAP],
    initiative: [CALL_OR_OPEN_SOURCES_GAP, OPEN_SOURCES_REFERENCE_OR_RECORD_GAP],
  },
  {
    name: "a registration alone",
    items: [EDRPOU_ITEM],
    registered: [CALL_OR_OPEN_SOURCES_GAP],
    initiative: [CALL_OR_OPEN_SOURCES_GAP, OPEN_SOURCES_REFERENCE_OR_RECORD_GAP],
  },
  {
    name: "registration and a video call",
    items: [EDRPOU_ITEM, VIDEO_CALL],
    registered: [],
    initiative: [OPEN_SOURCES_REFERENCE_OR_RECORD_GAP],
  },
  {
    name: "open sources with the registry, alone",
    items: [OPEN_SOURCES_REGISTRY],
    registered: [],
    initiative: [],
  },
  {
    name: "open sources without the registry, alone",
    items: [OPEN_SOURCES],
    registered: [],
    initiative: [],
  },
  {
    name: "registration and open sources without the registry",
    items: [EDRPOU_ITEM, OPEN_SOURCES],
    registered: [],
    initiative: [],
  },
  {
    name: "open sources without the registry and a reference",
    items: [OPEN_SOURCES, reference("Ветклініка")],
    registered: [],
    initiative: [],
  },
  {
    name: "open sources with the registry and a reference",
    items: [OPEN_SOURCES_REGISTRY, reference("Ветклініка")],
    registered: [],
    initiative: [],
  },
  {
    name: "two open-sources checks",
    items: [OPEN_SOURCES, { ...OPEN_SOURCES, checkedAt: new Date(2) } as EvidenceItem],
    registered: [],
    initiative: [],
  },
  {
    name: "registration, banking and a reference",
    items: [EDRPOU_ITEM, BANK, reference("Ветклініка")],
    registered: [CALL_OR_OPEN_SOURCES_GAP],
    initiative: [CALL_OR_OPEN_SOURCES_GAP],
  },
  {
    name: "a video call alone",
    items: [VIDEO_CALL],
    registered: [REGISTRATION_OR_OPEN_SOURCES_GAP],
    initiative: [OPEN_SOURCES_REFERENCE_OR_RECORD_GAP],
  },
  {
    name: "a video call and a reference",
    items: [VIDEO_CALL, reference("Ветклініка")],
    registered: [REGISTRATION_OR_OPEN_SOURCES_GAP],
    initiative: [],
  },
  {
    name: "open sources and an ongoing-work record",
    items: [OPEN_SOURCES, ONGOING_WORK],
    registered: [],
    initiative: [],
  },
  {
    name: "a video call and an ongoing-work record",
    items: [VIDEO_CALL, ONGOING_WORK],
    registered: [REGISTRATION_OR_OPEN_SOURCES_GAP],
    initiative: [],
  },
  {
    name: "an ongoing-work record alone",
    items: [ONGOING_WORK],
    registered: [REGISTRATION_OR_OPEN_SOURCES_GAP, CALL_OR_OPEN_SOURCES_GAP],
    initiative: [CALL_OR_OPEN_SOURCES_GAP],
  },
  {
    name: "two ongoing-work records",
    items: [ONGOING_WORK, { ...ONGOING_WORK, notes: "Ще одна" } as EvidenceItem],
    registered: [REGISTRATION_OR_OPEN_SOURCES_GAP, CALL_OR_OPEN_SOURCES_GAP],
    initiative: [CALL_OR_OPEN_SOURCES_GAP],
  },
  {
    name: "a reference alone",
    items: [reference("Ветклініка")],
    registered: [REGISTRATION_OR_OPEN_SOURCES_GAP, CALL_OR_OPEN_SOURCES_GAP],
    initiative: [CALL_OR_OPEN_SOURCES_GAP],
  },
  {
    name: "two references",
    items: [reference("Ветклініка"), reference("Сусідня організація")],
    registered: [REGISTRATION_OR_OPEN_SOURCES_GAP, CALL_OR_OPEN_SOURCES_GAP],
    initiative: [CALL_OR_OPEN_SOURCES_GAP],
  },
];

const kindsOf = (gap: EvidenceGap): readonly string[] =>
  gap.rule === "kind" ? [gap.kind] : gap.rule === "any_of" ? gap.kinds : [];

describe("evidence requirements, every legal form against the table", () => {
  it.each(TABLE)("registered NGO and ФОП: $name", ({ items, registered }) => {
    for (const entity of [NGO, FOP]) {
      expect(evidenceGaps(entity, evidence(items), DEFAULT_VERIFICATION_POLICY)).toEqual(
        registered,
      );
      expect(meetsEvidenceRequirements(entity, evidence(items), DEFAULT_VERIFICATION_POLICY)).toBe(
        registered.length === 0,
      );
    }
  });

  it.each(TABLE)("unregistered initiative: $name", ({ items, initiative }) => {
    expect(evidenceGaps(INITIATIVE, evidence(items), DEFAULT_VERIFICATION_POLICY)).toEqual(
      initiative,
    );
    expect(
      meetsEvidenceRequirements(INITIATIVE, evidence(items), DEFAULT_VERIFICATION_POLICY),
    ).toBe(initiative.length === 0);
  });
});

describe("evidence requirements", () => {
  it("makes the video call optional for a registered form once open sources are checked", () => {
    for (const entity of [NGO, FOP]) {
      const gaps = evidenceGaps(
        entity,
        evidence([OPEN_SOURCES_REGISTRY]),
        DEFAULT_VERIFICATION_POLICY,
      );
      expect(gaps).toEqual([]);
    }
  });

  it("lets one open-sources check, registry part or not, fill both registered lines", () => {
    for (const entity of [NGO, FOP]) {
      for (const check of [OPEN_SOURCES, OPEN_SOURCES_REGISTRY]) {
        expect(evidenceGaps(entity, evidence([check]), DEFAULT_VERIFICATION_POLICY)).toEqual([]);
      }
    }
  });

  it("refuses a registered form a registration alone and a call alone", () => {
    for (const entity of [NGO, FOP]) {
      expect(evidenceGaps(entity, evidence([EDRPOU_ITEM]), DEFAULT_VERIFICATION_POLICY)).toEqual([
        CALL_OR_OPEN_SOURCES_GAP,
      ]);
      expect(evidenceGaps(entity, evidence([VIDEO_CALL]), DEFAULT_VERIFICATION_POLICY)).toEqual([
        REGISTRATION_OR_OPEN_SOURCES_GAP,
      ]);
    }
  });

  it("verifies an initiative on one open-sources check, with no reference (owner, 2026-12-23)", () => {
    for (const check of [OPEN_SOURCES, OPEN_SOURCES_REGISTRY]) {
      expect(evidenceGaps(INITIATIVE, evidence([check]), DEFAULT_VERIFICATION_POLICY)).toEqual([]);
    }
  });

  it("keeps an initiative's older path: a call with a reference or a record, never a call alone", () => {
    for (const second of [reference("Ветклініка"), ONGOING_WORK]) {
      expect(
        evidenceGaps(INITIATIVE, evidence([VIDEO_CALL, second]), DEFAULT_VERIFICATION_POLICY),
      ).toEqual([]);
      expect(evidenceGaps(INITIATIVE, evidence([second]), DEFAULT_VERIFICATION_POLICY)).toEqual([
        CALL_OR_OPEN_SOURCES_GAP,
      ]);
    }
    expect(evidenceGaps(INITIATIVE, evidence([VIDEO_CALL]), DEFAULT_VERIFICATION_POLICY)).toEqual([
      OPEN_SOURCES_REFERENCE_OR_RECORD_GAP,
    ]);
  });

  it("requires a reference or a record from no legal form unconditionally", () => {
    for (const entity of [NGO, FOP, INITIATIVE]) {
      expect(
        meetsEvidenceRequirements(entity, evidence([OPEN_SOURCES]), DEFAULT_VERIFICATION_POLICY),
      ).toBe(true);
    }
  });

  it("requires a call from no legal form unconditionally", () => {
    for (const entity of [NGO, FOP, INITIATIVE]) {
      const lines = DEFAULT_VERIFICATION_POLICY.requirementsByLegalEntity[entity.kind];
      expect(lines).not.toContainEqual(
        expect.objectContaining({ rule: "kind", kind: "site_visit" }),
      );
    }
  });

  it("counts items of either kind together under an any-of line", () => {
    const policy: VerificationPolicy = {
      requirementsByLegalEntity: {
        ...DEFAULT_VERIFICATION_POLICY.requirementsByLegalEntity,
        registered_ngo: [
          { rule: "any_of", kinds: ["site_visit", "reference_contact"], minimum: 3 },
        ],
      },
    };
    expect(
      evidenceGaps(NGO, evidence([VIDEO_CALL, reference("Ветклініка"), BANK]), policy),
    ).toEqual([
      { rule: "any_of", kinds: ["site_visit", "reference_contact"], minimum: 3, provided: 2 },
    ]);
  });

  it("requires neither banking nor a reference from a registered form", () => {
    for (const entity of [NGO, FOP]) {
      const kinds = evidenceGaps(entity, evidence([]), DEFAULT_VERIFICATION_POLICY).flatMap(
        kindsOf,
      );
      expect(kinds).not.toContain("bank_account_holder");
      expect(kinds).not.toContain("reference_contact");
    }
  });

  it("does not require registration paperwork from an unregistered group", () => {
    const gaps = evidenceGaps(INITIATIVE, evidence([]), DEFAULT_VERIFICATION_POLICY);
    expect(gaps.map((gap) => gap.rule)).not.toContain("registry_entry");
    expect(gaps.flatMap(kindsOf)).not.toContain("edrpou_registration");
  });

  it("refuses an empty submission from every legal form", () => {
    for (const entity of [NGO, FOP, INITIATIVE]) {
      expect(meetsEvidenceRequirements(entity, evidence([]), DEFAULT_VERIFICATION_POLICY)).toBe(
        false,
      );
    }
  });

  it("gives every gap a shape the API error can carry", () => {
    for (const entity of [NGO, FOP, INITIATIVE]) {
      for (const gap of evidenceGaps(entity, evidence([]), DEFAULT_VERIFICATION_POLICY)) {
        expect(EvidenceGapSchema.parse(gap)).toEqual(gap);
      }
    }
  });
});

const ADDRESS: ExactAddress = {
  line1: "вул. Тестова, 1",
  line2: null,
  postalCode: null,
  cityId: CityIdSchema.parse("22222222-2222-4222-8222-222222222222"),
  district: null,
  coordinates: null,
};

const AT_ADDRESS: ShelterPremises = { kind: "address", address: ADDRESS };
const FOSTER_HOMES: ShelterPremises = { kind: "foster_homes" };
const NOT_RECORDED: ShelterPremises = { kind: "not_recorded" };

/** What the queue's one click records: the form alone (owner, 2026-12-23). */
const FORM_ONLY: readonly ShelterLegalEntity[] = [
  { kind: "registered_ngo", legalName: null, edrpou: null, registeredAt: null },
  { kind: "sole_proprietor", legalName: null, edrpou: null },
  { kind: "unregistered_initiative", contactPersonName: null },
];

/**
 * The verified data approval asks for (owner, 2026-12-23): a form, and nothing more of any form.
 * Premises, names and ЄДРПОУ are written in S4 when known.
 */
describe("approval gaps: the verified data", () => {
  it("asks for the form alone while none is picked, whatever the premises", () => {
    for (const premises of [NOT_RECORDED, AT_ADDRESS, FOSTER_HOMES]) {
      const shelter = { legalEntity: null, premises };
      expect(
        approvalGaps(
          shelter,
          evidence([OPEN_SOURCES_REGISTRY, EDRPOU_ITEM, VIDEO_CALL, reference("Ветклініка")]),
          DEFAULT_VERIFICATION_POLICY,
        ),
      ).toEqual([{ on: "verified_data", field: "legal_form" }]);
    }
  });

  it("asks no form for premises, names or registry details", () => {
    for (const entity of [NGO, FOP, INITIATIVE, ...FORM_ONLY]) {
      for (const premises of [NOT_RECORDED, AT_ADDRESS, FOSTER_HOMES]) {
        const shelter = { legalEntity: entity, premises };
        expect(
          approvalGaps(shelter, evidence([OPEN_SOURCES]), DEFAULT_VERIFICATION_POLICY),
          `${entity.kind} ${premises.kind}`,
        ).toEqual([]);
      }
    }
  });

  it("names the form as the only verified-data gap, for every form", () => {
    expect(verifiedDataGapOf(null)).toBe("legal_form");
    for (const entity of [NGO, FOP, INITIATIVE, ...FORM_ONLY]) {
      expect(verifiedDataGapOf(entity)).toBeNull();
    }
  });

  it("approves an organisation on open sources, or a registration and a call", () => {
    for (const entity of [NGO, FOP]) {
      for (const items of [[OPEN_SOURCES], [OPEN_SOURCES_REGISTRY], [EDRPOU_ITEM, VIDEO_CALL]]) {
        expect(
          approvalGaps({ legalEntity: entity }, evidence(items), DEFAULT_VERIFICATION_POLICY),
        ).toEqual([]);
      }
    }
  });

  it("approves an initiative on open sources, or a call with a reference or a record", () => {
    for (const items of [
      [OPEN_SOURCES],
      [VIDEO_CALL, reference("Ветклініка")],
      [VIDEO_CALL, ONGOING_WORK],
      [OPEN_SOURCES, ONGOING_WORK],
    ]) {
      expect(
        approvalGaps({ legalEntity: INITIATIVE }, evidence(items), DEFAULT_VERIFICATION_POLICY),
      ).toEqual([]);
    }
  });

  it("pins every form's lines: open sources, or the older pair", () => {
    expect(DEFAULT_VERIFICATION_POLICY.requirementsByLegalEntity.registered_ngo).toEqual([
      { rule: "any_of", kinds: ["open_sources_review", "edrpou_registration"], minimum: 1 },
      { rule: "any_of", kinds: ["site_visit", "open_sources_review"], minimum: 1 },
    ]);
    expect(DEFAULT_VERIFICATION_POLICY.requirementsByLegalEntity.sole_proprietor).toEqual(
      DEFAULT_VERIFICATION_POLICY.requirementsByLegalEntity.registered_ngo,
    );
    expect(DEFAULT_VERIFICATION_POLICY.requirementsByLegalEntity.unregistered_initiative).toEqual([
      { rule: "any_of", kinds: ["site_visit", "open_sources_review"], minimum: 1 },
      {
        rule: "any_of",
        kinds: ["open_sources_review", "reference_contact", "ongoing_work_record"],
        minimum: 1,
      },
    ]);
  });

  it("gives a known form its evidence gaps only", () => {
    expect(
      approvalGaps(
        { legalEntity: INITIATIVE },
        evidence([VIDEO_CALL]),
        DEFAULT_VERIFICATION_POLICY,
      ),
    ).toEqual([{ on: "evidence", ...OPEN_SOURCES_REFERENCE_OR_RECORD_GAP }]);
    expect(
      approvalGaps({ legalEntity: NGO }, evidence([VIDEO_CALL]), DEFAULT_VERIFICATION_POLICY),
    ).toEqual([{ on: "evidence", ...REGISTRATION_OR_OPEN_SOURCES_GAP }]);
  });
});
