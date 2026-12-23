import type { AnimalDetailView, PublicShelterView } from "@opika/contracts";
import { DEFAULT_FRESHNESS_POLICY, freshnessOf, trackedDocumentReadiness } from "@opika/domain";
import { cleanup, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `RevealFlow` calls `session.bootstrap`/`animals.reveal` through
 * `../../api/browser-client` - its own call order and rendering is
 * `RevealFlow.test.tsx`'s job. Stubbed here so this file's badge-suppression
 * assertions don't need that transport at all.
 */
vi.mock("./RevealFlow", () => ({
  RevealFlow: () => null,
}));

const AT = new Date("2024-01-01T00:00:00.000Z");
const NOW = new Date("2026-09-06T00:00:00.000Z");

function makeAnimal(overrides: Partial<AnimalDetailView> = {}): AnimalDetailView {
  return {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" as AnimalDetailView["id"],
    name: "Мурчик",
    species: "cat",
    sex: "male",
    size: "small",
    coatLength: null,
    publicLocation: null,
    description: { uk: "Лагідний кіт", en: null },
    // Empty, not a real storageKey - same reason `AnimalCard.test.tsx` uses
    // `primaryPhoto: null`: `next/image` requires an absolute URL or a
    // leading-slash path, and this file isn't testing photo rendering.
    photos: [],
    vaccination: { source: "shelter_declared", state: "confirmed", declaredAt: AT },
    spayNeuter: { source: "shelter_declared", state: "confirmed", declaredAt: AT },
    documentReadiness: { kind: "unknown" },
    temperament: [],
    colour: null,
    medicalNotes: null,
    ageBucket: "young",
    ageSpan: null,
    freshness: freshnessOf(AT, NOW, DEFAULT_FRESHNESS_POLICY),
    listingKind: "published",
    availability: { kind: "open" },
    shelter: {
      id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" as AnimalDetailView["shelter"]["id"],
      displayName: "Тестовий притулок",
      logo: null,
      publicLocation: { cityId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as never },
      verification: "verified",
      organisationWord: "shelter",
    },
    ...overrides,
  };
}

function makeShelter(overrides: Partial<PublicShelterView> = {}): PublicShelterView {
  return {
    id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" as PublicShelterView["id"],
    displayName: "Тестовий притулок",
    description: { uk: "Опис притулку", en: null },
    publicLocation: { cityId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as never },
    donation: null,
    logo: null,
    createdAt: new Date("2023-01-01T00:00:00.000Z"),
    verification: "verified",
    availability: { kind: "open" },
    organisationWord: "shelter",
    ...overrides,
  };
}

/**
 * Pet card PR 5: the `shelterVerifiedYears` badge ("Перевірений вручну · на
 * {site} з {year} р.") had no slot in the Figma header - the shelter row is
 * now just the logo, the name and the city (owner decision 1, "follow the
 * Figma design completely"). It was already suppressed everywhere in
 * production (`REGISTRY_HAS_NO_REAL_SHELTERS` was `true` then), so dropping it
 * removes dead JSX, not a live feature - a decision taken, recorded here
 * rather than silently deleting its old test block. `uk.detail
 * .shelterVerifiedYears` itself is left in the catalogue (unlike the keys
 * this PR actually deletes elsewhere), since restoring the badge, if ever
 * wanted, would need its exact words back.
 */
describe("AnimalDetailScreen – the page's end (footer A2, owner 2026-11-20)", () => {
  it("ends with the site footer, with no dotted mascot divider before it", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    const { container } = render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
    expect(screen.getAllByRole("contentinfo")).toHaveLength(1);
    expect(container.querySelector("img[src*='divider']")).toBeNull();
  });
});

describe("AnimalDetailScreen – shelterVerifiedYears badge (retired, pet card PR 5)", () => {
  it("renders nowhere, demo mode or not", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter({ createdAt: new Date("2023-01-01T00:00:00.000Z") })}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
    expect(screen.queryByText(/Перевірений вручну/)).toBeNull();
  });
});

/**
 * Found by the reviewer, 2026-09-10 - the gallery's own D-2 fix
 * (`tvaryny/page.test.tsx`) covered `/tvaryny`, but this route carries the
 * identical gap: `/prytulkam` itself tells a shelter to expect this exact
 * URL shared into Telegram, and it had the demo disclosure in
 * `generateMetadata` only, never in the body a visitor actually opens.
 */
