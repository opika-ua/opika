import {
  DEFAULT_VERIFICATION_POLICY,
  EdrpouSchema,
  type EvidenceItem,
  type EvidenceKind,
  ModeratorIdSchema,
  meetsEvidenceRequirements,
  type ShelterLegalEntity,
} from "@opika/domain";
import { uk } from "@opika/i18n";
import { describe, expect, it } from "vitest";

/**
 * The public verification copy (/prytulkam §6 and §6b) presents a call, a reference or documents of
 * ongoing work as always required only while the policy requires one of some legal form. Since
 * 2026-12-23 (owner) every form is verified on an operator's open-sources check, so none is, and
 * each may appear only under a condition («якщо», «наприклад»): an option, not a requirement. A
 * form requires a kind when every other kind of evidence together still falls short.
 */
const AT = new Date("2026-01-01T00:00:00.000Z");
const EDRPOU = EdrpouSchema.parse("12345678");
const EVERY_KIND_BUT_THE_CALL: Record<Exclude<EvidenceKind, "site_visit">, EvidenceItem> = {
  edrpou_registration: {
    kind: "edrpou_registration",
    edrpou: EDRPOU,
    registeredName: "ГО «Лапа»",
    documentKey: null,
  },
  bank_account_holder: { kind: "bank_account_holder", holderName: "ГО «Лапа»", documentKey: null },
  reference_contact: {
    kind: "reference_contact",
    name: "Ветклініка",
    channel: { kind: "phone", e164: "+380501234567" },
    relationship: "veterinary_clinic",
  },
  open_sources_review: {
    kind: "open_sources_review",
    registry: {
      edrpou: EDRPOU,
      registeredName: "ГО «Лапа»",
      registeredAddress: "м. Київ, вул. Тестова, 1",
    },
    pages: ["https://lapa.example.org/"],
    reviews: null,
    notes: "Сайт",
    checkedAt: AT,
    checkedBy: ModeratorIdSchema.parse("11111111-1111-4111-8111-111111111111"),
  },
  public_link: { kind: "public_link", url: "https://lapa.example.org/" },
  ongoing_work_record: {
    kind: "ongoing_work_record",
    documents: [
      { kind: "vet_receipt", month: "2025-11", issuer: "Ветклініка «Айболить»" },
      { kind: "vet_receipt", month: "2025-12", issuer: "Ветклініка «Айболить»" },
    ],
    notes: "Чеки",
    checkedAt: AT,
    checkedBy: ModeratorIdSchema.parse("11111111-1111-4111-8111-111111111111"),
  },
  supporting_document: {
    kind: "supporting_document",
    label: { uk: "Статут", en: null },
    documentKey: "evidence/statute.pdf",
  },
};

const FORMS: readonly ShelterLegalEntity[] = [
  { kind: "registered_ngo", legalName: "ГО «Лапа»", edrpou: EDRPOU, registeredAt: AT },
  { kind: "sole_proprietor", legalName: "ФОП", edrpou: EDRPOU },
  { kind: "unregistered_initiative", contactPersonName: "Олена" },
];

const MODERATOR = ModeratorIdSchema.parse("11111111-1111-4111-8111-111111111111");
const CALL_ITEM: EvidenceItem = {
  kind: "site_visit",
  visitedAt: AT,
  visitedBy: MODERATOR,
  notes: "Дзвінок",
};
const EVERY_KIND: readonly EvidenceItem[] = [...Object.values(EVERY_KIND_BUT_THE_CALL), CALL_ITEM];

/** A form falls short with every kind of evidence but `kinds`: those are what it requires. */
const requires =
  (...kinds: readonly EvidenceKind[]) =>
  (entity: ShelterLegalEntity): boolean =>
    !meetsEvidenceRequirements(
      entity,
      { items: EVERY_KIND.filter((item) => !kinds.includes(item.kind)), submittedAt: AT },
      DEFAULT_VERIFICATION_POLICY,
    );

const CALL = /відеодзвін|дзвінок|дзвінк|розмов/i;
const REFERENCE = /рекомендаці/i;
const ONGOING_WORK = /документ|чек/i;
/** What the open-sources check looks at, in §6's and §6b's own words. */
const OPEN_SOURCES = /відкриті джерела|ваші сторінки/i;
const INITIATIVES_ONLY = /незареєстрован/i;
const CONDITION = /якщо|наприклад/i;

const sentencesOf = (text: string): string[] => text.split(/\n+|(?<=[.!?])\s+/);

/** Sentences naming `what` with no condition: read as "that is always part of it". */
const unconditional = (what: RegExp) => (text: string) =>
  sentencesOf(text).filter((sentence) => what.test(sentence) && !CONDITION.test(sentence));

const PUBLIC_VERIFICATION_COPY = [
  uk.forShelters.verification,
  uk.forShelters.verificationOpenToVolunteers,
];

const CLAIMS = [
  { name: "a call", words: CALL, required: requires("site_visit") },
  { name: "a reference", words: REFERENCE, required: requires("reference_contact") },
  {
    name: "a reference or ongoing-work documents",
    words: new RegExp(`${REFERENCE.source}|${ONGOING_WORK.source}`, "i"),
    required: requires("reference_contact", "ongoing_work_record"),
  },
  {
    name: "ongoing-work documents",
    words: ONGOING_WORK,
    required: requires("ongoing_work_record"),
  },
] as const;

describe("/prytulkam §6 and §6b against DEFAULT_VERIFICATION_POLICY", () => {
  it.each(CLAIMS)(
    "presents $name as always required exactly when the policy requires it of some form",
    ({ words, required }) => {
      const stated = PUBLIC_VERIFICATION_COPY.flatMap(unconditional(words));
      if (FORMS.some(required)) expect(stated).not.toEqual([]);
      else expect(stated).toEqual([]);
    },
  );

  it("today no form needs a call, a reference or ongoing work: open sources verify every form (owner, 2026-12-23)", () => {
    for (const { required } of CLAIMS) expect(FORMS.filter(required)).toEqual([]);
    for (const entity of FORMS) {
      expect(
        meetsEvidenceRequirements(
          entity,
          { items: [EVERY_KIND_BUT_THE_CALL.open_sources_review], submittedAt: AT },
          DEFAULT_VERIFICATION_POLICY,
        ),
      ).toBe(true);
    }
  });

  it("reads a conditional call or reference as an option, an unconditional one as a requirement", () => {
    for (const text of PUBLIC_VERIFICATION_COPY) {
      expect(sentencesOf(text).filter((sentence) => CALL.test(sentence))).not.toEqual([]);
    }
    expect(unconditional(CALL)("Незареєстрована ініціатива проходить відеодзвінок.")).toHaveLength(
      1,
    );
    expect(
      unconditional(REFERENCE)("Я прошу одну рекомендацію від сусіднього притулку."),
    ).toHaveLength(1);
  });

  /** Owner, 2026-12-23: §6b must not drop the open-sources basis it now rests on. */
  it("§6b names unregistered initiatives and what the check looks at, with no condition", () => {
    const text = uk.forShelters.verificationOpenToVolunteers;
    expect(text).toMatch(INITIATIVES_ONLY);
    expect(unconditional(OPEN_SOURCES)(text)).not.toEqual([]);
    expect(unconditional(OPEN_SOURCES)(uk.forShelters.verification)).not.toEqual([]);
  });
});
