import { basename, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { CityIdSchema, EdrpouSchema, exactAddressOf } from "@opika/domain";
import { describe, expect, it, vi } from "vitest";
import {
  buildAnimal,
  buildShelter,
  deterministicId,
  foldPathCase,
  framingOfOnboardFrame,
  isInsideRoot,
  OnboardInputSchema,
  onboardAgeOf,
  refuseIfInsideRepo,
  withCityIdFromSlug,
} from "../src/onboard-shelter";

const SECRET_A = "a".repeat(32);

const EXACT_ADDRESS = {
  line1: "вул. Незалежності, 12",
  line2: null,
  postalCode: null,
  cityId: CityIdSchema.parse(deterministicId("city:brovary")),
  district: null,
};

/** Satisfies DEFAULT_VERIFICATION_POLICY's unregistered_initiative row (one site_visit, one reference_contact); the second reference is extra. */
const SUFFICIENT_EVIDENCE = [
  {
    kind: "site_visit" as const,
    visitedOn: "2026-09-01",
    notes: "Особисто говорив з Оленою по телефону 1 вересня.",
  },
  {
    kind: "reference_contact" as const,
    name: "Сусідній притулок «Хвостатий дім»",
    channel: { kind: "phone" as const, e164: "+380671111111" },
    relationship: "partner_organisation" as const,
  },
  {
    kind: "reference_contact" as const,
    name: "Ветклініка «Айболить»",
    channel: { kind: "phone" as const, e164: "+380672222222" },
    relationship: "veterinary_clinic" as const,
  },
];

const SHELTER_INPUT = {
  idSeed: "test-shelter",
  displayName: "Тестовий притулок",
  descriptionUk: "Опис.",
  legalEntity: { kind: "unregistered_initiative" as const, contactPersonName: "Олена" },
  exactAddress: EXACT_ADDRESS,
  contact: {
    primary: { kind: "phone" as const, e164: "+380671234567" },
    additional: [],
  },
  donation: null,
  evidence: SUFFICIENT_EVIDENCE,
};

const now = new Date("2026-09-06T12:00:00Z");

/** P0-6: an onboarded shelter is located by its city; the production policy still runs. */
describe("buildShelter's public location", () => {
  it("is the city alone: the input takes no point (P0-6)", () => {
    const shelter = buildShelter(SHELTER_INPUT, now, SECRET_A);
    expect(shelter.publicLocation).toEqual({
      precision: "city",
      cityId: EXACT_ADDRESS.cityId,
      district: null,
    });
    expect(exactAddressOf(shelter.premises)?.coordinates).toBeNull();
  });

  it("refuses an input that still carries a point, by name", () => {
    const withPoint = {
      ...SHELTER_INPUT,
      exactAddress: { ...EXACT_ADDRESS, coordinates: { lat: 50.5111, lng: 30.7903 } },
    };
    const parsed = OnboardInputSchema.shape.shelter.safeParse(withPoint);
    expect(parsed.success).toBe(false);
    expect(JSON.stringify(parsed.error?.issues)).toContain("coordinates");
  });

  it("throws on a secret shorter than 32 characters - productionLocationPolicy's own guard, exercised through this caller", () => {
    // The property this test actually verifies: buildShelter really does
    // call productionLocationPolicy, not merely something that behaves
    // similarly. testOnlyLocationPolicy (packages/domain) carries no such
    // guard - mutation-tested by temporarily swapping the import in
    // onboard-shelter.ts to confirm this exact assertion, and only this
    // one, catches the swap; the two tests above still pass either way,
    // since both policies produce *some* keyed-looking variation.
    expect(() => buildShelter(SHELTER_INPUT, now, "short")).toThrow(/32 characters/);
  });

  /** H2-9: the visit's date is the day it happened, credited to the operator recording it. */
  it("dates a site visit by visitedOn and credits it to the founder stand-in", () => {
    const shelter = buildShelter(SHELTER_INPUT, now, SECRET_A);
    const visit = shelter.verification.evidence.items.find((item) => item.kind === "site_visit");
    expect(visit).toMatchObject({
      kind: "site_visit",
      visitedAt: new Date("2026-09-01T00:00:00.000Z"),
    });
    expect(visit && "visitedBy" in visit && visit.visitedBy).toBe(
      deterministicId("moderator:founder-manual-vetting"),
    );
  });

  /** Until the private evidence bucket exists (H2-6), a typed key points at nothing this system issued. */
  it.each([
    {
      kind: "edrpou_registration" as const,
      edrpou: EdrpouSchema.parse("12345678"),
      registeredName: "ГО «ДОМІВКА»",
      documentKey: "photos/public/extract.jpg",
    },
    {
      kind: "bank_account_holder" as const,
      holderName: "ГО «Домівка»",
      documentKey: "photos/public/statement.jpg",
    },
  ])("refuses a typed documentKey on $kind evidence", (keyed) => {
    const withKey = { ...SHELTER_INPUT, evidence: [...SUFFICIENT_EVIDENCE, keyed] };
    expect(() => buildShelter(withKey, now, SECRET_A)).toThrow(
      new RegExp(`${keyed.kind}.documentKey must be omitted`),
    );
  });

  it("refuses a site visit dated after the day it is recorded", () => {
    const futureVisit = {
      ...SHELTER_INPUT,
      evidence: [
        { kind: "site_visit" as const, visitedOn: "2026-09-07", notes: "Завтра поїду" },
        ...SUFFICIENT_EVIDENCE.slice(1),
      ],
    };
    expect(() => buildShelter(futureVisit, now, SECRET_A)).toThrow(/2026-09-07 is after today/);
  });
});

describe("buildShelter: a registered NGO on open sources (2026-11-19)", () => {
  const openSources = (checkedOn: string) => ({
    kind: "open_sources_review" as const,
    registry: {
      edrpou: EdrpouSchema.parse("43218765"),
      registeredName: "ГО «ДОМІВКА»",
      registeredAddress: "м. Бровари, вул. Незалежності, 12",
    },
    pages: ["https://domivka.example.org/"],
    reviews: null,
    notes: "Сайт і сторінка ведуться з 2022 року.",
    checkedOn,
  });
  const ngoWith = (checkedOn: string) => ({
    ...SHELTER_INPUT,
    legalEntity: {
      kind: "registered_ngo" as const,
      legalName: "ГО «Домівка»",
      edrpou: EdrpouSchema.parse("43218765"),
      registeredAt: new Date("2020-01-01T00:00:00Z"),
    },
    evidence: [openSources(checkedOn)],
  });

  it("builds a verified shelter on one open-sources check, with no video call", () => {
    const shelter = buildShelter(ngoWith("2026-09-06"), now, SECRET_A);
    expect(shelter.verification.status).toBe("verified");
    expect(shelter.verification.evidence.items.map((item) => item.kind)).toEqual([
      "open_sources_review",
    ]);
  });

  it("keeps the legal entity strict: a registered form without its name or ЄДРПОУ is refused", () => {
    const input = ngoWith("2026-09-06");
    for (const legalEntity of [
      { ...input.legalEntity, legalName: null },
      { ...input.legalEntity, edrpou: null },
      { ...input.legalEntity, registeredAt: null },
    ]) {
      expect(OnboardInputSchema.shape.shelter.safeParse({ ...input, legalEntity }).success).toBe(
        false,
      );
    }
    expect(OnboardInputSchema.shape.shelter.safeParse(input).success).toBe(true);
  });

  it("refuses an open-sources check dated after the day it is recorded", () => {
    expect(() => buildShelter(ngoWith("2026-09-07"), now, SECRET_A)).toThrow(
      /open_sources_review\.checkedOn 2026-09-07 is after today/,
    );
  });
});

describe("buildShelter: an initiative on documented ongoing work (2026-11-24)", () => {
  const record = (months: readonly string[]) => ({
    kind: "ongoing_work_record" as const,
    documents: months.map((month) => ({
      kind: "vet_receipt" as const,
      month,
      issuer: "Ветклініка «Айболить»",
    })),
    notes: "Чеки надіслали в месенджері",
  });
  const withRecord = (months: readonly string[]) => ({
    ...SHELTER_INPUT,
    evidence: [
      { kind: "site_visit" as const, visitedOn: "2026-09-01", notes: "Відеодзвінок" },
      record(months),
    ],
  });

  it("verifies on a call and a record from two months, with no reference", () => {
    const shelter = buildShelter(withRecord(["2026-08", "2026-09"]), now, SECRET_A);
    expect(shelter.verification.status).toBe("verified");
  });

  it("refuses a record from one month", () => {
    expect(() => buildShelter(withRecord(["2026-09", "2026-09"]), now, SECRET_A)).toThrow(
      /at least two different months/,
    );
  });

  it("refuses a month after this one, naming it", () => {
    expect(() => buildShelter(withRecord(["2026-09", "2026-10"]), now, SECRET_A)).toThrow(
      /ongoing_work_record month 2026-10 is after this month/,
    );
  });

  it("refuses a month more than 12 back, naming it, and takes the one exactly 12 back", () => {
    expect(() => buildShelter(withRecord(["2025-08", "2026-09"]), now, SECRET_A)).toThrow(
      /ongoing_work_record month 2025-08 is more than 12 months back/,
    );
    expect(
      buildShelter(withRecord(["2025-09", "2026-09"]), now, SECRET_A).verification.status,
    ).toBe("verified");
  });
});

describe("buildShelter's evidence requirement", () => {
  it("throws when the supplied evidence doesn't meet DEFAULT_VERIFICATION_POLICY for the legal entity kind", () => {
    const insufficientInput = {
      ...SHELTER_INPUT,
      evidence: [
        {
          kind: "site_visit" as const,
          visitedOn: "2026-09-01",
          notes: "Один візит, без референсів.",
        },
      ],
    };
    expect(() => buildShelter(insufficientInput, now, SECRET_A)).toThrow(
      /DEFAULT_VERIFICATION_POLICY/,
    );
  });

  it("does not fabricate a reference_contact pointing at the shelter's own number - evidence comes only from what the input actually supplied", () => {
    const shelter = buildShelter(SHELTER_INPUT, now, SECRET_A);
    const referenceContacts = shelter.verification.evidence.items.filter(
      (item) => item.kind === "reference_contact",
    );
    for (const ref of referenceContacts) {
      expect(ref.channel).not.toEqual(SHELTER_INPUT.contact.primary);
    }
  });
});

describe("buildShelter and buildAnimal ids", () => {
  it("are deterministic across two calls with the same input - re-running the script must not duplicate rows", () => {
    const first = buildShelter(SHELTER_INPUT, now, SECRET_A);
    const second = buildShelter(SHELTER_INPUT, now, SECRET_A);
    expect(first.id).toBe(second.id);
  });

  it("differ between a shelter and an animal sharing the same idSeed - a namespace collision must not be possible", () => {
    const shelter = buildShelter(SHELTER_INPUT, now, SECRET_A);
    const animal = buildAnimal(
      {
        idSeed: "test-shelter",
        name: "Ластівка",
        species: "dog",
        sex: "female",
        size: "medium",
        ageBucket: "adult",
        descriptionUk: "Опис.",
        photos: [{ localPath: "dog-1.jpg" }],
      },
      [{ storageKey: "animals/test/0", width: 800, height: 1000, alt: null }],
      shelter,
      now,
    );
    expect(animal.id).not.toBe(shelter.id);
  });

  /**
   * S8-F5, hook 3: this script is the one real path that inserts an animal
   * already `published` under a shelter already `verified` - both the
   * publish-transition hook and the verification-transition hook never run
   * for it, so this insert is the only chance to stamp `everServedAt`.
   */
  it("stamps everServedAt at insert, since every shelter this script creates is already verified", () => {
    const shelter = buildShelter(SHELTER_INPUT, now, SECRET_A);
    expect(shelter.verification.status).toBe("verified");
    const animal = buildAnimal(
      {
        idSeed: "test-shelter-served",
        name: "Ластівка",
        species: "dog",
        sex: "female",
        size: "medium",
        ageBucket: "adult",
        descriptionUk: "Опис.",
        photos: [{ localPath: "dog-1.jpg" }],
      },
      [{ storageKey: "animals/test/1", width: 800, height: 1000, alt: null }],
      shelter,
      now,
    );
    expect(animal.listing.kind).toBe("published");
    expect(animal.everServedAt).toEqual(now);
  });
});

/**
 * K-Q6: "operator sentences get the same validation." The script parses its
 * input file with this schema before anything is built or written, so a
 * refusal here is a refusal before the dry-run printout.
 */
describe("OnboardInputSchema's text rules", () => {
  const ANIMAL_INPUT = {
    idSeed: "test-animal",
    name: "Ластівка",
    species: "dog",
    sex: "female",
    size: "medium",
    ageBucket: "adult",
    descriptionUk: "Опис.",
    photos: [{ localPath: "dog-1.jpg" }],
  };
  const parse = (shelter: object, animal: object = {}) =>
    OnboardInputSchema.safeParse({
      shelter: { ...SHELTER_INPUT, ...shelter },
      animals: [{ ...ANIMAL_INPUT, ...animal }],
    });

  it("refuses a +380 phone with extra digits and stores a typed local number as +380XXXXXXXXX", () => {
    const withPhone = (e164: string) =>
      parse({ contact: { primary: { kind: "phone", e164 }, additional: [] } });
    expect(withPhone("+380670000002213").success).toBe(false);
    const parsed = withPhone("(067) 123-45-67");
    expect(parsed.success).toBe(true);
    expect(parsed.data?.shelter.contact.primary).toEqual({ kind: "phone", e164: "+380671234567" });
  });

  it("takes a text up to 1,500 characters and refuses 1,501, as every other write path does", () => {
    const text = (descriptionUk: string) => parse({ descriptionUk });
    expect(text("я".repeat(1500)).success).toBe(true);
    expect(text("я".repeat(1501)).success).toBe(false);
  });

  it("takes braces in the text as plain characters", () => {
    expect(parse({ descriptionUk: "Оновлюємо {щосуботи}." }).success).toBe(true);
  });

  // The sentence is gone: a non-strict object would drop the key silently, so it is refused by name.
  it("refuses a leftover freshnessSentenceUk, naming descriptionUk", () => {
    const parsed = parse({ freshnessSentenceUk: "Оновлюємо щотижня." });
    expect(parsed.success).toBe(false);
    expect(JSON.stringify(parsed.error?.issues)).toContain("descriptionUk");
    expect(JSON.stringify(parsed.error?.issues)).toContain("freshnessSentenceUk");
  });

  // K-Q11: the same ten-photo cap as the kabinet, so an onboarded animal is one K3 can edit.
  it("accepts ten photos for an animal and refuses eleven", () => {
    const photos = (n: number) => Array.from({ length: n }, (_, i) => ({ localPath: `p${i}.jpg` }));
    expect(parse({}, { photos: photos(10) }).success).toBe(true);
    expect(parse({}, { photos: photos(11) }).success).toBe(false);
  });

  // Crop frame, owner's answer 1: an optional frame per photo, a pixel box, nothing else.
  it("takes a photo with a pixel frame, and refuses a frame with a missing or extra side", () => {
    const framed = (frame: object) => parse({}, { photos: [{ localPath: "dog-1.jpg", frame }] });
    expect(framed({ left: 0, top: 0, width: 800, height: 1000 }).success).toBe(true);
    expect(framed({ left: 0, top: 0, width: 800 }).success).toBe(false);
    expect(framed({ left: 0, top: 0, width: 800, height: 1000, right: 800 }).success).toBe(false);
    expect(framed({ left: -1, top: 0, width: 800, height: 1000 }).success).toBe(false);
    expect(framed({ left: 0.5, top: 0, width: 800, height: 1000 }).success).toBe(false);
  });

  it.each([
    ["the token", "{імʼя}"],
    ["a brace", "Ласт}івка"],
    ["61 characters", "я".repeat(61)],
  ])("refuses an animal name with %s", (_label, name) => {
    expect(parse({}, { name }).success).toBe(false);
  });

  it("trims and accepts a 60-character animal name", () => {
    const parsed = parse({}, { name: ` ${"я".repeat(60)} ` });
    expect(parsed.data?.animals[0]?.name).toBe("я".repeat(60));
  });

  /** Review finding 6: K3's 1,500-character cap, so an onboarded description stays editable there. */
  it("accepts a 1,500-character animal description and refuses 1,501", () => {
    expect(parse({}, { descriptionUk: "я".repeat(1500) }).success).toBe(true);
    const over = parse({}, { descriptionUk: "я".repeat(1501) });
    expect(over.success).toBe(false);
    expect(over.error?.issues.map((issue) => issue.message)).toEqual([
      "Description is 1501 characters; the maximum is 1500",
    ]);
  });

  it("counts the description in characters, not UTF-16 units", () => {
    // 1,500 paw prints are 3,000 UTF-16 units.
    expect(parse({}, { descriptionUk: "🐾".repeat(1500) }).success).toBe(true);
  });

  // SF-F1: onboarding always publishes directly, so unlike a kabinet draft,
  // there is no pre-publish stage where "unknown" is an acceptable sex.
  it("refuses an animal with sex unknown", () => {
    const refused = parse({}, { sex: "unknown" });
    expect(refused.success).toBe(false);
    expect(refused.error?.issues.map((issue) => issue.message)).toContain(
      "Onboarded animals must have a known sex (male or female), not unknown",
    );
  });

  it.each([["male"], ["female"]])("accepts an animal with sex %s", (sex) => {
    expect(parse({}, { sex }).success).toBe(true);
  });

  // The link goes live with no operator step after it, so a proposal's rules apply. Made-up values.
  it("refuses a LiqPay checkout session as the donation link and takes a monobank jar", () => {
    const donation = (url: string, provider: string) => parse({ donation: { url, provider } });
    const session = "https://www.liqpay.ua/uk/checkout/card/checkout_1700000000000_TestToken42";
    const refused = donation(session, "liqpay");
    expect(refused.success).toBe(false);
    expect(refused.error?.issues.map((issue) => issue.message)).toEqual([
      "donation_checkout_session",
    ]);
    expect(donation("https://send.monobank.ua/jar/TestJar42", "monobank_jar").success).toBe(true);
  });

  it.each([
    ["https://192.0.2.10/jar/TestJar42", "donation_ip_host"],
    ["https://[2001:db8::1]/jar/TestJar42", "donation_ip_host"],
    ["https://send.monobank.ua:8443/jar/TestJar42", "donation_port"],
  ])("refuses %s as the donation link (%s)", (url, message) => {
    const refused = parse({ donation: { url, provider: "other" } });
    expect(refused.success).toBe(false);
    expect(refused.error?.issues.map((issue) => issue.message)).toEqual([message]);
  });
});

/** Owner, 2026-11-12: the operator's create path takes a range too, as K3 now asks. */
describe("an onboarded animal's age", () => {
  const ANIMAL = {
    idSeed: "test-age",
    name: "Ластівка",
    species: "dog" as const,
    sex: "female" as const,
    size: "medium" as const,
    descriptionUk: "Опис.",
    photos: [{ localPath: "dog-1.jpg" }],
  };
  const parseAnimal = (age: object) =>
    OnboardInputSchema.safeParse({ shelter: SHELTER_INPUT, animals: [{ ...ANIMAL, ...age }] });

  it("takes a range, a bucket and an «as of» date in the file; refuses an unknown range or date", () => {
    expect(parseAnimal({ ageRange: "3_4", ageAsOf: "2026-09-01" }).success).toBe(true);
    expect(parseAnimal({ ageBucket: "adult" }).success).toBe(true);
    expect(parseAnimal({ ageRange: "2_3" }).success).toBe(false);
    expect(parseAnimal({ ageRange: "3_4", ageAsOf: "2026-13-01" }).success).toBe(false);
  });

  it("stores a range as of the given date (UTC midnight), or as of now", () => {
    expect(onboardAgeOf({ ageRange: "3_4", ageAsOf: "2026-09-01" }, now)).toEqual({
      kind: "declared_range",
      range: "3_4",
      declaredAt: new Date("2026-09-01T00:00:00.000Z"),
    });
    expect(onboardAgeOf({ ageRange: "10_plus" }, now)).toEqual({
      kind: "declared_range",
      range: "10_plus",
      declaredAt: now,
    });
  });

  it("stores a bucket as before, as of now unless a date is given", () => {
    expect(onboardAgeOf({ ageBucket: "adult" }, now)).toEqual({
      kind: "declared_bucket",
      bucket: "adult",
      declaredAt: now,
    });
    expect(onboardAgeOf({ ageBucket: "baby", ageAsOf: "2026-08-01" }, now)).toEqual({
      kind: "declared_bucket",
      bucket: "baby",
      declaredAt: new Date("2026-08-01T00:00:00.000Z"),
    });
  });

  it("refuses both, or neither", () => {
    expect(() => onboardAgeOf({ ageBucket: "adult", ageRange: "3_4" }, now)).toThrow(
      "exactly one of ageBucket or ageRange",
    );
    expect(() => onboardAgeOf({}, now)).toThrow("exactly one of ageBucket or ageRange");
  });

  it("refuses an «as of» date after today in Kyiv, or more than thirty years back, as K3 does", () => {
    expect(() => onboardAgeOf({ ageRange: "1_2", ageAsOf: "2026-09-07" }, now)).toThrow(
      "after today in Kyiv",
    );
    expect(() => onboardAgeOf({ ageRange: "1_2", ageAsOf: "1996-09-05" }, now)).toThrow(
      "more than 30 years back",
    );
    expect(onboardAgeOf({ ageRange: "1_2", ageAsOf: "1996-09-06" }, now).kind).toBe(
      "declared_range",
    );
  });

  it("buildAnimal stores the range", () => {
    const shelter = buildShelter(SHELTER_INPUT, now, SECRET_A);
    const animal = buildAnimal(
      { ...ANIMAL, ageRange: "5_7" },
      [{ storageKey: "animals/test/2", width: 800, height: 1000, alt: null }],
      shelter,
      now,
    );
    expect(animal.age).toEqual({ kind: "declared_range", range: "5_7", declaredAt: now });
  });
});

describe("refuseIfInsideRepo", () => {
  it("exits the process when the input path is inside the repository", () => {
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => refuseIfInsideRepo(fileURLToPath(import.meta.url))).toThrow("process.exit called");
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("inside the repository"));

    exitSpy.mockRestore();
    errorSpy.mockRestore();
  });

  /**
   * `resolve()` normalises `..` away, so this is the guard working as
   * intended rather than a hole - asserted because the normalisation is the
   * whole reason a `..` path cannot be used to smuggle a real shelter file
   * back into the working tree under a different-looking name.
   */
  it("exits for a path that leaves the repository and comes back via ..", () => {
    vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const repoRoot = resolve(fileURLToPath(import.meta.url), "../../../..");
    // Assembled with `sep` rather than `join`, which would normalise the
    // `..` away here in the test and leave the guard's own normalisation
    // untested.
    const roundTrip = [
      repoRoot,
      "..",
      basename(repoRoot),
      "packages",
      "db",
      "test",
      "onboard-shelter.test.ts",
    ].join(sep);
    expect(roundTrip, "the path under test must actually contain a .. segment").toContain("..");
    expect(() => refuseIfInsideRepo(roundTrip)).toThrow("process.exit called");

    vi.restoreAllMocks();
  });

  // Runs on every OS (CI is Linux): the Windows case-folding rule, through the same two
  // functions `refuseIfInsideRepo` uses, with the platform passed in.
  it.each([
    ["win32", true],
    ["linux", false],
    ["darwin", false],
  ] as const)(
    "on %s, a differently-cased path inside the root is inside: %s",
    (platform, inside) => {
      const root = foldPathCase("/Startup/Opika", platform);
      const path = foldPathCase("/STARTUP/opika/packages/shelter.json", platform);
      expect(isInsideRoot(path, root, "/")).toBe(inside);
      expect(isInsideRoot(foldPathCase("/Startup/Opika2/x.json", platform), root, "/")).toBe(false);
    },
  );

  // A hard-coded "/" default would switch the guard off on Windows, where paths use "\".
  it("compares with the platform's own separator by default", () => {
    const other = sep === "/" ? "\\" : "/";
    expect(isInsideRoot(`root${sep}x.json`, "root")).toBe(true);
    expect(isInsideRoot(`root${other}x.json`, "root")).toBe(false);
  });

  // Windows-only on purpose: the end-to-end check needs a real case-insensitive NTFS path and
  // `realpathSync` on it, which a Linux runner cannot provide. The rule itself is tested above.
  it.runIf(process.platform === "win32")(
    "exits for a differently-cased spelling of a path inside the repository",
    () => {
      const exitSpy = vi.spyOn(process, "exit").mockImplementation(() => {
        throw new Error("process.exit called");
      });
      vi.spyOn(console, "error").mockImplementation(() => {});

      const inRepo = fileURLToPath(import.meta.url);
      expect(() => refuseIfInsideRepo(inRepo.toLowerCase())).toThrow("process.exit called");
      expect(() => refuseIfInsideRepo(inRepo.toUpperCase())).toThrow("process.exit called");
      expect(exitSpy).toHaveBeenCalled();

      vi.restoreAllMocks();
    },
  );

  it("does not exit for a path outside the repository", () => {
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called");
    });
    expect(() => refuseIfInsideRepo("/tmp/shelter-brovary.json")).not.toThrow();
    exitSpy.mockRestore();
  });
});