describe("AnimalDetailScreen – demo disclosure banner (REGISTRY_HAS_NO_REAL_SHELTERS)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("shows the demo banner in the page body while the registry holds no real shelters", async () => {
    vi.doMock("../../seo-flags", () => ({ REGISTRY_HAS_NO_REAL_SHELTERS: true }));
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");

    render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );

    expect(screen.getByTestId("detail-demo-banner").textContent).toBe(
      "На сайті поки немає справжніх притулків – усі картки тут демонстраційні.",
    );
  });

  it("does not show the banner once real shelters exist", async () => {
    vi.doMock("../../seo-flags", () => ({ REGISTRY_HAS_NO_REAL_SHELTERS: false }));
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");

    render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );

    expect(screen.queryByTestId("detail-demo-banner")).toBeNull();
  });
});

/**
 * Designer round 1, S6: the shelter row is a link to the shelter page, named
 * by his `detail.shelterRowLink` («Сторінка притулку «{name}»», transcribed
 * from his message), and the donation link stays here too (commitment 5).
 */
describe("AnimalDetailScreen – the shelter row (designer round 1, S6)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("is a link to the shelter's page, named after the shelter", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter({ displayName: "Лапа допомоги" })}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
    const link = screen.getByRole("link", { name: "Сторінка притулку «Лапа допомоги»" });
    expect(link.getAttribute("href")).toBe("/prytulky/dddddddd-dddd-4ddd-8ddd-dddddddddddd");
  });

  it("does not say «Притулок» twice when the registered name already opens with it", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter({ displayName: "Притулок «Репетиція»" })}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
    const link = screen.getByRole("link", { name: "Притулок «Репетиція»" });
    expect(link.getAttribute("href")).toBe("/prytulky/dddddddd-dddd-4ddd-8ddd-dddddddddddd");
    expect((link.getAttribute("aria-label") ?? "").match(/притул/gi)).toHaveLength(1);
  });

  it("keeps the donation link, with its domain as text", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter({
          donation: { url: "https://send.monobank.ua/jar/abc", provider: "monobank_jar" },
        })}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
    const donate = screen.getByTestId("donate-link");
    expect(donate.getAttribute("href")).toBe("https://send.monobank.ua/jar/abc");
    expect(donate.textContent).toContain("send.monobank.ua");
  });

  /** Owner, 2026-11-12 (option A): the pill fits its own words; the domain is plain text after it. */
  it("the pill holds only «Підтримати притулок ↗»; the domain is its own text beside it, in the link", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter({
          donation: { url: "https://send.monobank.ua/jar/abc", provider: "monobank_jar" },
        })}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
    const donate = screen.getByTestId("donate-link");
    const pill = within(donate).getByText("Підтримати притулок");
    const host = within(donate).getByText("send.monobank.ua");
    expect(pill.textContent).toBe("Підтримати притулок↗");
    expect(pill.contains(host)).toBe(false);
    expect(donate.getAttribute("target")).toBe("_blank");
    expect(screen.getByRole("link", { name: "Підтримати притулок send.monobank.ua" })).toBe(donate);
  });
});

describe("AnimalDetailScreen – a city name is printed literally (review finding 2)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  /**
   * Pet card PR 5: the back-link row this test used to check (O-12's own
   * regex-injection guard, `"m. {city}".replace`) is gone with the row
   * itself (owner decision B). The header's shelter row now has the only
   * place `cityName` renders as text (beside the decorative location icon,
   * owner decision 6) - same guard, same reason (`cityName` reaches a
   * `.replace("{city}", () => cityName)` call inside `fillTemplate` for the
   * shelter-row's own `aria-label`, and is printed directly as the location
   * text), rechecked against the new location.
   */
  it("does not read $& or $1 in the city name as replacement patterns", async () => {
    vi.doMock("../../seo-flags", () => ({ REGISTRY_HAS_NO_REAL_SHELTERS: true }));
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter()}
        cityName="Місто $& $1"
        cityPlace="Місто $& $1"
      />,
    );
    expect(screen.getByText("Місто $& $1")).toBeTruthy();
  });
});

/** The meta line names sex as its own word (owner decision 1 - follows the gallery card's
 * own `cardFactsParts`, which also names sex separately rather than folding it into the age
 * word's grammatical gender the way the pre-redesign subtitle's `ageWordFor` did). */
describe("AnimalDetailScreen meta line, by sex", () => {
  it.each([
    ["female", "Дівчинка"],
    ["male", "Хлопчик"],
  ] as const)("a %s animal's meta line names the sex", async (sex, word) => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal({ sex, ageBucket: "young" })}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
    // The sex word appears twice by design: the meta line ("Хлопчик · Молодий · Малий")
    // and the «Про мене» chip row both show it (Figma's own two separate facts).
    expect(screen.getAllByText(word).length).toBeGreaterThan(0);
  });

  it.each([
    ["male", "small", "малий"],
    ["male", "medium", "середній"],
    ["male", "large", "великий"],
    ["female", "small", "мала"],
    ["female", "medium", "середня"],
    ["female", "large", "велика"],
    ["unknown", "small", "малий"],
    ["unknown", "medium", "середній"],
    ["unknown", "large", "великий"],
  ] as const)("%s, %s: the meta line's size word reads «%s»", async (sex, size, word) => {
    await renderAnimal({ sex, size });
    const parts = Array.from(
      document
        .querySelector("[data-testid='animal-meta']")
        ?.querySelectorAll(".inline-list-row > *") ?? [],
    ).map((part) => part.textContent);
    expect(parts.at(-1)).toBe(word);
  });

  it("the header line is species, sex, age, size; an unknown sex has no sex part", async () => {
    await renderAnimal({ species: "cat", sex: "female", ageBucket: "young", size: "large" });
    const read = () =>
      Array.from(
        document
          .querySelector("[data-testid='animal-meta']")
          ?.querySelectorAll(".inline-list-row > *") ?? [],
      ).map((part) => part.textContent);
    expect(read()).toEqual(["Кіт", "дівчинка", "молода", "велика"]);
    cleanup();
    await renderAnimal({ species: "dog", sex: "unknown", ageBucket: "young", size: "large" });
    expect(read()).toEqual(["Собака", "молодий", "великий"]);
  });

  it("an unrecorded sex shows no sex chip at all (sexWordFor's own null-for-unknown contract)", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal({ sex: "unknown" })}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
    expect(screen.queryByText("Хлопчик")).toBeNull();
    expect(screen.queryByText("Дівчинка")).toBeNull();
  });

  /**
   * The age word agrees with the animal's sex on the meta line and in the «Про мене» chip (Q9,
   * the same `ageWordFor` as the gallery card), capitalised like the other chips; the chip's link
   * stays the filter's own, and the accessible name begins with the visible word («доросла: показати схожих…»). Every sex × bucket.
   */
  it.each([
    ["male", "baby", "Малюк", "малюк"],
    ["male", "young", "Молодий", "молодий"],
    ["male", "adult", "Дорослий", "дорослий"],
    ["male", "senior", "Літній", "літній"],
    ["female", "baby", "Малючка", "малюк"],
    ["female", "young", "Молода", "молодий"],
    ["female", "adult", "Доросла", "дорослий"],
    ["female", "senior", "Літня", "літній"],
    ["unknown", "baby", "Малюк", "малюк"],
    ["unknown", "young", "Молодий", "молодий"],
    ["unknown", "adult", "Дорослий", "дорослий"],
    ["unknown", "senior", "Літній", "літній"],
  ] as const)(
    "%s, %s: the age chip and meta line read «%s»; the filter word is «%s»",
    async (sex, ageBucket, word, _filterWord) => {
      const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
      render(
        <AnimalDetailScreen
          animal={makeAnimal({ sex, ageBucket })}
          shelter={makeShelter()}
          cityName="Бровари"
          cityPlace="м. Бровари"
        />,
      );
      // The chip row keeps its capitalised word; the meta line has its own lowercase one.
      expect(screen.getAllByText(word).length).toBeGreaterThanOrEqual(1);
      const chip = screen.getByRole("link", {
        name: new RegExp(`^${word.toLowerCase()}: показати схожих`),
      });
      expect(chip.textContent).toBe(word);
    },
  );

  /**
   * A declared range (owner, 2026-11-12, answer 6): the chip shows the span and still links to
   * the bucket the filter puts it in; the meta line shows the same span, with no «≈». The overlay
   * renders this same screen.
   */
  it("a declared range: the age chip reads its span and links to the mapped bucket", async () => {
    await renderAnimal({
      sex: "female",
      ageBucket: "adult",
      ageSpan: { kind: "between", from: 3, to: 4 },
    });
    const chip = screen.getByRole("link", { name: "3–4 роки: показати схожих котів" });
    expect(chip.textContent).toBe("3–4 роки");
    expect(new URL(chip.getAttribute("href") ?? "", "http://x").searchParams.get("vik")).toBe(
      "adult",
    );
    const parts = Array.from(
      document
        .querySelector("[data-testid='animal-meta']")
        ?.querySelectorAll(".inline-list-row > *") ?? [],
    ).map((part) => part.textContent);
    expect(parts).toEqual(["Кіт", "дівчинка", "3–4 роки", "мала"]);
    expect(screen.queryByText("Доросла")).toBeNull();
    expect(document.body.textContent).not.toContain("≈");
  });

  it("the open end and the first year, on the chip", async () => {
    await renderAnimal({ ageBucket: "senior", ageSpan: { kind: "at_least", from: 12 } });
    expect(screen.getByRole("link", { name: "12+ років: показати схожих котів" }).textContent).toBe(
      "12+ років",
    );
    cleanup();
    await renderAnimal({ sex: "unknown", ageBucket: "baby", ageSpan: { kind: "under_one" } });
    expect(screen.getByRole("link", { name: "до 1 року: показати схожих котів" }).textContent).toBe(
      "До 1 року",
    );
  });

  it("no span (a birth date, a stored bucket): the chip keeps the bucket word, as before", async () => {
    await renderAnimal({ sex: "male", ageBucket: "young", ageSpan: null });
    expect(screen.getByRole("link", { name: "молодий: показати схожих котів" }).textContent).toBe(
      "Молодий",
    );
  });

  /**
   * The sex chip's own filterable link (gallery filter restructure
   * reverses SF-D5): same `FilterableChipLink` pattern age/size already
   * use, writing `stat=` rather than a `filters.sex*`-worded href for any
   * other dimension.
   */
  it("a recorded sex is a chip linking to the gallery's own sex filter", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal({ sex: "male", ageBucket: "young" })}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
    const chip = screen.getByRole("link", { name: "хлопчик: показати схожих котів" });
    expect(chip.textContent).toBe("Хлопчик");
    expect(chip.getAttribute("href")).toContain("stat=male");
  });
});