describe("withCityIdFromSlug", () => {
  const CITY_ID = "c1000000-0000-4000-8000-000000000001";
  const withAddress = (address: Record<string, unknown>) => ({
    shelter: { displayName: "x", exactAddress: address },
    animals: [],
  });
  const city = { id: CITY_ID } as never;
  const lookup = async (slug: string) =>
    slug === "brovary-kyivska"
      ? ({ kind: "current", city } as const)
      : slug === "old-town"
        ? ({ kind: "retired", city } as const)
        : ({ kind: "unknown" } as const);

  it("leaves a file that names its city by id exactly as it was", async () => {
    const raw = withAddress({ line1: "a", cityId: CITY_ID });
    expect(await withCityIdFromSlug(raw, lookup)).toBe(raw);
  });

  it("replaces a slug by the id it resolves to, and drops the slug", async () => {
    const resolved = (await withCityIdFromSlug(
      withAddress({ line1: "a", citySlug: " brovary-kyivska " }),
      lookup,
    )) as { shelter: { exactAddress: Record<string, unknown> } };
    expect(resolved.shelter.exactAddress).toEqual({ line1: "a", cityId: CITY_ID });
  });

  it("refuses a slug nothing answers to, naming it", async () => {
    await expect(
      withCityIdFromSlug(withAddress({ line1: "a", citySlug: "atlantis" }), lookup),
    ).rejects.toThrow(/"atlantis"/);
  });

  it("refuses a retired settlement, saying so", async () => {
    await expect(
      withCityIdFromSlug(withAddress({ line1: "a", citySlug: "old-town" }), lookup),
    ).rejects.toThrow(/retired/);
  });

  it("refuses both an id and a slug, and an empty slug", async () => {
    await expect(
      withCityIdFromSlug(withAddress({ cityId: CITY_ID, citySlug: "brovary-kyivska" }), lookup),
    ).rejects.toThrow(/both cityId and citySlug/);
    await expect(withCityIdFromSlug(withAddress({ citySlug: "" }), lookup)).rejects.toThrow(
      /non-empty/,
    );
  });

  it("feeds the schema, which then accepts the file", async () => {
    const resolved = await withCityIdFromSlug(
      withAddress({ ...EXACT_ADDRESS, cityId: undefined, citySlug: "brovary-kyivska" }),
      lookup,
    );
    const address = (resolved as { shelter: { exactAddress: { cityId: string } } }).shelter
      .exactAddress;
    expect(address.cityId).toBe(CITY_ID);
  });
});