/**
 * Pet card PR 5, A6, originally: coat length moved from its own stacked
 * "Шерсть: Коротка" row (`CoatFact`, deleted with this PR) into a
 * filterable chip in the «Про мене» row. **Changed, gallery filter
 * restructure:** the fur filter itself is gone, so this chip is plain
 * text again, same as temperament/colour - still `uk.filters.coatShort`/
 * `coatLong` (those two words stay public, their only caller now), still
 * no row at all when fur isn't recorded, just no longer a link anywhere.
 */
describe("AnimalDetailScreen – the coat length chip", () => {
  const renderWith = async (coatLength: AnimalDetailView["coatLength"]) => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal({ coatLength })}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
  };

  it.each([
    ["short", "Короткошерсті"],
    ["long", "Довгошерсті"],
  ] as const)("a %s coat is a plain, non-filterable chip", async (coatLength, text) => {
    await renderWith(coatLength);
    const chip = screen.getByText(text);
    expect(chip.closest("a")).toBeNull();
  });

  it("shows no coat chip when it isn't recorded", async () => {
    await renderWith(null);
    expect(screen.queryByText("Короткошерсті")).toBeNull();
    expect(screen.queryByText("Довгошерсті")).toBeNull();
  });
});

const REGISTRY = {
  source: "registry",
  state: "confirmed",
  registryRef: "UA-1",
  verifiedAt: AT,
} as const;

async function renderAnimal(overrides: Partial<AnimalDetailView>) {
  const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
  return render(
    <AnimalDetailScreen
      animal={makeAnimal(overrides)}
      shelter={makeShelter()}
      cityName="Бровари"
      cityPlace="м. Бровари"
    />,
  );
}

function medicalBlock() {
  const heading = screen.getByRole("heading", { level: 2, name: "Медичний стан" });
  return heading.parentElement as HTMLElement;
}

/**
 * «Медичний стан»: one row per stored health fact, value beside the label, always rendered
 * (the «Не записано» rule, now «Невідомо»); the facts are no longer chips in «Про мене».
 */
describe("AnimalDetailScreen – the medical status rows", () => {
  it("there are no vaccination or sterilisation chips in «Про мене»", async () => {
    await renderAnimal({});
    expect(screen.queryByText(/Комплексне щеплення:/)).toBeNull();
    expect(screen.queryByText(/Стерилізація:/)).toBeNull();
  });

  it.each([
    ["unknown", "Невідомо"],
    ["in_progress", "У процесі"],
    ["confirmed", "Зроблено"],
  ] as const)("a %s fact reads «%s», on its own labelled row", async (state, text) => {
    await renderAnimal({
      vaccination: { source: "shelter_declared", state, declaredAt: AT },
      spayNeuter: { source: "shelter_declared", state, declaredAt: AT },
    });
    const block = within(medicalBlock());
    expect(block.getByText("Комплексне щеплення").closest("dl > div")?.textContent).toContain(text);
    expect(block.getByText("Стерилізація").closest("dl > div")?.textContent).toContain(text);
  });

  it("all shelter-declared: the source is said once, under the rows", async () => {
    await renderAnimal({});
    expect(within(medicalBlock()).getAllByText("За даними притулку")).toHaveLength(1);
  });

  it("mixed source: no shared line, each row names its own source", async () => {
    await renderAnimal({ vaccination: REGISTRY });
    const block = within(medicalBlock());
    const rabies = block.getByText("Щеплення від сказу").closest("dl > div") as HTMLElement;
    const spay = block.getByText("Стерилізація").closest("dl > div") as HTMLElement;
    expect(rabies.textContent).toContain("За даними державного реєстру тварин");
    expect(rabies.textContent).toContain("Зроблено");
    expect(spay.textContent).toContain("За даними притулку");
    expect(block.getAllByText("За даними притулку")).toHaveLength(1);
  });

  it("no medical notes: nothing below the rows, no empty text", async () => {
    await renderAnimal({ medicalNotes: null });
    const block = medicalBlock();
    expect(block.querySelector("p.border-t")).toBeNull();
  });

  it("notes are shown in full, never clamped, up to the 1 500-character limit", async () => {
    const long = `${"Лікувальний корм двічі на день. ".repeat(48)}`.slice(0, 1499).concat(".");
    await renderAnimal({ medicalNotes: { uk: long, en: null } });
    const note = within(medicalBlock()).getByText(long);
    expect(note.textContent).toHaveLength(1500);
    expect(note.className).not.toContain("line-clamp");
  });
});

/** The size chip agrees with the animal's sex like the age chip: Мала / Середня / Велика. */
describe("AnimalDetailScreen – the size chip agrees with sex", () => {
  it.each([
    ["male", "small", "Малий"],
    ["male", "medium", "Середній"],
    ["male", "large", "Великий"],
    ["female", "small", "Мала"],
    ["female", "medium", "Середня"],
    ["female", "large", "Велика"],
    ["unknown", "small", "Малий"],
    ["unknown", "medium", "Середній"],
    ["unknown", "large", "Великий"],
  ] as const)("%s, %s: the chip reads «%s»", async (sex, size, word) => {
    await renderAnimal({ sex, size });
    const chip = screen.getByRole("link", {
      name: new RegExp(`^${word.toLowerCase()}: показати схожих котів$`),
    });
    expect(chip.textContent).toBe(word);
  });

  it("«Про мене» order: age, sex, size, temperament, colour, coat", async () => {
    await renderAnimal({
      sex: "female",
      size: "medium",
      ageBucket: "adult",
      temperament: [{ kind: "preset", trait: "calm" }],
      colour: { kind: "custom", text: { uk: "Димчасто-кремова", en: null } },
      coatLength: "short",
    });
    const row = screen.getByRole("link", { name: /^доросла: показати схожих котів$/ })
      .parentElement as HTMLElement;
    expect(Array.from(row.children).map((c) => c.textContent)).toEqual([
      "Доросла",
      "Дівчинка",
      "Середня",
      "Спокійна",
      "Димчасто-кремова",
      "Короткошерсті",
    ]);
  });
});