/**
 * Crop frame (owner's answer 1): the operator's pixel box on the photo as an image viewer shows
 * it, taken to the stored frame, and judged on the kept source's size before anything uploads.
 */
describe("framingOfOnboardFrame", () => {
  it("no frame is the automatic crop", () => {
    expect(framingOfOnboardFrame(undefined, { width: 1600, height: 1200 })).toEqual({
      kind: "ok",
      framing: { kind: "attention" },
    });
  });

  it("a 4:5 box becomes the frame in fractions of the photo", () => {
    expect(
      framingOfOnboardFrame(
        { left: 400, top: 100, width: 800, height: 1000 },
        { width: 1600, height: 1200 },
      ),
    ).toEqual({
      kind: "ok",
      framing: { kind: "frame", frame: { x: 0.25, y: 0.0833, w: 0.5, h: 0.8334 } },
    });
  });

  it("a box to the photo's far edges stays inside it once stored", () => {
    const framed = framingOfOnboardFrame(
      { left: 333, top: 0, width: 1000, height: 1250 },
      { width: 1333, height: 1250 },
    );
    expect(framed.kind).toBe("ok");
    if (framed.kind !== "ok" || framed.framing.kind !== "frame") return;
    const { x, w } = framed.framing.frame;
    expect(Math.round(x * 10_000) + Math.round(w * 10_000)).toBeLessThanOrEqual(10_000);
  });

  it.each([
    ["past the photo", { left: 900, top: 0, width: 800, height: 1000 }, /reaches past/],
    ["not 4:5", { left: 0, top: 0, width: 800, height: 800 }, /is not 4:5/],
    // 4000 px wide is stored at 2000: 700 px of the original is 350 of the copy.
    [
      "narrower than 400 px of the stored copy",
      { left: 0, top: 0, width: 700, height: 875 },
      /narrower than 400 px of the stored 2000x1500 copy/,
    ],
  ])("refuses a box %s, saying why", (_label, frame, message) => {
    const width = message.source.includes("2000x1500") ? 4000 : 1600;
    const height = message.source.includes("2000x1500") ? 3000 : 1200;
    const framed = framingOfOnboardFrame(frame, { width, height });
    expect(framed.kind).toBe("refused");
    expect(framed.kind === "refused" ? framed.message : "").toMatch(message);
  });
});