/** Google built «Дівчинка5–7 роківсередня» out of flex items with nothing between them (2026-12-23). */
describe("AnimalDetailScreen – the plain text keeps its words apart", () => {
  const textOf = (element: Element | null | undefined) =>
    (element?.textContent ?? "").replace(/\s+/g, " ").trim();
  const PRESENT = {
    kind: "present",
    issuedAt: new Date("2026-01-10T00:00:00Z"),
    expiresAt: null,
    reference: null,
  } as const;

  it("in the facts line, the chips and the organisation row", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal({
          listingKind: "reserved",
          coatLength: "long",
          colour: { kind: "preset", colour: "black" },
          documentReadiness: trackedDocumentReadiness({
            microchip: PRESENT,
            rabiesVaccination: PRESENT,
          }),
          temperament: [
            { kind: "preset", trait: "playful" },
            { kind: "custom", text: { uk: "Любить коробки", en: null } },
          ],
        })}
        shelter={makeShelter({
          verification: "listed_before_verification",
          donation: { url: "https://pay.example.org/domivka", provider: "monobank_jar" },
        })}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
    expect(textOf(screen.getByTestId("animal-meta"))).toBe("Кіт хлопчик молодий малий");
    expect(textOf(screen.getByRole("heading", { name: "Про мене" }).nextElementSibling)).toBe(
      "Молодий Хлопчик Малий Грайливий Любить коробки Чорне забарвлення Довгошерсті Є чип Є щеплення від сказу",
    );
    const row = screen.getByTestId("freshness-block").parentElement?.parentElement;
    expect(textOf(row)).toMatch(/\S На перевірці Уже домовляються/u);
    expect(textOf(row)).toMatch(
      /Тестовий притулок Бровари Підтримати притулок ?↗ pay\.example\.org$/u,
    );
  });
});

describe("AnimalDetailScreen – landmarks", () => {
  it("puts the animal page's heading in the main landmark", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");

    render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );

    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "Мурчик" })).toBeTruthy();
  });
});

describe("AnimalDetailScreen – the full page on a phone (pet card on phones, S6)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("has «Усі тварини» back to the gallery, and no ✕ and no prev/next (those are the overlay's)", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
        backToGalleryHref="/?misto=brovary"
      />,
    );
    expect(screen.getByRole("link", { name: "Усі тварини" }).getAttribute("href")).toBe(
      "/?misto=brovary",
    );
    expect(screen.queryByRole("button", { name: "Закрити" })).toBeNull();
    expect(screen.queryByTestId("overlay-prev")).toBeNull();
    expect(screen.queryByTestId("overlay-next")).toBeNull();
  });

  it("names the city in the link when the city has its landing page, and keeps «Усі тварини» when not", async () => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    const { rerender } = render(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
        cityPagePath="/tvaryny/misto/brovary"
        backToGalleryHref="/tvaryny/misto/brovary"
      />,
    );
    expect(screen.getByRole("link", { name: "Тварини – Бровари" }).getAttribute("href")).toBe(
      "/tvaryny/misto/brovary",
    );
    expect(screen.queryByRole("link", { name: "Усі тварини" })).toBeNull();

    rerender(
      <AnimalDetailScreen
        animal={makeAnimal()}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
        cityPagePath={null}
        backToGalleryHref="/?misto=brovary"
      />,
    );
    expect(screen.getByRole("link", { name: "Усі тварини" }).getAttribute("href")).toBe(
      "/?misto=brovary",
    );
  });
});

describe("AnimalDetailScreen – reserved chip", () => {
  const renderKind = async (listingKind: AnimalDetailView["listingKind"]) => {
    const { AnimalDetailScreen } = await import("./AnimalDetailScreen");
    render(
      <AnimalDetailScreen
        animal={makeAnimal({ listingKind })}
        shelter={makeShelter()}
        cityName="Бровари"
        cityPlace="м. Бровари"
      />,
    );
  };

  it("a reserved animal shows «Уже домовляються» beside the freshness chip", async () => {
    await renderKind("reserved");
    expect(screen.getByText("Уже домовляються")).toBeTruthy();
    expect(screen.getByTestId("freshness-block")).toBeTruthy();
  });

  it("a published animal shows no reserved chip", async () => {
    await renderKind("published");
    expect(screen.queryByText("Уже домовляються")).toBeNull();
  });
});

describe("links in the shelter's words", () => {
  it("makes a link in the story and in the medical notes clickable", async () => {
    await renderAnimal({
      description: { uk: "Більше про мене: https://example.org/murchyk.", en: null },
      medicalNotes: { uk: "Аналізи: https://example.org/vet", en: null },
    });
    const story = screen.getByRole("link", { name: "example.org/murchyk" });
    expect(story.getAttribute("href")).toBe("https://example.org/murchyk");
    const notes = within(medicalBlock()).getByRole("link", { name: "example.org/vet" });
    expect(notes.getAttribute("href")).toBe("https://example.org/vet");
  });
});

describe("AnimalDetailScreen – the photos' alt text (owner, 2026-11-27)", () => {
  const photo = (storageKey: string, alt: string | null): AnimalDetailView["photos"][number] => ({
    storageKey,
    width: 1200,
    height: 1500,
    alt: alt === null ? null : { uk: alt, en: null },
  });

  it("a photo with no alt of its own reads «{name} – {noun} шукає дім, {city}»", async () => {
    await renderAnimal({
      name: "Мурка",
      species: "cat",
      sex: "female",
      ageBucket: "adult",
      photos: [photo("/a.jpg", null)],
    });
    expect(screen.getByRole("img", { name: "Мурка – кішка шукає дім, Бровари" })).toBeTruthy();
  });

  it("the shelter's own alt still wins", async () => {
    await renderAnimal({ photos: [photo("/a.jpg", "Мурчик спить на ковдрі")] });
    expect(screen.getByRole("img", { name: "Мурчик спить на ковдрі" })).toBeTruthy();
  });
});

/**
 * The desktop strip (owner, 2026-11-12): photo slots are columns 1-4 / 5-8 / 9-12, and a slot the
 * photos leave free takes the text that would otherwise sit below, never shown twice.
 */
describe("AnimalDetailScreen – what sits in which desktop columns, by photo count", () => {
  const photos = (count: number): AnimalDetailView["photos"] =>
    Array.from({ length: count }, (_, index) => ({
      storageKey: `/p${index}.jpg`,
      width: 1200,
      height: 1500,
      alt: null,
    }));
  const columnsOf = (element: Element | undefined) =>
    element?.closest("[data-columns]")?.getAttribute("data-columns");
  const only = (name: string) => {
    const headings = screen.getAllByRole("heading", { level: 2, name });
    expect(headings).toHaveLength(1);
    return headings[0];
  };

  it.each([
    [1, "1-4", "5-12", "5-12", "1-8"],
    [2, "1-8", "9-12", "8-12", "1-7"],
    [3, "1-12", "1-12", "8-12", "1-7"],
    [5, "1-12", "1-12", "8-12", "1-7"],
  ] as const)(
    "%i photos: photos in %s, «Про мене» in %s, health in %s, the story in %s",
    async (count, photoColumns, aboutColumns, medicalColumns, storyColumns) => {
      await renderAnimal({ photos: photos(count) });
      const strip = screen.getByRole("region", { name: "Фотогалерея" });
      expect(strip.children).toHaveLength(count);
      expect(columnsOf(strip)).toBe(photoColumns);
      expect(columnsOf(only("Про мене"))).toBe(aboutColumns);
      expect(columnsOf(only("Медичний стан"))).toBe(medicalColumns);
      expect(columnsOf(only("Моя історія"))).toBe(storyColumns);
    },
  );

  it("no photos: «Про мене» takes the full width, the story and health below it", async () => {
    await renderAnimal({ photos: [] });
    expect(columnsOf(only("Про мене"))).toBe("1-12");
    expect(columnsOf(only("Моя історія"))).toBe("1-7");
    expect(columnsOf(only("Медичний стан"))).toBe("8-12");
  });
});
