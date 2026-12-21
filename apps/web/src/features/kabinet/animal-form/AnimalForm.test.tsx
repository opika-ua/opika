import type { AgeEstimateInput, KabinetAnimalView } from "@opika/contracts";
import { ANIMAL_DESCRIPTION_MAX_CHARACTERS, type CityId, type PublishGate } from "@opika/domain";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KabinetAnimalClient } from "../../../api/kabinet-browser-client";
import { typeDate } from "../../../ui/test-date-field";
import { type CompressedPhoto, compressPhoto } from "../photos/compress-photo";
import { confirmLeave } from "../shared/unsaved-changes";
import { AnimalForm, type AnimalFormEditing, type AnimalFormLocation } from "./AnimalForm";
import type { AnimalTab } from "./animal-tabs";
import type { ShelterVisibility } from "./labels";

/**
 * K3's form, behaviour only (Test logic, not looks). Every Ukrainian string
 * asserted here is Oleksii's, transcribed from his K3 file (`k3-copy-uk.md`,
 * 2026-10-17), never read from `uk.ts`, so a drift in the catalogue fails
 * here too. The API is a fake client with the browser client's shape; what
 * the server does with each call is `handlers.test.ts`'s and
 * `photos.test.ts`'s.
 *
 * Photo keys here are root-relative paths: vitest runs `next/image` with its
 * default loader, not the app's `loaderFile` that turns an `animals/` key
 * into its CDN address.
 */

const NOW = new Date("2026-10-17T09:00:00.000Z");
const ID = "a1000000-0000-4000-8000-000000000001" as KabinetAnimalView["id"];
const PHOTO = { storageKey: "/photos/1.jpg", width: 1600, height: 2000, alt: null };
const BROVARY = "c0000000-0000-4000-8000-0000000000b1" as CityId;
const unknown = { source: "shelter_declared", state: "unknown", declaredAt: NOW } as const;

const draft = (overrides: Partial<KabinetAnimalView> = {}): KabinetAnimalView =>
  ({
    id: ID,
    name: "Ластівка",
    species: "dog",
    sex: "unknown",
    size: null,
    coatLength: null,
    age: null,
    description: null,
    photos: [],
    temperament: [],
    colour: null,
    medicalNotes: null,
    vaccination: unknown,
    spayNeuter: unknown,
    documentReadiness: { kind: "unknown" },
    listing: { kind: "draft" },
    publicLocation: null,
    location: { kind: "shelter_city" },
    createdAt: NOW,
    lastUpdatedAt: NOW,
    version: 0,
    ...overrides,
  }) as KabinetAnimalView;

const complete = {
  sex: "male",
  size: "medium",
  age: { kind: "declared_bucket", bucket: "young", declaredAt: new Date("2026-09-01T00:00:00Z") },
  description: { uk: "Спокійна, любить гуляти.", en: null },
} as const;

const published = (overrides: Partial<KabinetAnimalView> = {}) =>
  draft({
    ...complete,
    photos: [PHOTO],
    listing: { kind: "published", publishedAt: NOW, confirmedAt: NOW, undoable: null },
    ...overrides,
  } as Partial<KabinetAnimalView>);

const apiError = (code: string, data?: unknown) => Object.assign(new Error(code), { code, data });

type Fn = ReturnType<typeof vi.fn>;
type FakeClient = KabinetAnimalClient & {
  calls: {
    createDraft: Fn;
    update: Fn;
    transition: Fn;
    byId: Fn;
    add: Fn;
    reorder: Fn;
    remove: Fn;
  };
};

/** The age the server stores for an input, as `ageOfInput` does (dates at UTC midnight). */
const storedAgeOf = (age: AgeEstimateInput): KabinetAnimalView["age"] => {
  switch (age.kind) {
    case "birth_date":
      return { kind: "birth_date", date: new Date(`${age.date}T00:00:00Z`), precision: "day" };
    case "declared_bucket":
      return {
        kind: "declared_bucket",
        bucket: age.bucket,
        declaredAt: new Date(`${age.asOf}T00:00:00Z`),
      };
    case "declared_range":
      return {
        kind: "declared_range",
        range: age.range,
        declaredAt: new Date(`${age.asOf}T00:00:00Z`),
      };
  }
};

function fakeClient(start: KabinetAnimalView | null): FakeClient {
  let current = start;
  const createDraft = vi.fn(async (input: { name: string; species: "dog" | "cat" }) => {
    current = draft({ name: input.name, species: input.species });
    return current;
  });
  const update = vi.fn(
    async (input: { patch: Record<string, unknown>; expectedVersion: number }) => {
      if (current === null) throw new Error("no animal");
      const { patch } = input;
      current = {
        ...current,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.species !== undefined ? { species: patch.species } : {}),
        ...(patch.sex !== undefined ? { sex: patch.sex } : {}),
        ...(patch.size !== undefined ? { size: patch.size } : {}),
        ...(patch.coatLength !== undefined ? { coatLength: patch.coatLength } : {}),
        ...(patch.temperament !== undefined ? { temperament: patch.temperament } : {}),
        ...(patch.colour !== undefined ? { colour: patch.colour } : {}),
        ...(patch.medicalNotes !== undefined ? { medicalNotes: patch.medicalNotes } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.location !== undefined ? { location: patch.location } : {}),
        ...(patch.age !== undefined ? { age: storedAgeOf(patch.age as AgeEstimateInput) } : {}),
        version: current.version + 1,
      } as KabinetAnimalView;
      return current;
    },
  );
  const transition = vi.fn(async () => {
    if (current === null) throw new Error("no animal");
    current = {
      ...current,
      listing: { kind: "published", publishedAt: NOW, confirmedAt: NOW, undoable: null },
    } as KabinetAnimalView;
    return current;
  });
  const byId = vi.fn(async () => current);
  const add = vi.fn(
    async (
      _input: { file: File },
      options?: { context?: { onUploadProgress?: (p: { sent: number; total: number }) => void } },
    ) => {
      options?.context?.onUploadProgress?.({ sent: 655_360, total: 1_048_576 });
      if (current === null) throw new Error("no animal");
      current = {
        ...current,
        photos: [
          ...current.photos,
          { ...PHOTO, storageKey: `/photos/${current.photos.length + 2}.jpg` },
        ],
      } as KabinetAnimalView;
      return current;
    },
  );
  const reorder = vi.fn(async (input: { nextPhotoKeys: string[] }) => {
    if (current === null) throw new Error("no animal");
    const byKey = new Map(current.photos.map((photo) => [photo.storageKey, photo]));
    current = {
      ...current,
      photos: input.nextPhotoKeys.map((key) => byKey.get(key)),
    } as KabinetAnimalView;
    return current;
  });
  const remove = vi.fn(async (input: { storageKey: string }) => {
    if (current === null) throw new Error("no animal");
    current = {
      ...current,
      photos: current.photos.filter((photo) => photo.storageKey !== input.storageKey),
    } as KabinetAnimalView;
    return current;
  });
  // «Де зараз тварина»'s place search: one settlement, as `shelter.cities.search` answers.
  const search = vi.fn(async () => ({
    kind: "results" as const,
    places: [
      {
        id: BROVARY,
        kind: "city",
        slug: "brovary",
        nameScope: "unique_in_region",
        name: "Бровари",
        district: "Броварський район",
        hromada: null,
        region: { id: "814661e1-67de-532e-a38e-2216d8b521ff", ukShort: "Київська обл." },
      },
    ],
  }));
  const client = {
    shelter: {
      animals: { createDraft, update, transition, byId },
      photos: { add, reorder, remove },
      cities: { search },
    },
  } as unknown as FakeClient;
  client.calls = { createDraft, update, transition, byId, add, reorder, remove };
  return client;
}

const OPEN: AnimalFormEditing = { kind: "open" };
const okJpeg = async (): Promise<CompressedPhoto> => ({
  kind: "ok",
  file: new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }),
  width: 1600,
  height: 2000,
});

function renderForm(
  view: KabinetAnimalView | null,
  options: {
    editing?: AnimalFormEditing;
    viewer?: "admin" | "support";
    shelterVisibility?: ShelterVisibility;
    compress?: (file: File) => Promise<CompressedPhoto>;
    client?: FakeClient;
    clock?: () => Date;
    initialTab?: AnimalTab;
    /** False to keep the tabs as they are, with only the selected panel showing. */
    reveal?: boolean;
    publishGate?: PublishGate;
    location?: AnimalFormLocation;
  } = {},
) {
  const client = options.client ?? fakeClient(view);
  render(
    <AnimalForm
      initialView={view}
      editing={options.editing ?? OPEN}
      viewer={options.viewer ?? "admin"}
      shelterVisibility={options.shelterVisibility ?? "visible"}
      back={{ href: "/kabinet/prytulok", label: "← Притулок" }}
      client={client}
      clock={options.clock ?? (() => NOW)}
      compress={options.compress ?? okJpeg}
      {...(options.initialTab === undefined ? {} : { initialTab: options.initialTab })}
      {...(options.publishGate === undefined ? {} : { publishGate: options.publishGate })}
      {...(options.location === undefined ? {} : { location: options.location })}
    />,
  );
  // Every panel stays mounted under the tabs. Most tests here are about one field or one save, not
  // about which tab shows, so they see all panels; `animal-tabs.test.tsx` runs the real tabs.
  if (options.reveal !== false) {
    for (const panel of document.querySelectorAll('[role="tabpanel"]')) {
      panel.removeAttribute("hidden");
    }
  }
  return client;
}

/** The polite status line under the form (the last one; the photo section has its own). */
const formStatus = () => {
  const statuses = screen.getAllByRole("status");
  const last = statuses[statuses.length - 1];
  if (last === undefined) throw new Error("no status line");
  return last;
};

/**
 * A refusal a person asked for (a save or publish pressed) is written twice: under its field and
 * in the error summary that takes focus. The wording is the same string; this finds both.
 */
const expectRefusedInlineAndInSummary = (text: string | RegExp) => {
  const found = screen.getAllByText(text);
  expect(
    found.some((element) => element.id.endsWith("-error")),
    "under its field",
  ).toBe(true);
  expect(
    found.some((element) => element.closest('[role="alert"]') !== null),
    "in the error summary",
  ).toBe(true);
};

/** A listed card's save button, there only while it has unsaved edits (R4, redesign §5). */
const SAVE_CHANGES = "Зберегти зміни";

/**
 * A draft's autosave refused for a field (R4): the problem under its field, no summary pulling
 * focus, and the footer counting the fields to check, with «Показати».
 */
const expectRefusedByAutosave = async (text: string | RegExp) => {
  const found = await screen.findAllByText(text);
  expect(found.some((element) => element.id.endsWith("-error"))).toBe(true);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(draftStatus().textContent).toBe("Перевірте 1 поле");
  expect(screen.getByRole("button", { name: "Показати" })).toBeTruthy();
};

/**
 * A draft has no save button (R4): it saves itself when a field is left (T6), which is what a
 * person does to save it. Leaves the focused field, or the name when focus is outside the form.
 */
const leaveFieldNow = () => {
  const active = document.activeElement;
  fireEvent.blur(
    active instanceof HTMLElement && active.closest("form") !== null
      ? active
      : screen.getByLabelText("Імʼя"),
  );
};
const leaveField = () =>
  act(async () => {
    leaveFieldNow();
  });

/** The draft footer's autosave status: the first polite status line in the bar. */
const draftStatus = () => {
  const bar = screen.getByRole("button", { name: "Опублікувати" }).closest("[data-bottom-bar]");
  if (bar === null) throw new Error("no draft footer");
  const [line] = within(bar as HTMLElement).getAllByRole("status");
  if (line === undefined) throw new Error("no draft status line");
  return line;
};
const MISSING_ITEMS_ALL = [
  "Стать (Основне)",
  "Розмір (Основне)",
  "Вік (Основне)",
  "Опис (Про тварину)",
  "Фото (Фото)",
];

/** The links of the missing-items panel in «Публікація», as written. */
const missingItems = () =>
  within(screen.getByRole("navigation", { name: /Щоб опублікувати, ще потрібно/ }))
    .getAllByRole("link")
    .map((link) => link.textContent);
const PUBLISH_DONE = "Опубліковано. Тепер картку бачать ті, хто шукає тварину.";
// His final text for a shelter that hasn't passed verification (round 2b, answer 3).
const PUBLISHED_NOT_SHOWN =
  "Опубліковано. Ті, хто шукає тварину, побачать картку, щойно притулок пройде перевірку.";
// A paused or suspended shelter has passed verification, so the line above is
// false there: his status word «Опубліковано» and his `listed.notShownNow`,
// each transcribed from his K3 file (K3-T15).
const PUBLISHED_HIDDEN = "Опубліковано. Цю картку зараз ніхто не бачить.";
const NOT_SHOWN_NOW = "Цю картку зараз ніхто не бачить.";
const NOT_VISIBLE_KINDS = [
  ["not yet verified (pending, under review, rejected)", "awaiting_verification"],
  ["paused or suspended", "hidden"],
] as const satisfies readonly (readonly [string, ShelterVisibility])[];
const WRITE_GRANTS = [["open writes", { kind: "open" }]] as const satisfies readonly (readonly [
  string,
  AnimalFormEditing,
])[];
const LAST_PHOTO_KEPT_NOT_SHOWN =
  "Картка опублікована, тож одне фото має лишитися – навіть поки її ще не бачать.";

beforeEach(() => {
  window.history.replaceState(null, "", "/kabinet/tvaryny/nova");
});
afterEach(() => {
  vi.useRealTimers();
});

describe("size hints follow the species", () => {
  const sizeGroup = () => screen.getByRole("group", { name: /^Розмір/ });
  const species = (name: "Собака" | "Кіт") =>
    within(screen.getByRole("group", { name: "Вид" })).getByLabelText(name);

  it("shows labels only until a species is chosen, then the kilograms of that species, live", async () => {
    const user = userEvent.setup();
    renderForm(null);
    expect(within(sizeGroup()).queryByText(/кг/)).toBeNull();
    await user.click(species("Кіт"));
    for (const hint of ["до 3 кг", "3–5 кг", "від 5 кг"])
      expect(within(sizeGroup()).getByText(hint)).toBeTruthy();
    await user.click(species("Собака"));
    for (const hint of ["до 10 кг", "10–25 кг", "від 25 кг"])
      expect(within(sizeGroup()).getByText(hint)).toBeTruthy();
    expect(within(sizeGroup()).queryByText("до 3 кг")).toBeNull();
  });

  it("an existing cat opens with the cat kilograms", () => {
    renderForm(draft({ species: "cat" }));
    expect(within(sizeGroup()).getByText("3–5 кг")).toBeTruthy();
  });
});

describe("/nova: a name and a species make a draft (K-Q5)", () => {
  it("says what a draft needs, with no save button, and why «Опублікувати» is disabled", () => {
    renderForm(null);
    expect(screen.getByRole("heading", { level: 1, name: "Нова тварина" })).toBeTruthy();
    // The footer's autosave status says what makes a draft (R4); the photos panel says it too.
    expect(draftStatus().textContent).toBe("Щоб зберегти чернетку, потрібні імʼя та вид.");
    expect(screen.queryByRole("button", { name: /Зберегти/ })).toBeNull();
    const publish = screen.getByRole("button", { name: "Опублікувати" });
    expect(publish.getAttribute("aria-disabled")).toBe("true");
    // Written beside the button and named as its description (KAB:93: no tooltip).
    expect(publish.getAttribute("aria-describedby")).toBe("publish-reason");
    expect(document.getElementById("publish-reason")?.textContent).toBe(
      "Щоб опублікувати, ще потрібно: стать, розмір, вік, опис і фото.",
    );
    // «Публікація» still lists each gap as a link to its field.
    expect(missingItems()).toEqual(MISSING_ITEMS_ALL);
  });

  it("leaving a field with a name and a species creates the draft and takes its address", async () => {
    const user = userEvent.setup();
    const client = renderForm(null);
    await user.type(screen.getByLabelText("Імʼя"), "Ластівка");
    await user.click(within(screen.getByRole("group", { name: "Вид" })).getByLabelText("Собака"));
    await leaveField();
    expect(client.calls.createDraft).toHaveBeenCalledWith({ name: "Ластівка", species: "dog" });
    expect(await screen.findByRole("heading", { level: 1, name: "Ластівка" })).toBeTruthy();
    expect(window.location.pathname).toBe(`/kabinet/tvaryny/${ID}`);
    // The bar says when it was saved; «Публікація» says who can see it.
    expect(draftStatus().textContent).toBe("Чернетку збережено о 12:00");
    expect(screen.getByText("Ті, хто шукає тварину, цю чернетку не бачать.")).toBeTruthy();
    expect(screen.getByText("Чернетка")).toBeTruthy();
    expect(screen.getByText("Створено сьогодні · ще не в галереї")).toBeTruthy();
    // The draft exists now, so its photos can be added.
    expect(screen.getByRole("button", { name: /^Додати фото/ })).toBeTruthy();
  });

  it("before the draft exists there is no photo section to add to", () => {
    renderForm(null);
    expect(screen.queryByRole("button", { name: /^Додати фото/ })).toBeNull();
  });

  it("the sex starts on «Не записано» (D2), and nothing else is chosen for the person", () => {
    renderForm(null);
    const sex = within(screen.getByRole("group", { name: /^Стать/ }));
    expect((sex.getByLabelText("Не записано") as HTMLInputElement).checked).toBe(true);
    for (const group of ["Вид", "Розмір", "Вік на ту дату"]) {
      const radios = within(
        screen.getByRole("group", { name: new RegExp(`^${group}`) }),
      ).getAllByRole("radio");
      expect(
        radios.some((radio) => (radio as HTMLInputElement).checked),
        group,
      ).toBe(false);
    }
  });

  it("without a species, leaving a field creates nothing, and the footer says what is needed", async () => {
    const user = userEvent.setup();
    const client = renderForm(null);
    await user.type(screen.getByLabelText("Імʼя"), "Ластівка");
    await leaveField();
    expect(client.calls.createDraft).not.toHaveBeenCalled();
    expect(draftStatus().textContent).toBe("Щоб зберегти чернетку, потрібні імʼя та вид.");
  });

  it("without a name, leaving the name field says so under it and creates nothing", async () => {
    const user = userEvent.setup();
    const client = renderForm(null);
    await user.click(within(screen.getByRole("group", { name: "Вид" })).getByLabelText("Кіт"));
    await user.click(screen.getByLabelText("Імʼя"));
    await user.tab();
    expect(screen.getByText("Щоб зберегти чернетку, потрібне імʼя.").id).toBe("animal-name-error");
    expect(client.calls.createDraft).not.toHaveBeenCalled();
    expect(draftStatus().textContent).toBe("Щоб зберегти чернетку, потрібні імʼя та вид.");
  });

  it("refuses a name with braces, inline, once the field is left", async () => {
    const user = userEvent.setup();
    renderForm(null);
    await user.type(screen.getByLabelText("Імʼя"), "Бу{{}");
    await user.tab();
    expect(screen.getByText("В імені не може бути фігурних дужок.")).toBeTruthy();
  });

  it("refuses a name over 60 characters once the field is left", () => {
    renderForm(null);
    const name = screen.getByLabelText("Імʼя");
    fireEvent.change(name, { target: { value: "Л".repeat(61) } });
    fireEvent.blur(name);
    expect(screen.getByText("Імʼя довше за 60 символів.")).toBeTruthy();
  });
});

describe("a draft saves itself (T6)", () => {
  it("10 seconds after the last change, each change restarting the wait, sending only what changed", async () => {
    vi.useFakeTimers();
    const client = renderForm(draft());
    fireEvent.click(within(screen.getByRole("group", { name: /^Розмір/ })).getByLabelText(/Малий/));
    await act(async () => {
      vi.advanceTimersByTime(6_000);
    });
    fireEvent.click(
      within(screen.getByRole("group", { name: /^Стать/ })).getByLabelText("Дівчинка"),
    );
    await act(async () => {
      vi.advanceTimersByTime(9_999);
    });
    expect(client.calls.update).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(client.calls.update).toHaveBeenCalledTimes(1);
    expect(client.calls.update.mock.calls[0]?.[0]).toEqual({
      animalId: ID,
      expectedVersion: 0,
      patch: { sex: "female", size: "small" },
    });
  });

  it("when a field is left, at once", async () => {
    const client = renderForm(draft());
    const description = screen.getByLabelText(/^Опис/);
    fireEvent.change(description, { target: { value: "Лагідна." } });
    await act(async () => {
      fireEvent.blur(description);
    });
    expect(client.calls.update).toHaveBeenCalledWith({
      animalId: ID,
      expectedVersion: 0,
      patch: { description: { uk: "Лагідна.", en: null } },
    });
  });

  it("leaving a field that changed nothing sends nothing", async () => {
    const client = renderForm(draft());
    await leaveField();
    expect(client.calls.update).not.toHaveBeenCalled();
  });

  it("emptying a draft's description clears it (null), which only a draft accepts", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft({ description: { uk: "Було.", en: null } }));
    await user.clear(screen.getByLabelText(/^Опис/));
    await leaveField();
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({ patch: { description: null } });
  });

  it("a conflict stops the autosave and offers the current version", async () => {
    const user = userEvent.setup();
    const client = fakeClient(draft());
    client.calls.update.mockRejectedValueOnce(apiError("CONFLICT"));
    renderForm(draft(), { client });
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } });
    await leaveField();
    expect(
      await screen.findByText(
        "Хтось змінив цю картку після того, як ви її відкрили. Ваші останні зміни не збережено. Ось поточна версія – внесіть їх ще раз.",
      ),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Показати поточну версію" }));
    expect(client.calls.byId).toHaveBeenCalledWith({ animalId: ID });
    expect((screen.getByLabelText(/^Опис/) as HTMLTextAreaElement).value).toBe("");
  });

  it("a lost connection keeps what was typed, says so, and retries on request", async () => {
    const user = userEvent.setup();
    const client = fakeClient(draft());
    client.calls.update.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderForm(draft(), { client });
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } });
    await leaveField();
    expect(
      await screen.findByText(
        "Чернетку не збережено. Перевірте зʼєднання – усе, що ви ввели, лишається тут.",
      ),
    ).toBeTruthy();
    expect((screen.getByLabelText(/^Опис/) as HTMLTextAreaElement).value).toBe("Лагідна.");
    await user.click(screen.getByRole("button", { name: "Спробувати ще раз" }));
    expect(client.calls.update).toHaveBeenCalledTimes(2);
    expect(await screen.findByText(/Чернетку збережено о 12:00/)).toBeTruthy();
  });

  it("a showing of the current version that fails to load says so", async () => {
    const user = userEvent.setup();
    const client = fakeClient(draft());
    client.calls.update.mockRejectedValueOnce(apiError("CONFLICT"));
    client.calls.byId.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderForm(draft(), { client });
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } });
    await leaveField();
    await user.click(await screen.findByRole("button", { name: "Показати поточну версію" }));
    expect(
      await screen.findByText("Картка не завантажилась. Перевірте зʼєднання і спробуйте ще раз."),
    ).toBeTruthy();
  });

  it("a registry-confirmed fact refused by the server says it can't be changed here", async () => {
    const client = fakeClient(draft());
    client.calls.update.mockRejectedValueOnce(apiError("REGISTRY_CONFIRMED"));
    renderForm(draft(), { client });
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } });
    await leaveField();
    expect(
      await screen.findByText("Це підтверджено державним реєстром тварин, тут змінити не можна."),
    ).toBeTruthy();
  });

  it("the age line quotes the card's own text once a range is chosen", async () => {
    const user = userEvent.setup();
    renderForm(draft());
    await user.click(
      within(screen.getByRole("group", { name: "Вік на ту дату" })).getByLabelText("3–4 роки"),
    );
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «3–4 роки».")).toBeTruthy();
  });

  // AW-F5. The age words are his Q9 copy (#125), transcribed from his answer,
  // never from `uk.cardMeta`: female «малючка» / «молода»; male, and an
  // unrecorded sex, «малюк» / «молодий».
  it("the age line follows the form's sex, as the card does (Q9)", async () => {
    const user = userEvent.setup();
    // A stored bucket keeps its word (Q5), so the word still agrees with the sex.
    renderForm(
      draft({
        age: {
          kind: "declared_bucket",
          bucket: "young",
          declaredAt: new Date("2026-10-17T00:00:00Z"),
        },
      } as Partial<KabinetAnimalView>),
    );
    const sex = within(screen.getByRole("group", { name: /^Стать/ }));
    // «Не записано», where the form starts: today's word.
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «молодий».")).toBeTruthy();
    await user.click(sex.getByLabelText("Дівчинка"));
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «молода».")).toBeTruthy();
    expect(screen.queryByText("Ті, хто шукає тварину, побачать: «молодий».")).toBeNull();
    await user.click(sex.getByLabelText("Хлопчик"));
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «молодий».")).toBeTruthy();
    expect(screen.queryByText("Ті, хто шукає тварину, побачать: «молода».")).toBeNull();
    // A birth date reaches the same words: under a year old, a girl.
    await user.click(sex.getByLabelText("Дівчинка"));
    await user.click(
      within(screen.getByRole("group", { name: "Що відомо про вік" })).getByRole("radio", {
        name: /Відома дата народження/,
      }),
    );
    await typeDate(user, document.body, "Дата народження", "2026-03-01");
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «малючка».")).toBeTruthy();
    await user.click(sex.getByLabelText("Не записано"));
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «малюк».")).toBeTruthy();
  });

  it("«Тепер на картці» names the saved card's word: the saved sex, until a change is saved", async () => {
    const user = userEvent.setup();
    const outgrown = published({
      sex: "female",
      age: {
        kind: "declared_bucket",
        bucket: "baby",
        declaredAt: new Date("2024-09-01T00:00:00Z"),
      },
    } as Partial<KabinetAnimalView>);
    renderForm(outgrown);
    const onCard = (word: string) =>
      `Вік указано станом на 1 вересня 2024 р. Тепер на картці – «${word}». Якщо тварина вже старша, оновіть вік.`;
    expect(screen.getByText(onCard("молода"))).toBeTruthy();
    await user.click(
      within(screen.getByRole("group", { name: /^Стать/ })).getByLabelText("Хлопчик"),
    );
    // The form's line says what people will see once saved; the card hasn't changed yet.
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «молодий».")).toBeTruthy();
    expect(screen.getByText(onCard("молода"))).toBeTruthy();
    await user.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    expect(await screen.findByText(onCard("молодий"))).toBeTruthy();
    expect(screen.queryByText(onCard("молода"))).toBeNull();
  });

  it("an «as of» date after today in Kyiv is refused inline and not sent; a past one is", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    await user.click(
      within(screen.getByRole("group", { name: "Вік на ту дату" })).getByLabelText("3–4 роки"),
    );
    await typeDate(user, document.body, "Станом на", "2026-10-18");
    await leaveField();
    await expectRefusedByAutosave("Дата «Станом на» не може бути в майбутньому.");
    // Leaving the range's radio may autosave today's date; tomorrow's is never sent.
    expect(JSON.stringify(client.calls.update.mock.calls)).not.toContain("2026-10-18");
    await typeDate(user, document.body, "Станом на", "2026-09-01");
    await leaveField();
    expect(client.calls.update.mock.calls.at(-1)?.[0]).toMatchObject({
      patch: { age: { kind: "declared_range", range: "3_4", asOf: "2026-09-01" } },
    });
  });

  it("a birth date after today, or more than 30 years back, is refused inline and not sent", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    await user.click(
      within(screen.getByRole("group", { name: "Що відомо про вік" })).getByRole("radio", {
        name: /Відома дата народження/,
      }),
    );
    await typeDate(user, document.body, "Дата народження", "2026-10-18");
    await leaveField();
    await expectRefusedByAutosave("Дата народження не може бути в майбутньому.");
    await typeDate(user, document.body, "Дата народження", "1996-10-16");
    await expectRefusedByAutosave("Ця дата надто давня – понад 30 років тому.");
    expect(client.calls.update).not.toHaveBeenCalled();
    // Exactly thirty years back is allowed, and saves as the birth date chosen.
    await typeDate(user, document.body, "Дата народження", "1996-10-17");
    await leaveField();
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({
      patch: { age: { kind: "birth_date", date: "1996-10-17" } },
    });
  });

  it("an unfinished birth date, or 30 February, is refused inline, not sent, and «Показати» goes to it", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    await user.click(
      within(screen.getByRole("group", { name: "Що відомо про вік" })).getByRole("radio", {
        name: /Відома дата народження/,
      }),
    );
    const birth = within(screen.getByRole("group", { name: "Дата народження" }));
    await user.type(birth.getByRole("textbox", { name: "День" }), "30");
    await user.selectOptions(birth.getByRole("combobox", { name: "Місяць" }), "лютого");
    // Still typing: moving between the parts shows nothing yet.
    expect(screen.queryByText("Вкажіть повну дату: день, місяць і рік.")).toBeNull();
    await leaveField();
    await expectRefusedByAutosave("Вкажіть повну дату: день, місяць і рік.");
    await user.type(birth.getByRole("textbox", { name: "Рік" }), "2024");
    await expectRefusedByAutosave("Такої дати в календарі немає.");
    expect(client.calls.update).not.toHaveBeenCalled();
    // The footer's «Показати» lands on the date's first part.
    await user.click(screen.getByRole("button", { name: "Показати" }));
    expect(document.activeElement).toBe(birth.getByRole("textbox", { name: "День" }));
  });

  it("leaving a half-typed date shows its problem under the field once focus leaves the group", async () => {
    const user = userEvent.setup();
    renderForm(draft());
    const asOf = within(screen.getByRole("group", { name: "Станом на" }));
    await user.clear(asOf.getByRole("textbox", { name: "Рік" }));
    await user.type(asOf.getByRole("textbox", { name: "Рік" }), "20");
    await user.click(asOf.getByRole("textbox", { name: "День" }));
    expect(screen.queryByText("Вкажіть повну дату: день, місяць і рік.")).toBeNull();
    await user.click(screen.getByLabelText("Імʼя"));
    expect(screen.getByText("Вкажіть повну дату: день, місяць і рік.")).toBeTruthy();
  });

  it("the server's own date refusal (its clock decides) lands on the date field", async () => {
    const user = userEvent.setup();
    const client = fakeClient(draft());
    client.calls.update.mockRejectedValueOnce(
      apiError("AGE_DATE_OUT_OF_RANGE", { problem: "too_old" }),
    );
    renderForm(draft(), { client });
    await user.click(
      within(screen.getByRole("group", { name: "Вік на ту дату" })).getByLabelText("5–7 років"),
    );
    await leaveField();
    // The refusal may come from the autosave the radio's blur starts, which must not pull
    // focus to a summary: it lands under the field either way.
    expect(await screen.findByText("Ця дата надто давня – понад 30 років тому.")).toBeTruthy();
  });

  it("an old bucket the animal may have outgrown asks for a new age", () => {
    renderForm(
      draft({
        age: {
          kind: "declared_bucket",
          bucket: "baby",
          declaredAt: new Date("2024-09-01T00:00:00Z"),
        },
      } as Partial<KabinetAnimalView>),
    );
    expect(
      // One full stop after «р.», not two.
      screen.getByText(
        "Вік указано станом на 1 вересня 2024 р. Тепер на картці – «молодий». Якщо тварина вже старша, оновіть вік.",
      ),
    ).toBeTruthy();
  });

  it("counts the description as a reader does, and names the excess past 1,500", () => {
    renderForm(draft());
    const description = screen.getByLabelText(/^Опис/);
    fireEvent.change(description, { target: { value: "👍🏽".repeat(3) } });
    expect(screen.getByText(/^3 з 1\s?500 символів$/)).toBeTruthy();
    fireEvent.change(description, { target: { value: "а".repeat(1_502) } });
    expect(screen.getByText("Зайвих символів: 2")).toBeTruthy();
    fireEvent.blur(description);
    // Left but not yet tried: under the field only, no summary.
    expect(screen.getByText(/^Опис довший за 1\s?500 символів\.$/).id).toBe(
      "animal-description-error",
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a registry-confirmed vaccination is read-only, with the state register named", () => {
    renderForm(
      draft({
        vaccination: {
          source: "registry",
          state: "confirmed",
          registryRef: "UA-1",
          verifiedAt: NOW,
        },
      } as Partial<KabinetAnimalView>),
    );
    expect(
      screen.getByText("Підтверджено державним реєстром тварин. Тут цей рядок змінити не можна."),
    ).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Комплексне щеплення" })).toBeNull();
    expect(screen.getByRole("group", { name: "Стерилізація" })).toBeTruthy();
  });
});

/**
 * One rule for a draft and a listed card alike (Oleksii, 2026-10-19,
 * verbatim): "warn while there are unsaved edits or a save pending or
 * queued ... 'Unsaved' includes text typed into a field that hasn't been
 * blurred or saved yet. Don't warn when everything is saved." And, on his
 * correction to the line itself: "Hide «Чернетку збережено о …» while
 * there are unsaved edits, the same as listed cards" — so a failed save
 * (the view never changed) leaves both the warning and the hidden line
 * exactly where an unsaved edit already leaves them, with no separate
 * "undo on failure" branch. Every save below is a controlled promise, so
 * the test - never a sleep - decides exactly when it settles.
 */
describe("the unsaved-work warning and the saved-time line", () => {
  const FAILURE = "Чернетку не збережено. Перевірте зʼєднання – усе, що ви ввели, лишається тут.";
  // Kyiv is UTC+3 in October (before the last-Sunday-of-October change):
  // NOW ("2026-10-17T09:00:00.000Z") reads 12:00, and 15 minutes later reads
  // 12:15 - transcribed by hand, never computed with the code's own `timeOf`
  // (a test may not compare output against the same constant the code
  // renders).
  const FIRST_TIME = "12:00";
  const SECOND_TIME = "12:15";
  const SECOND_NOW = new Date(NOW.getTime() + 15 * 60_000);

  /** Dispatches `beforeunload` on `window` and reports what the listener, if any, did to it. */
  const dispatchUnload = (): { prevented: boolean; returnValue: unknown } => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return {
      prevented: event.defaultPrevented,
      returnValue: (event as unknown as { returnValue: unknown }).returnValue,
    };
  };

  /** The next `update` call hangs until the test calls the returned function. */
  const deferredUpdate = (client: FakeClient) => {
    let release: (view: KabinetAnimalView) => void = () => {};
    client.calls.update.mockImplementationOnce(
      () =>
        new Promise<KabinetAnimalView>((resolve) => {
          release = resolve;
        }),
    );
    return (view: KabinetAnimalView) => release(view);
  };

  const CASES = [
    {
      name: "a draft",
      view: () => draft(),
      // No save button on a draft (R4): leaving the field saves it, and a failure offers a retry.
      save: () => leaveFieldNow(),
      savedLineText: (time: string) => `Чернетку збережено о ${time}`,
      failureText: FAILURE,
      retryLabel: "Спробувати ще раз",
    },
    {
      name: "a listed card",
      view: () => published(),
      save: () => fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES })),
      savedLineText: (time: string) => `Збережено о ${time}`,
      // A saved card's failure is the pill's short line, repeated under the tabs.
      failureText: "Не вдалося зберегти",
      retryLabel: "Спробувати ще раз",
    },
  ] as const;

  it("after a save, a published card offers «Переглянути» (its public page, a new tab); a draft does not", async () => {
    const listed = published();
    const client = fakeClient(listed);
    renderForm(listed, { client, clock: () => NOW });
    expect(screen.queryByRole("link", { name: /^Переглянути/ })).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } });
    client.calls.update.mockResolvedValueOnce({
      ...listed,
      description: { uk: "Лагідна.", en: null },
    } as KabinetAnimalView);
    fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    const link = await screen.findByRole("link", { name: /^Переглянути/ });
    expect(link.getAttribute("href")).toBe(`/tvaryny/${listed.id}`);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link.textContent).toContain("(відкриється в новій вкладці)");
  });

  it("a saved draft has no «Переглянути» link (it is not public)", async () => {
    const card = draft();
    const client = fakeClient(card);
    renderForm(card, { client, clock: () => NOW });
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } });
    client.calls.update.mockResolvedValueOnce({
      ...card,
      description: { uk: "Лагідна.", en: null },
    } as KabinetAnimalView);
    leaveFieldNow();
    await screen.findByText(/^Чернетку збережено о /);
    expect(screen.queryByRole("link", { name: /^Переглянути/ })).toBeNull();
  });

  it.each(CASES)(
    "$name: typing (unblurred) hides the line and warns; settling shows it with the new time and clears the warning; a failed save re-hides it and re-warns",
    async ({ view, save, savedLineText, failureText, retryLabel }) => {
      let now = NOW;
      const client = fakeClient(view());
      renderForm(view(), { client, clock: () => now });

      // Nothing typed, nothing saved yet: no warning, no line.
      expect(dispatchUnload().prevented).toBe(false);
      expect(screen.queryByText(savedLineText(FIRST_TIME))).toBeNull();

      // Typing without leaving the field: `dirty` alone turns the warning
      // on, before any save is even attempted.
      fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } });
      expect(dispatchUnload().prevented).toBe(true);
      expect(screen.queryByText(savedLineText(FIRST_TIME))).toBeNull();

      const release1 = deferredUpdate(client);
      save();
      expect(dispatchUnload().prevented).toBe(true); // still pending
      expect(screen.queryByText(savedLineText(FIRST_TIME))).toBeNull();

      await act(async () =>
        release1({ ...view(), description: { uk: "Лагідна.", en: null } } as KabinetAnimalView),
      );
      await screen.findAllByText(savedLineText(FIRST_TIME));
      expect(dispatchUnload()).toEqual({ prevented: false, returnValue: undefined });

      // Type again: `save.kind` is still "saved" from the last success, but
      // the new, unblurred edit alone must hide the line and re-warn -
      // "saved" is no longer true of the form's current content.
      fireEvent.change(screen.getByLabelText(/^Опис/), {
        target: { value: "Лагідна, грається." },
      });
      expect(screen.queryByText(savedLineText(FIRST_TIME))).toBeNull();
      expect(dispatchUnload().prevented).toBe(true);

      // Now let this save fail: the edits are still unsaved (the view the
      // patch was computed against never changed), so the line stays
      // hidden and the warning stays on.
      client.calls.update.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      save();
      await screen.findAllByText(failureText);
      expect(screen.queryByText(savedLineText(FIRST_TIME))).toBeNull();
      expect(dispatchUnload().prevented).toBe(true);

      // A successful retry, 15 minutes later: idle and fully saved again -
      // no warning, and the line names *this* save's own time, not the
      // first one's.
      now = SECOND_NOW;
      const release2 = deferredUpdate(client);
      fireEvent.click(screen.getByRole("button", { name: retryLabel }));
      await act(async () =>
        release2({
          ...view(),
          description: { uk: "Лагідна, грається.", en: null },
        } as KabinetAnimalView),
      );
      await screen.findAllByText(savedLineText(SECOND_TIME));
      expect(screen.queryByText(savedLineText(FIRST_TIME))).toBeNull();
      expect(dispatchUnload()).toEqual({ prevented: false, returnValue: undefined });
    },
  );

  /**
   * Blocker 1 (2026-10-19 review of UW-B2): `window.location.assign` fires
   * `beforeunload` synchronously, in a real browser, before React ever gets
   * a chance to re-render and run the effect that would otherwise remove
   * the listener - so the probe has to check at that exact instant, inside
   * the `assign` call itself, not after. (happy-dom's own `assign` doesn't
   * fire `beforeunload` or stop the test's event loop, so checking only
   * after an `await` would pass either way - on `main` included - without
   * ever exercising the race.)
   */
  it("an intentional back-link leave, after the save it triggers succeeds, never warns", async () => {
    const client = fakeClient(draft());
    renderForm(draft(), { client });
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } });

    let preventedAtNavigation: boolean | null = null;
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => {
      preventedAtNavigation = dispatchUnload().prevented;
    });

    fireEvent.click(screen.getByRole("link", { name: "← Притулок" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/kabinet/prytulok"));

    expect(preventedAtNavigation).toBe(false);
    assign.mockRestore();
  });

  /**
   * Blocker 2: on `/nova`, `dirty` used to be `creatable` (a name AND a
   * species), so anything typed before both existed gave no warning at all
   * - including a whole typed description. "Unsaved" must include any
   * value that differs from the empty starting form, name/species or not.
   */
  it.each([
    [
      "a description",
      () => fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } }),
    ],
    ["a name", () => fireEvent.change(screen.getByLabelText("Імʼя"), { target: { value: "Л" } })],
  ] as const)(
    "/nova: typing only %s, before a name and a species both exist, still warns",
    (_field, type) => {
      renderForm(null);
      type();
      expect(dispatchUnload().prevented).toBe(true);
    },
  );

  /**
   * Blocker 3: `dirty` diffs the CURRENT fields against the server's LAST
   * KNOWN view, which a save in flight hasn't changed yet - so reverting a
   * field back to that stored value, while the save for the edit it
   * replaces is still in flight, used to read as "nothing unsaved" and
   * silently drop the warning. "Pending or queued" is its own term,
   * independent of what the fields currently say (UW-T2).
   */
  it("reverting a field to its stored value keeps the warning on while that edit's save is still in flight", async () => {
    const stored = draft({ description: { uk: "Було.", en: null } } as Partial<KabinetAnimalView>);
    const client = fakeClient(stored);
    renderForm(stored, { client });
    const description = screen.getByLabelText(/^Опис/);

    fireEvent.change(description, { target: { value: "Зараз." } });
    expect(dispatchUnload().prevented).toBe(true);

    const release = deferredUpdate(client);
    leaveFieldNow();
    expect(dispatchUnload().prevented).toBe(true); // the save for "Зараз." is in flight

    // Revert to the value still on the server: `dirty` alone now reads
    // false, but the in-flight save hasn't settled.
    fireEvent.change(description, { target: { value: "Було." } });
    expect(dispatchUnload().prevented).toBe(true);

    await act(async () =>
      release(draft({ description: { uk: "Зараз.", en: null } } as Partial<KabinetAnimalView>)),
    );
    // Settled - and the revert now genuinely diverges from what the server
    // actually holds, so the warning is still correctly on, for `dirty`'s
    // own reason this time.
    expect(dispatchUnload().prevented).toBe(true);
  });

  /**
   * The first review's own recommendation on its blocker 3 (whether a
   * publish request in flight counts), taken here as a builder decision -
   * his words say nothing about this. `publish()` saves first (covered by
   * `savePending` above), then makes its own, separate `transition` call -
   * by the time that one is in flight, the save it depended on has already
   * settled, so neither `dirty` nor `savePending` is still true; only
   * `publishing` is.
   */
  it("a publish request in flight keeps the warning on, after its own save already settled", async () => {
    const ready = draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>);
    const client = fakeClient(ready);
    let releaseTransition: (view: KabinetAnimalView) => void = () => {};
    client.calls.transition.mockImplementationOnce(
      () =>
        new Promise<KabinetAnimalView>((resolve) => {
          releaseTransition = resolve;
        }),
    );
    renderForm(ready, { client });

    fireEvent.click(screen.getByRole("button", { name: "Опублікувати" }));
    await waitFor(() => expect(client.calls.transition).toHaveBeenCalled());

    expect(dispatchUnload().prevented).toBe(true); // nothing left to save, but not published yet

    await act(async () =>
      releaseTransition({
        ...ready,
        listing: { kind: "published", publishedAt: NOW, confirmedAt: NOW, undoable: null },
      } as KabinetAnimalView),
    );
    expect(dispatchUnload().prevented).toBe(false);
  });

  /**
   * UW-T7: reusing `useUnsavedChanges` for drafts (UW-T1) puts a dirty
   * draft in the same shared `dirtySections` a listed card already used -
   * so «Вийти» (the header's own sign-out, `SignOutButton`'s `confirmLeave`)
   * now asks before leaving a dirty draft too, not only a dirty listed card.
   */
  it("a dirty draft also makes «Вийти» ask before signing out", () => {
    renderForm(draft());
    expect(confirmLeave(() => true)).toBe(true); // nothing unsaved: goes ahead, never asks

    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } });
    const confirm = vi.fn(() => false);
    expect(confirmLeave(confirm)).toBe(false);
    expect(confirm).toHaveBeenCalledWith("Зміни не збережено. Все одно вийти?");
  });

  /**
   * The second review's probes, kept as tests (UW-T4, UW-T8, UW-T9): the back link's own
   * navigation is checked at the instant a real browser fires `beforeunload`, inside a spy on
   * `location.assign` (happy-dom's own `assign` fires nothing).
   */
  describe("the back link's own leave", () => {
    const backLink = () => screen.getByRole("link", { name: "← Притулок" });
    const description = () => screen.getByLabelText(/^Опис/);
    const preventedAtNavigation = () => {
      const seen: boolean[] = [];
      const assign = vi
        .spyOn(window.location, "assign")
        .mockImplementation(() => void seen.push(dispatchUnload().prevented));
      return { seen, assign };
    };
    const holdNext = (client: FakeClient, call: "update" | "transition") => {
      let release: (view: KabinetAnimalView) => void = () => {};
      client.calls[call].mockImplementationOnce(
        () =>
          new Promise<KabinetAnimalView>((resolve) => {
            release = resolve;
          }),
      );
      return (view: KabinetAnimalView) => release(view);
    };
    const savedDescription = (uk: string) =>
      draft({ description: { uk, en: null }, version: 1 } as Partial<KabinetAnimalView>);

    it("typing more while its save is in flight still warns when it navigates", async () => {
      const client = fakeClient(draft());
      const release = holdNext(client, "update");
      renderForm(draft(), { client });
      const { seen, assign } = preventedAtNavigation();
      fireEvent.change(description(), { target: { value: "Лагідна." } });
      fireEvent.click(backLink());
      fireEvent.change(description(), { target: { value: "Лагідна, грається." } });
      await act(async () => release(savedDescription("Лагідна.")));
      await waitFor(() => expect(assign).toHaveBeenCalled());
      expect(seen).toEqual([true]);
      assign.mockRestore();
    });

    it("a failed save still warns when it navigates: the edits are unsaved", async () => {
      const client = fakeClient(draft());
      renderForm(draft(), { client });
      client.calls.update.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      const { seen, assign } = preventedAtNavigation();
      fireEvent.change(description(), { target: { value: "Лагідна." } });
      fireEvent.click(backLink());
      await waitFor(() => expect(assign).toHaveBeenCalled());
      expect(seen).toEqual([true]);
      assign.mockRestore();
    });

    it("a double click saves once and never warns once everything is saved", async () => {
      const client = fakeClient(draft());
      const release = holdNext(client, "update");
      renderForm(draft(), { client });
      const { seen, assign } = preventedAtNavigation();
      fireEvent.change(description(), { target: { value: "Лагідна." } });
      fireEvent.click(backLink());
      fireEvent.click(backLink());
      await act(async () => release(savedDescription("Лагідна.")));
      await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
      expect({ seen, updates: client.calls.update.mock.calls.length }).toEqual({
        seen: [false, false],
        updates: 1,
      });
      assign.mockRestore();
    });

    it("a publish still in flight warns when it navigates", async () => {
      const ready = draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>);
      const client = fakeClient(ready);
      const release = holdNext(client, "transition");
      renderForm(ready, { client });
      fireEvent.click(screen.getByRole("button", { name: "Опублікувати" }));
      await waitFor(() => expect(client.calls.transition).toHaveBeenCalled());
      expect(dispatchUnload().prevented).toBe(true);
      const { seen, assign } = preventedAtNavigation();
      fireEvent.change(description(), { target: { value: "Спокійна, любить гуляти. Ще." } });
      fireEvent.click(backLink());
      await waitFor(() => expect(assign).toHaveBeenCalled());
      const atNavigation = seen.slice();
      await act(async () =>
        release({
          ...ready,
          listing: { kind: "published", publishedAt: NOW, confirmedAt: NOW, undoable: null },
        } as KabinetAnimalView),
      );
      expect(atNavigation).toEqual([true]);
      assign.mockRestore();
    });
  });

  it("/nova with nothing typed never warns, and typing then clearing doesn't either", () => {
    renderForm(null);
    const description = screen.getByLabelText(/^Опис/);
    expect(dispatchUnload().prevented).toBe(false);
    fireEvent.change(description, { target: { value: "а" } });
    expect(dispatchUnload().prevented).toBe(true);
    fireEvent.change(description, { target: { value: "" } });
    expect(dispatchUnload().prevented).toBe(false);
  });
});

/** Photo `n`'s «×» in its tile pill (1-based). The pill itself is `PhotoSection.test.tsx`'s. */
const removeButton = (n: number) => screen.getByRole("button", { name: `Прибрати фото ${n}` });
/** Drags photo `from` onto the slot of photo `to` (1-based) with a mouse. */
const dragPhoto = (from: number, to: number, total: number) => {
  const surface = screen
    .getByRole("group", { name: `Фото ${from} з ${total}` })
    .querySelector("[data-photo-surface]") as Element;
  const elementFromPoint = document.elementFromPoint;
  document.elementFromPoint = () => document.querySelector(`[data-photo-slot="${to - 1}"]`);
  try {
    fireEvent.pointerDown(surface, {
      button: 0,
      pointerId: 1,
      pointerType: "mouse",
      clientX: 10,
      clientY: 300,
    });
    fireEvent.pointerMove(window, {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 30,
      clientY: 330,
    });
    fireEvent.pointerMove(window, {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 60,
      clientY: 330,
    });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 60, clientY: 330 });
  } finally {
    document.elementFromPoint = elementFromPoint;
  }
};
const photos10 = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    ...PHOTO,
    storageKey: `/photos/${index + 1}.jpg`,
  }));

describe("photos", () => {
  it("an upload shows its progress, then the photo; the gap list loses «фото»", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft({ ...complete } as Partial<KabinetAnimalView>));
    expect(missingItems()).toEqual(["Фото (Фото)"]);
    let release: () => void = () => {};
    client.calls.add.mockImplementationOnce(async (_input, options) => {
      options?.context?.onUploadProgress?.({ sent: 655_360, total: 1_048_576 });
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>);
    });
    await user.upload(
      screen.getByTestId("photo-file-input"),
      new File(["x"], "a.jpg", { type: "image/jpeg" }),
    );
    expect(await screen.findByText(/^Завантаження · 63\s?% · 0,6 з 1,0 МБ$/)).toBeTruthy();
    await act(async () => release());
    expect(await screen.findByText("Фото додано.")).toBeTruthy();
    expect(screen.queryByText(/Щоб опублікувати, ще потрібно/)).toBeNull();
    expect(screen.getByRole("group", { name: "Фото 1 з 1" })).toBeTruthy();
    expect(screen.getByText("1 · Обкладинка")).toBeTruthy();
  });

  describe("once the last byte is sent, until the server answers", () => {
    /** An upload whose bytes are all sent and whose answer is held back. */
    const sentAndWaiting = async () => {
      const user = userEvent.setup();
      const client = renderForm(draft());
      client.calls.add.mockImplementationOnce(async (_input, options) => {
        options?.context?.onUploadProgress?.({ sent: 655_360, total: 1_048_576 });
        options?.context?.onUploadProgress?.({ sent: 1_048_576, total: 1_048_576 });
        return new Promise<KabinetAnimalView>(() => {});
      });
      await user.upload(
        screen.getByTestId("photo-file-input"),
        new File(["x"], "a.jpg", { type: "image/jpeg" }),
      );
    };
    let mediaSpy: { mockRestore: () => void } | null = null;
    const reducedMotion = (reduce: boolean) => {
      mediaSpy = vi.spyOn(window, "matchMedia").mockImplementation(
        (query: string) =>
          ({
            matches: reduce && query === "(prefers-reduced-motion: reduce)",
            media: query,
          }) as MediaQueryList,
      );
    };

    afterEach(() => mediaSpy?.mockRestore());

    it("the tile says «Фото обробляється…», its bar is indeterminate, and nothing new is announced", async () => {
      reducedMotion(false);
      await sentAndWaiting();
      expect(await screen.findByText("Фото обробляється…")).toBeTruthy();
      expect(screen.queryByText(/^Завантаження · /)).toBeNull();
      const bar = screen.getByRole("progressbar", { name: "Фото обробляється…" });
      expect(bar.hasAttribute("value")).toBe(false);
      // As while uploading: the tile carries the state; no live region speaks it.
      for (const region of screen.getAllByRole("status")) {
        expect(region.textContent).not.toContain("обробляється");
      }
    });

    it("with less motion asked for, the bar is full and still, the text the same", async () => {
      reducedMotion(true);
      await sentAndWaiting();
      expect(await screen.findByText("Фото обробляється…")).toBeTruthy();
      const bar = screen.getByRole("progressbar", { name: "Фото обробляється…" });
      expect([bar.getAttribute("value"), bar.getAttribute("max")]).toEqual(["1", "1"]);
    });
  });

  it("without a measured size, the tile says «Фото завантажується…»", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    client.calls.add.mockImplementationOnce(() => new Promise(() => {}));
    await user.upload(
      screen.getByTestId("photo-file-input"),
      new File(["x"], "a.jpg", { type: "image/jpeg" }),
    );
    expect(await screen.findByText("Фото завантажується…")).toBeTruthy();
  });

  it("sends the device's compressed JPEG, not the file chosen", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    await user.upload(
      screen.getByTestId("photo-file-input"),
      new File(["original bytes"], "IMG_0001.png", { type: "image/png" }),
    );
    await screen.findByText("Фото додано.");
    const sent = client.calls.add.mock.calls[0]?.[0] as { animalId: string; file: File };
    expect(sent.animalId).toBe(ID);
    expect(sent.file.type).toBe("image/jpeg");
    expect(new Uint8Array(await sent.file.arrayBuffer())).toEqual(
      new Uint8Array([0xff, 0xd8, 0xff]),
    );
  });

  it.each([
    ["unsupported_format", "Збережіть фото як JPEG або PNG"],
    ["unreadable", "Цей файл не вдалося відкрити як фото."],
    ["too_large", "Навіть після зменшення це фото завелике. Спробуйте інше."],
  ] as const)("a device refusal (%s) is his message, with no retry", async (kind, message) => {
    const user = userEvent.setup();
    const client = renderForm(draft(), { compress: async () => ({ kind }) });
    await user.upload(
      screen.getByTestId("photo-file-input"),
      new File(["x"], "a.heic", { type: "image/heic" }),
    );
    expect(await screen.findByText(message)).toBeTruthy();
    expect(client.calls.add).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Спробувати ще раз" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Прибрати фото, яке не завантажилось" }));
    expect(screen.queryByText(message)).toBeNull();
  });

  it("an iPhone HEIC this browser can't decode, with no type reported: «Збережіть фото як JPEG або PNG», nothing sent", async () => {
    // A drop applies no accept filter, and Windows/iOS Safari can report an empty type.
    const user = userEvent.setup({ applyAccept: false });
    const client = renderForm(draft(), {
      compress: (file) =>
        compressPhoto(file, {
          decode: async () => {
            throw new Error("no decoder");
          },
        }),
    });
    await user.upload(
      screen.getByTestId("photo-file-input"),
      new File(["not decodable here"], "IMG_0001.HEIC", { type: "" }),
    );
    expect(await screen.findByText("Збережіть фото як JPEG або PNG")).toBeTruthy();
    expect(client.calls.add).not.toHaveBeenCalled();
  });

  it("a decoder that throws reads as an unreadable file, and the next photo still goes up", async () => {
    const user = userEvent.setup();
    const compress = vi
      .fn<(file: File) => Promise<CompressedPhoto>>()
      .mockRejectedValueOnce(new Error("decoder crashed"))
      .mockImplementation(okJpeg);
    const client = renderForm(draft(), { compress });
    const input = screen.getByTestId("photo-file-input");
    await user.upload(input, new File(["x"], "broken.jpg", { type: "image/jpeg" }));
    expect(await screen.findByText("Цей файл не вдалося відкрити як фото.")).toBeTruthy();
    await user.upload(input, new File(["y"], "fine.jpg", { type: "image/jpeg" }));
    expect(await screen.findByText("Фото додано.")).toBeTruthy();
    expect(client.calls.add).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["PHOTO_REJECTED", "Сайт не може використати цей файл як фото.", false],
    ["PHOTO_LIMIT_REACHED", "У цієї тварини вже 10 фото.", false],
    ["RATE_LIMITED", "Забагато фото за короткий час. Спробуйте трохи пізніше.", true],
    ["PHOTO_UPLOADS_UNAVAILABLE", "На цій версії сайту фото завантажити не можна.", false],
    ["INTERNAL_SERVER_ERROR", "Не завантажилось", true],
  ] as const)("the server's %s is his message", async (code, message, retryable) => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    client.calls.add.mockRejectedValueOnce(apiError(code, { max: 10 }));
    await user.upload(
      screen.getByTestId("photo-file-input"),
      new File(["x"], "a.jpg", { type: "image/jpeg" }),
    );
    expect(await screen.findByText(message)).toBeTruthy();
    const retry = screen.queryByRole("button", { name: "Спробувати ще раз" });
    expect(retry !== null).toBe(retryable);
    if (retry === null) return;
    await user.click(retry);
    expect(await screen.findByText("Фото додано.")).toBeTruthy();
    expect(client.calls.add).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["unsupported_type", "Збережіть фото як JPEG або PNG"],
    ["format_mismatch", "Сайт не може використати цей файл як фото."],
  ] as const)(
    "the server's PHOTO_REJECTED (%s) is his message, with no retry",
    async (reason, message) => {
      const user = userEvent.setup();
      const client = renderForm(draft());
      client.calls.add.mockRejectedValueOnce(apiError("PHOTO_REJECTED", { reason }));
      await user.upload(
        screen.getByTestId("photo-file-input"),
        new File(["x"], "a.jpg", { type: "image/jpeg" }),
      );
      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Спробувати ще раз" })).toBeNull();
    },
  );

  it("dragging photo 2 to the front makes it the cover in one reorder call", async () => {
    const second = { ...PHOTO, storageKey: "/photos/2.jpg" };
    const client = renderForm(published({ photos: [PHOTO, second] }));
    dragPhoto(2, 1, 2);
    await waitFor(() => expect(client.calls.reorder).toHaveBeenCalledTimes(1));
    expect(client.calls.reorder).toHaveBeenCalledWith({
      animalId: ID,
      expectedPhotoKeys: ["/photos/1.jpg", "/photos/2.jpg"],
      nextPhotoKeys: ["/photos/2.jpg", "/photos/1.jpg"],
    });
    expect(await screen.findByText("Порядок змінено.")).toBeTruthy();
  });

  it("a second drag is planned on the order the first one left", async () => {
    const client = renderForm(draft({ photos: photos10(3) } as Partial<KabinetAnimalView>));
    dragPhoto(1, 2, 3);
    expect(await screen.findByText("Порядок змінено.")).toBeTruthy();
    expect(client.calls.reorder.mock.calls[0]?.[0]).toMatchObject({
      nextPhotoKeys: ["/photos/2.jpg", "/photos/1.jpg", "/photos/3.jpg"],
    });
    dragPhoto(3, 2, 3);
    await waitFor(() => expect(client.calls.reorder).toHaveBeenCalledTimes(2));
    expect(client.calls.reorder.mock.calls[1]?.[0]).toMatchObject({
      expectedPhotoKeys: ["/photos/2.jpg", "/photos/1.jpg", "/photos/3.jpg"],
      nextPhotoKeys: ["/photos/2.jpg", "/photos/3.jpg", "/photos/1.jpg"],
    });
  });

  it("no ⋯ menu and no reorder buttons: the order changes by dragging", () => {
    renderForm(draft({ photos: photos10(3) } as Partial<KabinetAnimalView>));
    expect(screen.queryByRole("button", { name: /Дії з фото/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Зробити обкладинкою" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Посунути/ })).toBeNull();
    expect(screen.queryByText("Обкладинка", { exact: true })).toBeNull();
    expect(screen.getByText("1 · Обкладинка")).toBeTruthy();
  });

  it("a removal, once its undo has had its time, says the photo is off the card and the file isn't deleted at once", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const second = { ...PHOTO, storageKey: "/photos/2.jpg" };
    const client = renderForm(published({ photos: [PHOTO, second] }));
    expect(screen.queryByText(/Сам файл не видаляється одразу/)).toBeNull();
    fireEvent.click(removeButton(2));
    expect(screen.getByText("Фото прибрано")).toBeTruthy();
    expect(client.calls.remove).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(6000);
    });
    vi.useRealTimers();
    await waitFor(() => expect(client.calls.remove).toHaveBeenCalledTimes(1));
    expect(client.calls.remove).toHaveBeenCalledWith({
      animalId: ID,
      expectedPhotoKeys: ["/photos/1.jpg", "/photos/2.jpg"],
      storageKey: "/photos/2.jpg",
    });
    expect(await screen.findByText(/Сам файл не видаляється одразу/)).toBeTruthy();
    expect(
      screen.getByText(
        "Фото зникло з картки. Сам файл не видаляється одразу – якщо його треба прибрати зовсім, напишіть мені.",
      ),
    ).toBeTruthy();
  });

  it("photos changed in another window: says so and shows the current set", async () => {
    const second = { ...PHOTO, storageKey: "/photos/2.jpg" };
    const client = renderForm(published({ photos: [PHOTO, second] }));
    client.calls.reorder.mockRejectedValueOnce(apiError("CONFLICT"));
    client.calls.byId.mockResolvedValueOnce(published({ photos: [second] }));
    dragPhoto(2, 1, 2);
    expect(
      await screen.findByText(
        "Фото змінилися в іншому вікні. Тут – поточний набір, спробуйте ще раз.",
      ),
    ).toBeTruthy();
    expect(await screen.findByRole("group", { name: "Фото 1 з 1" })).toBeTruthy();
  });

  it("a reorder that didn't go through says the card is unchanged", async () => {
    const second = { ...PHOTO, storageKey: "/photos/2.jpg" };
    const client = renderForm(published({ photos: [PHOTO, second] }));
    client.calls.reorder.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    dragPhoto(2, 1, 2);
    expect(
      await screen.findByText(
        "Не збереглося – на картках нічого не змінилося. Перевірте зʼєднання і спробуйте ще раз.",
      ),
    ).toBeTruthy();
  });

  it("at the cap the add tile gives way to his note", () => {
    renderForm(draft({ photos: photos10(10) } as Partial<KabinetAnimalView>));
    expect(screen.queryByRole("button", { name: /^Додати фото/ })).toBeNull();
    expect(
      screen.getByText("Досягнуто ліміту: 10 фото. Приберіть одне, щоб додати нове."),
    ).toBeTruthy();
    expect(screen.queryByText("Це максимум – 10 фото.")).toBeNull();
    expect(screen.getByText(/10 з 10/)).toBeTruthy();
  });

  it("at nine photos the counter says so and the add tile says one is left", () => {
    renderForm(draft({ photos: photos10(9) } as Partial<KabinetAnimalView>));
    expect(screen.getByText(/9 з 10/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Додати фото/ }).textContent).toContain("Ще 1");
  });

  it("dropping files on the add tile uploads them through the same path", async () => {
    const client = renderForm(draft({ photos: photos10(1) } as Partial<KabinetAnimalView>));
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" });
    fireEvent.drop(screen.getByRole("button", { name: /^Додати фото/ }), {
      dataTransfer: { files: [file], types: ["Files"] },
    });
    await waitFor(() => expect(client.calls.add).toHaveBeenCalledTimes(1));
  });

  describe("drag to reorder", () => {
    const slotUnderPointer = (slot: number) => {
      document.elementFromPoint = () => document.querySelector(`[data-photo-slot="${slot}"]`);
    };
    const surface = (n: number) =>
      screen.getByRole("group", { name: `Фото ${n} з 3` }).querySelector("[data-photo-surface]");
    const press = (n: number, pointerType: "mouse" | "touch") =>
      fireEvent.pointerDown(surface(n) as Element, {
        button: 0,
        pointerId: 1,
        pointerType,
        clientX: 10,
        clientY: 300,
      });
    const moveTo = (x: number, y: number, pointerType: "mouse" | "touch" = "mouse") =>
      fireEvent.pointerMove(window, { pointerId: 1, pointerType, clientX: x, clientY: y });
    const release = () => fireEvent.pointerUp(window, { pointerId: 1, clientX: 60, clientY: 330 });
    const pickUpWithMouse = (n: number) => {
      press(n, "mouse");
      moveTo(30, 330);
    };
    const three = () => renderForm(draft({ photos: photos10(3) } as Partial<KabinetAnimalView>));

    const elementFromPoint = document.elementFromPoint;
    afterEach(() => {
      document.elementFromPoint = elementFromPoint;
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    it("there is no drag handle: the tile itself is the target, the pill's «×» the only button on a photo with no crop", () => {
      three();
      expect(screen.queryByRole("button", { name: /^Перетягнути фото/ })).toBeNull();
      const tile = screen.getByRole("group", { name: "Фото 1 з 3" });
      expect(within(tile).getAllByRole("button")).toEqual([removeButton(1)]);
    });

    it("a mouse drag makes one reorder call with the new order", async () => {
      const client = three();
      pickUpWithMouse(1);
      slotUnderPointer(2);
      moveTo(60, 330);
      release();
      await waitFor(() => expect(client.calls.reorder).toHaveBeenCalledTimes(1));
      expect(client.calls.reorder).toHaveBeenCalledWith({
        animalId: ID,
        expectedPhotoKeys: ["/photos/1.jpg", "/photos/2.jpg", "/photos/3.jpg"],
        nextPhotoKeys: ["/photos/2.jpg", "/photos/3.jpg", "/photos/1.jpg"],
      });
    });

    it("a mouse press that moves only a little is a click, not a drag", () => {
      const client = three();
      press(1, "mouse");
      moveTo(13, 302);
      slotUnderPointer(2);
      release();
      expect(client.calls.reorder).not.toHaveBeenCalled();
      expect(screen.queryByText(/підняте/)).toBeNull();
    });

    it("Esc cancels: nothing is written, and the screen reader hears it", () => {
      const client = three();
      pickUpWithMouse(1);
      slotUnderPointer(2);
      moveTo(60, 330);
      fireEvent.keyDown(document, { key: "Escape" });
      release();
      expect(client.calls.reorder).not.toHaveBeenCalled();
      expect(screen.getByText("Переміщення скасовано.")).toBeTruthy();
      expect(screen.getByRole("group", { name: "Фото 1 з 3" })).toBeTruthy();
    });

    it("a long press lifts the photo, then a drag reorders with one call", async () => {
      vi.useFakeTimers({
        toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"],
      });
      const vibrate = vi.fn();
      vi.stubGlobal("navigator", { ...navigator, vibrate });
      const client = three();
      press(1, "touch");
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(screen.queryByText(/підняте/)).toBeNull();
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(screen.getByText(/^Фото 1 підняте/)).toBeTruthy();
      expect(vibrate).toHaveBeenCalledWith(10);
      slotUnderPointer(2);
      moveTo(60, 330, "touch");
      release();
      vi.useRealTimers();
      await waitFor(() => expect(client.calls.reorder).toHaveBeenCalledTimes(1));
    });

    it("a quick swipe is a scroll: the photo is never lifted and nothing is written", () => {
      vi.useFakeTimers({
        toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"],
      });
      const client = three();
      press(1, "touch");
      moveTo(10, 340, "touch");
      slotUnderPointer(2);
      act(() => {
        vi.advanceTimersByTime(600);
      });
      release();
      expect(screen.queryByText(/підняте/)).toBeNull();
      expect(client.calls.reorder).not.toHaveBeenCalled();
    });

    it("a second finger puts a lifted photo back", () => {
      vi.useFakeTimers({
        toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"],
      });
      const client = three();
      press(1, "touch");
      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(screen.getByText(/^Фото 1 підняте/)).toBeTruthy();
      fireEvent.pointerDown(surface(2) as Element, {
        button: 0,
        pointerId: 2,
        pointerType: "touch",
      });
      expect(screen.getByText("Переміщення скасовано.")).toBeTruthy();
      slotUnderPointer(2);
      release();
      expect(client.calls.reorder).not.toHaveBeenCalled();
    });
  });

  it("the hint is his one sentence, the same for a mouse and a finger", () => {
    renderForm(draft({ photos: photos10(2) } as Partial<KabinetAnimalView>));
    expect(
      screen.getByText(
        "Утримуйте й перетягніть фото, щоб змінити порядок. Перше фото – обкладинка.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Утримуйте фото, щоб перетягнути.")).toBeNull();
  });

  it("the photo notes: one line about the date, the info card holds the rest, and the old paragraphs are gone", async () => {
    const user = userEvent.setup();
    renderForm(published({ photos: photos10(2) }));
    expect(
      screen.getByText(
        "Кожна зміна у фото оновлює дату на картці, і вона знову зʼявляється серед найсвіжіших.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Будь-яке фото/)).toBeNull();
    expect(screen.queryByText(/щоб змінити порядок, перетягніть фото/)).toBeNull();
    expect(screen.queryByText(/З фото прибираються/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Про фото" }));
    expect(screen.getByText(/^Підійде будь-яке фото з телефона чи компʼютера\./)).toBeTruthy();
  });

  it("a draft carries no «Оновлено» date for a photo change to move (RH-B7)", () => {
    renderForm(draft({ photos: photos10(2) } as Partial<KabinetAnimalView>));
    expect(screen.queryByText(/Кожна зміна у фото/)).toBeNull();
  });
});

describe("publishing", () => {
  it("publishing a complete draft announces that people can see it now", async () => {
    const user = userEvent.setup();
    const client = renderForm(
      draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>),
    );
    const publish = screen.getByRole("button", { name: "Опублікувати" });
    expect(publish.getAttribute("aria-disabled")).toBeNull();
    await user.click(publish);
    expect(client.calls.transition).toHaveBeenCalledWith({
      animalId: ID,
      event: { type: "publish" },
    });
    expect(await screen.findByText(PUBLISH_DONE)).toBeTruthy();
    // The Publish button is gone; keyboard focus lands on the status that says it worked.
    expect(document.activeElement).toBe(screen.getByText(PUBLISH_DONE));
    expect(
      screen.getByRole("link", { name: "Відкрити сторінку тварини" }).getAttribute("href"),
    ).toBe(`/tvaryny/${ID}`);
    expect(screen.getByText("Зміни зʼявляться на картці одразу після збереження.")).toBeTruthy();
  });

  it("publishing first saves what was typed, then publishes", async () => {
    const user = userEvent.setup();
    const client = renderForm(
      draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>),
    );
    fireEvent.change(screen.getByLabelText("Імʼя"), { target: { value: "Ластівочка" } });
    await user.click(screen.getByRole("button", { name: "Опублікувати" }));
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({
      patch: { name: "Ластівочка" },
    });
    expect(client.calls.transition).toHaveBeenCalledTimes(1);
    expect(client.calls.update.mock.invocationCallOrder[0]).toBeLessThan(
      client.calls.transition.mock.invocationCallOrder[0] ?? 0,
    );
  });

  /**
   * Each announcement is true only in its own state (docs review of #116):
   * «…щойно притулок пройде перевірку» is false for a paused or suspended
   * shelter, which has passed. Which statuses make which kind is
   * `animal-page.test.ts`'s, status by status.
   */
  const ANNOUNCED = [
    ["shown (verified)", "visible", PUBLISH_DONE],
    [NOT_VISIBLE_KINDS[0][0], NOT_VISIBLE_KINDS[0][1], PUBLISHED_NOT_SHOWN],
    [NOT_VISIBLE_KINDS[1][0], NOT_VISIBLE_KINDS[1][1], PUBLISHED_HIDDEN],
  ] as const;
  it.each(
    ANNOUNCED.flatMap(([who, visibility, announced]) =>
      WRITE_GRANTS.map(([grant, editing]) => [who, grant, visibility, announced, editing] as const),
    ),
  )(
    "a shelter %s (writes open by %s): publishing announces only what is true there",
    async (_who, _grant, visibility, announced, editing) => {
      const user = userEvent.setup();
      renderForm(draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>), {
        shelterVisibility: visibility,
        editing,
      });
      await user.click(screen.getByRole("button", { name: "Опублікувати" }));
      const shown = visibility === "visible";
      await screen.findByText(shown ? PUBLISH_DONE : NOT_SHOWN_NOW);
      expect(formStatus().textContent).toBe(announced);
      // Only a shown shelter's admin is told people see the card, or sent to its public page.
      expect(screen.queryAllByText(/Тепер картку бачать/)).toHaveLength(shown ? 1 : 0);
      expect(screen.queryAllByRole("link", { name: "Відкрити сторінку тварини" })).toHaveLength(
        shown ? 1 : 0,
      );
      // «щойно притулок пройде перевірку» only before a pass.
      expect(screen.queryAllByText(/пройде перевірку/)).toHaveLength(
        visibility === "awaiting_verification" ? 1 : 0,
      );
    },
  );

  /**
   * Review finding 4: the save before the publish went through, so K4's
   * «Не збереглося — на картках нічого не змінилося…» would be false. The
   * card is still a draft, which his `draft.notVisible` says.
   */
  it("a publish call that fails after the save says the card is still a draft, not that nothing saved", async () => {
    const user = userEvent.setup();
    const ready = draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>);
    const client = fakeClient(ready);
    client.calls.transition.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderForm(ready, { client });
    fireEvent.change(screen.getByLabelText("Імʼя"), { target: { value: "Ластівочка" } });
    await user.click(screen.getByRole("button", { name: "Опублікувати" }));
    expect(client.calls.update).toHaveBeenCalledTimes(1);
    expect(client.calls.transition).toHaveBeenCalledTimes(1);
    await screen.findByText(/^Чернетку збережено о /);
    expect(formStatus().textContent).toBe("Ті, хто шукає тварину, цю чернетку не бачать.");
    expect(screen.queryByText(/Не збереглося/)).toBeNull();
    expect(screen.getByRole("button", { name: "Опублікувати" })).toBeTruthy();
  });

  it("clicking the disabled «Опублікувати» says what is missing and publishes nothing", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    await user.click(screen.getByRole("button", { name: "Опублікувати" }));
    expect(client.calls.transition).not.toHaveBeenCalled();
    // The list is the panel's bullets only, not repeated in the status line.
    expect(formStatus().textContent).toBe("");
  });

  it("the server's own gap list wins (another window removed the photo)", async () => {
    const user = userEvent.setup();
    const ready = draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>);
    const client = fakeClient(ready);
    client.calls.transition.mockRejectedValueOnce(
      apiError("PUBLISH_REQUIREMENTS_UNMET", { gaps: [{ kind: "photo" }] }),
    );
    renderForm(ready, { client });
    await user.click(screen.getByRole("button", { name: "Опублікувати" }));
    expect(await screen.findByText("Щоб опублікувати, ще потрібно: фото.")).toBeTruthy();
  });

  it("published elsewhere meanwhile: says the card changed in another window", async () => {
    const user = userEvent.setup();
    const ready = draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>);
    const client = fakeClient(ready);
    client.calls.transition.mockRejectedValueOnce(apiError("ILLEGAL_TRANSITION"));
    renderForm(ready, { client });
    await user.click(screen.getByRole("button", { name: "Опублікувати" }));
    expect(
      await screen.findByText(
        "Картка змінилася в іншому вікні. Оновіть сторінку, щоб побачити поточну версію.",
      ),
    ).toBeTruthy();
  });
});

describe("a listed animal saves only when asked (T8)", () => {
  it("doesn't autosave, on a timer or on leaving a field; «Зберегти» sends the change", async () => {
    vi.useFakeTimers();
    const client = renderForm(published());
    fireEvent.click(
      within(screen.getByRole("group", { name: /^Розмір/ })).getByLabelText(/Великий/),
    );
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    fireEvent.blur(screen.getByLabelText("Імʼя"));
    expect(client.calls.update).not.toHaveBeenCalled();
    expect(screen.getByText("Зміни зʼявляться на картці одразу після збереження.")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({ patch: { size: "large" } });
  });

  it("an emptied description is refused inline and not sent", async () => {
    const user = userEvent.setup();
    const client = renderForm(published());
    await user.clear(screen.getByLabelText(/^Опис/));
    await user.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    expectRefusedInlineAndInSummary("Картку вже публікували, тож опис не може бути порожнім.");
    expect(client.calls.update).not.toHaveBeenCalled();
  });

  it("the server's LISTING_FACT_REQUIRED lands on the description", async () => {
    const user = userEvent.setup();
    const client = fakeClient(published());
    client.calls.update.mockRejectedValueOnce(
      apiError("LISTING_FACT_REQUIRED", { field: "description" }),
    );
    renderForm(published(), { client });
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Інший опис." } });
    await user.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    await waitFor(() =>
      expectRefusedInlineAndInSummary("Картку вже публікували, тож опис не може бути порожнім."),
    );
  });

  it("on a visible card, the photo section says a photo change moves the card among the freshest", () => {
    renderForm(published());
    expect(
      screen.getByText(
        "Кожна зміна у фото оновлює дату на картці, і вона знову зʼявляється серед найсвіжіших.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Цю картку бачать люди, тож одне фото має лишитися.")).toBeTruthy();
    expect(removeButton(1).getAttribute("aria-disabled")).toBe("true");
  });

  it.each(NOT_VISIBLE_KINDS)(
    "a shelter %s is told nobody sees the card, not that changes go live",
    (_who, visibility) => {
      renderForm(published(), { shelterVisibility: visibility });
      expect(screen.getByText(NOT_SHOWN_NOW)).toBeTruthy();
      expect(screen.queryByText(/Зміни зʼявляться на картці/)).toBeNull();
    },
  );

  it("an adopted card is shown to nobody", () => {
    renderForm(
      published({
        listing: { kind: "adopted", adoptedAt: NOW, showcase: { kind: "hidden" } },
      } as Partial<KabinetAnimalView>),
    );
    expect(screen.getByText("Цю картку зараз ніхто не бачить.")).toBeTruthy();
    expect(screen.getByText("Удома")).toBeTruthy();
  });
});

/**
 * Age as a declared range (owner, 2026-11-12): six radio chips under «Вік на ту дату», labelled
 * with his S1/S3/S4 words, no «≈» anywhere; a stored bucket keeps its own chip (his answer 5).
 */
describe("age as a declared range", () => {
  const ageGroup = () => within(screen.getByRole("group", { name: "Вік на ту дату" }));
  const checked = (label: string) => (ageGroup().getByLabelText(label) as HTMLInputElement).checked;
  const RANGE_CHIPS = ["до 1 року", "1–2 роки", "3–4 роки", "5–7 років", "8–10 років", "10+ років"];

  it("a new animal shows the six ranges, youngest first, none chosen", () => {
    renderForm(null);
    const radios = ageGroup().getAllByRole("radio");
    expect(radios.map((radio) => radio.closest("label")?.textContent)).toEqual(RANGE_CHIPS);
    expect(radios.some((radio) => (radio as HTMLInputElement).checked)).toBe(false);
  });

  it("«3–4 роки» as of a date is sent as a declared range", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    await user.click(ageGroup().getByLabelText("3–4 роки"));
    await typeDate(user, document.body, "Станом на", "2026-09-01");
    await leaveField();
    expect(client.calls.update.mock.calls.at(-1)?.[0]).toMatchObject({
      patch: { age: { kind: "declared_range", range: "3_4", asOf: "2026-09-01" } },
    });
  });

  it("the line says what the card will say today: a range declared two years back has aged", async () => {
    const user = userEvent.setup();
    renderForm(draft());
    await user.click(ageGroup().getByLabelText("3–4 роки"));
    await typeDate(user, document.body, "Станом на", "2024-09-01");
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «5–6 років».")).toBeTruthy();
    await typeDate(user, document.body, "Станом на", "2026-10-17");
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «3–4 роки».")).toBeTruthy();
  });

  it("the open end, and «до 1 року» growing into a range a year on", async () => {
    const user = userEvent.setup();
    renderForm(draft());
    await user.click(ageGroup().getByLabelText("10+ років"));
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «10+ років».")).toBeTruthy();
    await user.click(ageGroup().getByLabelText("до 1 року"));
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «до 1 року».")).toBeTruthy();
    await typeDate(user, document.body, "Станом на", "2025-09-01");
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «1–2 роки».")).toBeTruthy();
    expect(document.body.textContent).not.toContain("≈");
  });

  it("a stored bucket is a seventh chip under its own label, checked; an untouched save sends no age, a picked range replaces it", async () => {
    const user = userEvent.setup();
    // `published()` stores «Молодий» as of 1 September.
    const client = renderForm(published());
    expect(checked("Молодий · 1–3")).toBe(true);
    expect(ageGroup().getAllByRole("radio")).toHaveLength(7);
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } });
    await user.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    expect(client.calls.update.mock.calls.at(-1)?.[0].patch).toEqual({
      description: { uk: "Лагідна.", en: null },
    });
    await user.click(ageGroup().getByLabelText("1–2 роки"));
    expect(checked("Молодий · 1–3")).toBe(false);
    await user.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    expect(client.calls.update.mock.calls.at(-1)?.[0].patch).toEqual({
      age: { kind: "declared_range", range: "1_2", asOf: "2026-09-01" },
    });
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «1–2 роки».")).toBeTruthy();
  });

  it("a stored range loads checked with its date, and re-saving it sends no age", async () => {
    const user = userEvent.setup();
    const client = renderForm(
      published({
        age: { kind: "declared_range", range: "3_4", declaredAt: new Date("2026-09-01T00:00:00Z") },
      } as Partial<KabinetAnimalView>),
    );
    expect(checked("3–4 роки")).toBe(true);
    expect(ageGroup().getAllByRole("radio")).toHaveLength(6);
    const asOf = within(screen.getByRole("group", { name: "Станом на" }));
    expect((asOf.getByRole("textbox", { name: "День" }) as HTMLInputElement).value).toBe("1");
    expect((asOf.getByRole("combobox", { name: "Місяць" }) as HTMLSelectElement).value).toBe("9");
    expect((asOf.getByRole("textbox", { name: "Рік" }) as HTMLInputElement).value).toBe("2026");
    expect(screen.getByText("Ті, хто шукає тварину, побачать: «3–4 роки».")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: "Лагідна." } });
    await user.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    expect(client.calls.update.mock.calls.at(-1)?.[0].patch).toEqual({
      description: { uk: "Лагідна.", en: null },
    });
  });

  it("arrow keys move the choice from one range to the next", async () => {
    const user = userEvent.setup();
    renderForm(draft());
    await user.click(ageGroup().getByLabelText("1–2 роки"));
    await user.keyboard("{ArrowRight}");
    expect(checked("3–4 роки")).toBe(true);
    expect(checked("1–2 роки")).toBe(false);
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(checked("до 1 року")).toBe(true);
  });
});

/**
 * DR1 (S3): fur, his words «Шерсть», «Коротка», «Довга», «Не записано»
 * (2026-10-20). Optional for publishing, and the only fact that can go back
 * to unknown once chosen.
 */
describe("fur", () => {
  const coatGroup = () => within(screen.getByRole("group", { name: "Шерсть" }));
  const checked = (label: string) =>
    (coatGroup().getByLabelText(label) as HTMLInputElement).checked;

  it("is a labelled radio group, starting on «Не записано» on /nova", () => {
    renderForm(null);
    expect(
      coatGroup()
        .getAllByRole("radio")
        .map((radio) => radio.closest("label")?.textContent),
    ).toEqual(["Коротка", "Довга", "Не записано"]);
    expect(checked("Не записано")).toBe(true);
  });

  it("isn't one of the publish gaps", () => {
    renderForm(null);
    expect(missingItems()).toEqual(MISSING_ITEMS_ALL);
  });

  it("is chosen with the keyboard and saved on a draft as the one changed field", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    // Space chooses the focused radio, as a keyboard user does.
    coatGroup().getByLabelText("Довга").focus();
    await user.keyboard(" ");
    expect(checked("Довга")).toBe(true);
    await leaveField();
    expect(client.calls.update).toHaveBeenCalledWith({
      animalId: ID,
      expectedVersion: 0,
      patch: { coatLength: "long" },
    });
  });

  it("shows the stored value, and «Не записано» clears it on a published card", async () => {
    const client = renderForm(published({ coatLength: "short" }));
    expect(checked("Коротка")).toBe(true);
    fireEvent.click(coatGroup().getByLabelText("Не записано"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({ patch: { coatLength: null } });
    expect(checked("Не записано")).toBe(true);
  });

  it("on /nova, the draft is made from a name and a species, and fur follows in the next save", async () => {
    const user = userEvent.setup();
    const client = renderForm(null);
    await user.type(screen.getByLabelText("Імʼя"), "Ластівка");
    await user.click(within(screen.getByRole("group", { name: "Вид" })).getByLabelText("Собака"));
    await user.click(coatGroup().getByLabelText("Довга"));
    await leaveField();
    expect(client.calls.createDraft).toHaveBeenCalledWith({ name: "Ластівка", species: "dog" });
    await waitFor(() =>
      expect(client.calls.update).toHaveBeenCalledWith({
        animalId: ID,
        expectedVersion: 0,
        patch: { coatLength: "long" },
      }),
    );
  });
});

/**
 * The pet card's temperament and colour; the medical note has no field yet
 * (below). Words transcribed here, never read from `uk.ts`: the trait words
 * as Oleksii wrote them and the colour words as he confirmed them (both
 * quoted at `uk.ts`'s `temperament` and `coatColour`), and the form's kabinet
 * strings as he approved them (quoted in `copy-status.test.ts`), all on
 * 2026-10-26. Optional, never a publish gap, each clearable.
 */

/** The «Інше» text field's own name: «Інше» stays the checkbox's and the radio's. */
const OTHER_FIELD = "Інше – Своїми словами";

describe("temperament", () => {
  const group = () => within(screen.getByRole("group", { name: "Характер" }));
  const box = (label: string) => group().getByRole("checkbox", { name: label }) as HTMLInputElement;

  it("lists the nine presets and «Інше», in the masculine while the sex is «Не записано»", () => {
    renderForm(null);
    expect(
      group()
        .getAllByRole("checkbox")
        .map((checkbox) => checkbox.closest("label")?.textContent),
    ).toEqual([
      "Грайливий",
      "Спокійний",
      "Ласкавий",
      "Енергійний",
      "Самостійний",
      "Соромʼязливий",
      "Ладнає з дітьми",
      "Ладнає з котами",
      "Ладнає з собаками",
      "Інше",
    ]);
    expect(screen.getByText("Можна обрати кілька. Необовʼязково.")).toBeTruthy();
  });

  it("follows the sex chosen above: «Дівчинка» turns the words feminine, at once", async () => {
    const user = userEvent.setup();
    renderForm(draft());
    await user.click(
      within(screen.getByRole("group", { name: /^Стать/ })).getByLabelText("Дівчинка"),
    );
    expect(box("Грайлива")).toBeTruthy();
    expect(box("Соромʼязлива")).toBeTruthy();
    expect(box("Ладнає з котами")).toBeTruthy();
    expect(group().queryByRole("checkbox", { name: "Грайливий" })).toBeNull();
  });

  // A published card, which saves only when asked: a draft also saves each
  // time a field is left, which would split this into one save per box.
  it("saves the presets in the order ticked, as the one changed field", async () => {
    const user = userEvent.setup();
    const client = renderForm(published());
    await user.click(box("Спокійний"));
    // Space ticks the focused checkbox, as a keyboard user does.
    box("Ладнає з дітьми").focus();
    await user.keyboard(" ");
    await user.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    expect(client.calls.update).toHaveBeenCalledTimes(1);
    expect(client.calls.update).toHaveBeenCalledWith({
      animalId: ID,
      expectedVersion: 0,
      patch: {
        temperament: [
          { kind: "preset", trait: "calm" },
          { kind: "preset", trait: "good_with_kids" },
        ],
      },
    });
  });

  it("«Інше» opens a field for the shelter's own words, sent last after the presets", async () => {
    const user = userEvent.setup();
    const client = renderForm(published());
    expect(group().queryByRole("textbox")).toBeNull();
    await user.click(box("Інше"));
    const field = group().getByRole("textbox", { name: OTHER_FIELD }) as HTMLInputElement;
    expect(field.placeholder).toBe("Своїми словами");
    await user.type(field, "  Боїться грози ");
    await user.click(box("Ласкавий"));
    await user.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({
      patch: {
        temperament: [
          { kind: "preset", trait: "affectionate" },
          { kind: "custom", text: { uk: "Боїться грози", en: null } },
        ],
      },
    });
  });

  it("«Інше» and the field it opens are two controls with two names", async () => {
    const user = userEvent.setup();
    renderForm(published());
    await user.click(box("Інше"));
    // Exact names: «Інше» is the checkbox alone, the field has its own.
    expect(group().getAllByRole("checkbox", { name: "Інше" })).toHaveLength(1);
    expect(group().queryByRole("textbox", { name: "Інше" })).toBeNull();
    const field = group().getByRole("textbox", { name: OTHER_FIELD }) as HTMLInputElement;
    expect(field).not.toBe(box("Інше"));
    // What a sighted person reads beside the field is still the start of its
    // name (label in name), so «Інше» spoken to voice control reaches it.
    expect(field.labels?.[0]?.textContent).toBe("Інше");
  });

  it("counts the custom words against 40, and a save over it sends nothing", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    await user.click(box("Інше"));
    const field = group().getByRole("textbox", { name: OTHER_FIELD });
    fireEvent.change(field, { target: { value: "я".repeat(40) } });
    expect(group().getByText("40 з 40 символів")).toBeTruthy();
    fireEvent.change(field, { target: { value: "я".repeat(41) } });
    expect(group().getByText("Зайвих символів: 1")).toBeTruthy();
    await leaveField();
    expect(client.calls.update).not.toHaveBeenCalled();
    expect(field.getAttribute("aria-invalid")).toBe("true");
  });

  it("loads a stored temperament in its order, and clearing every box sends []", async () => {
    const client = renderForm(
      published({
        temperament: [
          { kind: "preset", trait: "shy" },
          { kind: "preset", trait: "playful" },
          { kind: "custom", text: { uk: "Гризе капці", en: null } },
        ],
      } as Partial<KabinetAnimalView>),
    );
    expect(box("Соромʼязливий").checked).toBe(true);
    expect(box("Грайливий").checked).toBe(true);
    expect(box("Інше").checked).toBe(true);
    expect((group().getByRole("textbox", { name: OTHER_FIELD }) as HTMLInputElement).value).toBe(
      "Гризе капці",
    );
    // Nothing changed yet: the stored order is the form's, so no patch is due and no bar shows.
    expect(screen.queryByRole("button", { name: SAVE_CHANGES })).toBeNull();
    fireEvent.click(box("Соромʼязливий"));
    fireEvent.click(box("Грайливий"));
    fireEvent.click(box("Інше"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({ patch: { temperament: [] } });
  });

  it("keeps the custom entry's English when only a preset changes", async () => {
    const custom = {
      kind: "custom",
      text: { uk: "Гризе капці", en: { text: "Chews slippers", provenance: "human" } },
    } as const;
    const client = renderForm(published({ temperament: [custom] } as Partial<KabinetAnimalView>));
    fireEvent.click(box("Спокійний"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({
      patch: { temperament: [{ kind: "preset", trait: "calm" }, custom] },
    });
  });

  it("isn't one of the publish gaps", () => {
    renderForm(null);
    expect(missingItems()).toEqual(MISSING_ITEMS_ALL);
  });
});

describe("colour", () => {
  const group = () => within(screen.getByRole("group", { name: "Забарвлення" }));
  const checked = (label: string) =>
    (group().getByRole("radio", { name: label }) as HTMLInputElement).checked;

  it("is a labelled radio group of the ten colours, «Інше» and «Не записано», starting on «Не записано»", () => {
    renderForm(null);
    expect(
      group()
        .getAllByRole("radio")
        .map((radio) => radio.closest("label")?.textContent),
    ).toEqual([
      "Чорне",
      "Біле",
      "Сіре",
      "Руде",
      "Коричневе",
      "Кремове",
      "Чорно-біле",
      "Триколірне",
      "Смугасте",
      "Плямисте",
      "Інше",
      "Не записано",
    ]);
    expect(checked("Не записано")).toBe(true);
  });

  it("saves a preset colour on a draft as the one changed field", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    await user.click(group().getByLabelText("Смугасте"));
    await leaveField();
    expect(client.calls.update).toHaveBeenCalledWith({
      animalId: ID,
      expectedVersion: 0,
      patch: { colour: { kind: "preset", colour: "tabby" } },
    });
  });

  it("«Інше» and the field it opens are two controls with two names", async () => {
    const user = userEvent.setup();
    renderForm(published());
    await user.click(group().getByLabelText("Інше"));
    expect(screen.getAllByRole("radio", { name: "Інше" })).toHaveLength(1);
    expect(screen.queryByRole("textbox", { name: "Інше" })).toBeNull();
    const field = screen.getByRole("textbox", { name: OTHER_FIELD }) as HTMLInputElement;
    expect(field.labels?.[0]?.textContent).toBe("Інше");
  });

  it("«Інше» takes the shelter's own words, counted against 30", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    await user.click(group().getByLabelText("Інше"));
    const field = screen.getByRole("textbox", { name: OTHER_FIELD }) as HTMLInputElement;
    expect(field.placeholder).toBe("Своїми словами");
    await user.type(field, "Димчасте");
    expect(screen.getByText("8 з 30 символів")).toBeTruthy();
    await leaveField();
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({
      patch: { colour: { kind: "custom", text: { uk: "Димчасте", en: null } } },
    });
  });

  it("refuses to save a custom colour over 30 characters", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    await user.click(group().getByLabelText("Інше"));
    fireEvent.change(screen.getByRole("textbox", { name: OTHER_FIELD }), {
      target: { value: "я".repeat(31) },
    });
    await leaveField();
    expect(client.calls.update).not.toHaveBeenCalled();
  });

  it("shows the stored colour, and «Не записано» clears it on a published card", async () => {
    const client = renderForm(
      published({ colour: { kind: "preset", colour: "ginger" } } as Partial<KabinetAnimalView>),
    );
    expect(checked("Руде")).toBe(true);
    fireEvent.click(group().getByLabelText("Не записано"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({ patch: { colour: null } });
  });

  it("loads a stored custom colour as «Інше» with its words", () => {
    renderForm(
      published({
        colour: { kind: "custom", text: { uk: "Палеве", en: null } },
      } as Partial<KabinetAnimalView>),
    );
    expect(checked("Інше")).toBe(true);
    expect((screen.getByRole("textbox", { name: OTHER_FIELD }) as HTMLInputElement).value).toBe(
      "Палеве",
    );
  });
});

/**
 * The medical note's field, pet card PR 5: his two strings (title, hint),
 * given directly, 2026-10-27, transcribed here rather than read from
 * `uk.ts`. Mirrors `description`'s own blank↔null pattern and reuses its
 * character cap (`MEDICAL_NOTES_MAX_CHARACTERS === ANIMAL_DESCRIPTION_MAX_CHARACTERS`).
 * Never a publish gap (A3) - unlike `description`, a blank note is never
 * `requiredOnceListed`.
 */
describe("medical note", () => {
  const TITLE = "Що ще варто знати про здоровʼя";
  const HINT =
    "Необовʼязково. Ті, хто шукає тварину, побачать цей текст у розділі «Медичний стан».";
  // `getByRole("textbox", ...)`, not `getByLabelText`: the section wrapping this field
  // shares its own `aria-labelledby` text with the field's label (both read `TITLE`, since
  // his approval gave only one string, not a separate heading/label pair the way
  // `description` has `description.title`/`description.label`), so `getByLabelText` would
  // match both the section and the field.
  const field = () => screen.getByRole("textbox", { name: TITLE }) as HTMLTextAreaElement;

  it("has its own labelled field with his hint, starting empty", () => {
    renderForm(null);
    expect(field().value).toBe("");
    expect(screen.getByText(HINT)).toBeTruthy();
  });

  it("loads a stored note", () => {
    renderForm(
      published({
        medicalNotes: { uk: "Потребує дієти.", en: null },
      } as Partial<KabinetAnimalView>),
    );
    expect(field().value).toBe("Потребує дієти.");
  });

  it("saves a typed note on a draft as the one changed field", async () => {
    const user = userEvent.setup();
    const client = renderForm(draft());
    await user.type(field(), "Алергія на курку.");
    await leaveField();
    expect(client.calls.update).toHaveBeenCalledWith({
      animalId: ID,
      expectedVersion: 0,
      patch: { medicalNotes: { uk: "Алергія на курку.", en: null } },
    });
  });

  it("clearing a stored note sends null, as the one changed field", async () => {
    const client = renderForm(
      published({
        medicalNotes: { uk: "Потребує дієти.", en: null },
      } as Partial<KabinetAnimalView>),
    );
    fireEvent.change(field(), { target: { value: "" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({
      patch: { medicalNotes: null },
    });
  });

  it("counts against the description's own cap, and a save over it sends nothing", async () => {
    const client = renderForm(draft());
    fireEvent.change(field(), {
      target: { value: "я".repeat(ANIMAL_DESCRIPTION_MAX_CHARACTERS + 1) },
    });
    await act(async () => {
      leaveFieldNow();
    });
    expect(client.calls.update).not.toHaveBeenCalled();
    expect(field().getAttribute("aria-invalid")).toBe("true");
  });

  it("isn't one of the publish gaps, unlike description", () => {
    // `MISSING_ITEMS_ALL` is the exact gap list a fresh form
    // shows - A3: an empty medical note never adds itself to it, the way an empty
    // description does.
    renderForm(null);
    expect(missingItems()).toEqual(MISSING_ITEMS_ALL);
  });
});

describe("who may change what", () => {
  it("a support view sees the animal read-only: fields disabled, no save, publish or photo controls", () => {
    renderForm(draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>), {
      viewer: "support",
    });
    expect((screen.getByLabelText("Імʼя") as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Опублікувати" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Зберегти/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Додати фото/ })).toBeNull();
  });

  it("a shelter whose writes are refused sees the same read-only page", () => {
    renderForm(published(), { editing: { kind: "read_only" } });
    expect((screen.getByLabelText(/^Опис/) as HTMLTextAreaElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: SAVE_CHANGES })).toBeNull();
  });

  /**
   * P10 (K2 sheet, accepted): his `listed.dateUnchanged` is true once K2's
   * «Ще шукає» exists, so it left `testShelterOnly` (since deleted, his
   * 0.3a) and shows whenever writes are open, on the cards that carry the
   * date (published, reserved), in
   * the footer only an editing admin gets. Never on a draft, which has no
   * date, and never in a read-only view, which has no footer.
   */
  it("says text edits leave the date alone on a published or reserved card, with writes open", () => {
    const line =
      "Правки тексту не змінюють дату «Оновлено». Її змінює ваше підтвердження в списку тварин і будь-яка зміна фото.";
    const reserved = published({
      listing: { kind: "reserved", since: NOW, publishedAt: NOW, confirmedAt: NOW, undoable: null },
    } as Partial<KabinetAnimalView>);
    for (const view of [published(), reserved]) {
      const rendered = render(
        <AnimalForm
          initialView={view}
          editing={{ kind: "open" }}
          viewer="admin"
          shelterVisibility="visible"
          back={{ href: "/kabinet/tvaryny", label: "←" }}
          client={fakeClient(view)}
          clock={() => NOW}
        />,
      );
      expect(screen.getByText(line), view.listing.kind).toBeTruthy();
      rendered.unmount();
    }
    const cases: [string, KabinetAnimalView, AnimalFormEditing, "admin" | "support"][] = [
      [
        "a draft",
        draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>),
        { kind: "open" },
        "admin",
      ],
      ["a support view", published(), { kind: "open" }, "support"],
      ["a read-only shelter", published(), { kind: "read_only" }, "admin"],
      // Published and reserved only: an adopted or withdrawn card shows no date to keep.
      [
        "an adopted card",
        published({
          listing: { kind: "adopted", adoptedAt: NOW, showcase: { kind: "hidden" } },
        } as Partial<KabinetAnimalView>),
        { kind: "open" },
        "admin",
      ],
      [
        "a withdrawn card",
        published({
          listing: { kind: "withdrawn", withdrawnAt: NOW, reason: { code: "other", note: null } },
        } as Partial<KabinetAnimalView>),
        { kind: "open" },
        "admin",
      ],
    ];
    for (const [who, view, editing, viewer] of cases) {
      const rendered = render(
        <AnimalForm
          initialView={view}
          editing={editing}
          viewer={viewer}
          shelterVisibility="visible"
          back={{ href: "/kabinet/tvaryny", label: "←" }}
          client={fakeClient(view)}
          clock={() => NOW}
        />,
      );
      expect(screen.queryByText(line), who).toBeNull();
      expect(screen.queryByText(/COPY PENDING/), who).toBeNull();
      rendered.unmount();
    }
  });

  // One note for both hidden kinds: «поки її ще не бачать» claims nothing about verification.
  it.each(
    NOT_VISIBLE_KINDS.flatMap(([who, visibility]) =>
      WRITE_GRANTS.map(([grant, editing]) => [who, grant, visibility, editing] as const),
    ),
  )(
    "while a shelter %s has its cards hidden (writes open by %s), the last-photo note doesn't say people see the card",
    (_who, _grant, visibility, editing) => {
      renderForm(published(), { shelterVisibility: visibility, editing });
      expect(screen.queryByText("Цю картку бачать люди, тож одне фото має лишитися.")).toBeNull();
      const note = screen.getByText(LAST_PHOTO_KEPT_NOT_SHOWN);
      expect(removeButton(1).getAttribute("aria-describedby")).toBe(note.id);
    },
  );
});

describe("sections, steps and the error summary (kabinet redesign PR 3)", () => {
  it("names the five sections in the order a volunteer fills them, as tabs", () => {
    renderForm(draft());
    const tabs = within(screen.getByRole("tablist", { name: "Розділи картки" })).getAllByRole(
      "tab",
    );
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      expect.stringMatching(/^Основне/),
      expect.stringMatching(/^Фото/),
      expect.stringMatching(/^Про тварину/),
      "Здоровʼя",
      "Публікація",
    ]);
    const headings = screen
      .queryAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent?.split(" · ")[0]);
    // The tabs name their panels; no section repeats its tab as a heading.
    expect(headings).toEqual([]);
  });

  it("a read-only view has no «Публікація» section and no tab for it", () => {
    renderForm(draft(), { viewer: "support", editing: { kind: "read_only" } });
    expect(screen.queryByRole("heading", { level: 2, name: "Публікація" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Публікація" })).toBeNull();
  });

  it("on /nova the photos section is there, without a way to add one yet", () => {
    renderForm(null);
    expect(document.getElementById("photos")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /^Додати фото/ })).toBeNull();
  });

  it("a publish refused for a field puts focus on a summary that lists the problem and goes to the field", async () => {
    const user = userEvent.setup();
    const client = renderForm(
      draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>),
    );
    // Typed, not yet left: only the publish's own save meets the problem.
    fireEvent.change(screen.getByLabelText("Імʼя"), { target: { value: "Бу{" } });
    await user.click(screen.getByRole("button", { name: "Опублікувати" }));
    const summary = screen.getByRole("alert");
    await waitFor(() => expect(document.activeElement).toBe(summary));
    expect(client.calls.transition).not.toHaveBeenCalled();
    const item = within(summary).getByRole("link", {
      name: "В імені не може бути фігурних дужок.",
    });
    await user.click(item);
    expect(document.activeElement).toBe(screen.getByLabelText("Імʼя"));
  });

  it("leaving a field with a problem shows it under the field only: no summary, no focus pulled", async () => {
    const user = userEvent.setup();
    renderForm(null);
    await user.type(screen.getByLabelText("Імʼя"), "Бу{{}");
    await user.tab();
    expect(screen.getByText("В імені не може бути фігурних дужок.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.activeElement).not.toBeNull();
    expect(document.activeElement?.getAttribute("role")).not.toBe("alert");
  });

  it("the disabled «Опублікувати» opens «Публікація», where each gap is a link to its tab", async () => {
    const user = userEvent.setup();
    renderForm(draft({ sex: "male" } as Partial<KabinetAnimalView>), { reveal: false });
    await user.click(screen.getByRole("button", { name: "Опублікувати" }));
    expect(screen.getByRole("tab", { name: "Публікація" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(document.activeElement).toBe(document.getElementById("publication"));
    expect(missingItems()).toEqual([
      "Розмір (Основне)",
      "Вік (Основне)",
      "Опис (Про тварину)",
      "Фото (Фото)",
    ]);
  });

  it("a ready draft lists no gaps; a published card says who sees it, in «Публікація»", () => {
    renderForm(draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>));
    expect(screen.queryByText(/Щоб опублікувати, ще потрібно/)).toBeNull();
    expect(screen.getByText("Ті, хто шукає тварину, цю чернетку не бачать.")).toBeTruthy();
  });
});

/**
 * Save bar A: a saved card's floating pill (a bar on a phone) exists only while there is something
 * to act on (S2–S6), the line under the tabs carries the quiet states, and a draft never shows one.
 */
describe("the save pill", () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  const edit = (text = "Лагідна.") =>
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: text } });
  const pillButton = (name: string) => screen.queryByRole("button", { name });
  const deferred = (client: FakeClient) => {
    let release: (view: KabinetAnimalView) => void = () => {};
    client.calls.update.mockImplementationOnce(
      () =>
        new Promise<KabinetAnimalView>((resolve) => {
          release = resolve;
        }),
    );
    return (view: KabinetAnimalView) => release(view);
  };

  it("S1 to S2 to S3 to S4, then leaves after 4 s while the line keeps the time", async () => {
    vi.useFakeTimers();
    const card = published();
    const client = fakeClient(card);
    renderForm(card, { client });
    // S1: no pill, the quiet line says everything is saved.
    expect(pillButton(SAVE_CHANGES)).toBeNull();
    expect(screen.getAllByText("Усі зміни збережено")).toHaveLength(1);

    // S2
    edit();
    expect(screen.getAllByText("Є незбережені зміни")).toHaveLength(2);
    expect(pillButton("Скасувати")).not.toBeNull();

    // S3: both buttons are inert but stay in place.
    const release = deferred(client);
    fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    expect(screen.getAllByText("Збереження…")).toHaveLength(2);
    expect(screen.getByRole("button", { name: SAVE_CHANGES }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    expect(screen.getByRole("button", { name: "Скасувати" }).getAttribute("aria-disabled")).toBe(
      "true",
    );

    // S4
    await act(async () =>
      release({ ...card, description: { uk: "Лагідна.", en: null } } as KabinetAnimalView),
    );
    expect(screen.getAllByText("Збережено о 12:00")).toHaveLength(2);
    expect(screen.getByRole("link", { name: /^Переглянути/ })).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(3999);
    });
    expect(screen.getAllByText("Збережено о 12:00")).toHaveLength(2);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    // Back to S1 with the time kept in the line.
    expect(screen.getAllByText("Збережено о 12:00")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: /^Переглянути/ })).toBeNull();
  });

  it("holds the confirmation while focus is inside it, and gives it its time again on leaving", async () => {
    vi.useFakeTimers();
    const card = published();
    const client = fakeClient(card);
    renderForm(card, { client });
    edit();
    const release = deferred(client);
    fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    await act(async () =>
      release({ ...card, description: { uk: "Лагідна.", en: null } } as KabinetAnimalView),
    );
    const link = screen.getByRole("link", { name: /^Переглянути/ });
    act(() => {
      fireEvent.focusIn(link);
    });
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByRole("link", { name: /^Переглянути/ })).toBeTruthy();
    act(() => {
      fireEvent.focusOut(link);
    });
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.queryByRole("link", { name: /^Переглянути/ })).toBeNull();
  });

  it("a new edit replaces the confirmation with S2 at once", async () => {
    const card = published();
    const client = fakeClient(card);
    renderForm(card, { client });
    edit();
    client.calls.update.mockResolvedValueOnce({
      ...card,
      description: { uk: "Лагідна.", en: null },
    } as KabinetAnimalView);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(screen.getAllByText("Збережено о 12:00")).toHaveLength(2);
    edit("Лагідна, грається.");
    expect(screen.getAllByText("Є незбережені зміни")).toHaveLength(2);
    expect(screen.queryByRole("link", { name: /^Переглянути/ })).toBeNull();
  });

  it("S3 to S5: a refused save says how many fields to check, and «Показати» focuses the first", async () => {
    const card = published();
    const client = fakeClient(card);
    renderForm(card, { client });
    edit("");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(client.calls.update).not.toHaveBeenCalled();
    expect(screen.getAllByText("Перевірте 1 поле")).toHaveLength(2);
    expect(screen.getByRole("button", { name: SAVE_CHANGES })).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Показати" }));
    });
    expect(document.activeElement).toBe(screen.getByLabelText(/^Опис/));
  });

  it("S3 to S6: a failed save says so once, keeps the edit, and «Спробувати ще раз» repeats it", async () => {
    const card = published();
    const client = fakeClient(card);
    renderForm(card, { client });
    edit();
    client.calls.update.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(screen.getAllByText("Не вдалося зберегти")).toHaveLength(2);
    // The longer failure text of the profile editor never joins it.
    expect(screen.queryByText(/^Не збереглося/)).toBeNull();
    expect(pillButton("Скасувати")).not.toBeNull();
    client.calls.update.mockResolvedValueOnce({
      ...card,
      description: { uk: "Лагідна.", en: null },
    } as KabinetAnimalView);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Спробувати ще раз" }));
    });
    expect(client.calls.update).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Не вдалося зберегти")).toBeNull();
    expect(screen.getAllByText("Збережено о 12:00")).toHaveLength(2);
  });

  it("a conflict shows the existing conflict message and action, not the failure text", async () => {
    const card = published();
    const client = fakeClient(card);
    renderForm(card, { client });
    edit();
    client.calls.update.mockRejectedValueOnce(apiError("CONFLICT"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(screen.queryByText("Не вдалося зберегти")).toBeNull();
    expect(screen.getByRole("button", { name: "Показати поточну версію" })).toBeTruthy();
  });

  it("«Скасувати» puts the saved values back and the pill goes", () => {
    const card = published();
    renderForm(card);
    edit();
    fireEvent.click(screen.getByRole("button", { name: "Скасувати" }));
    expect((screen.getByLabelText(/^Опис/) as HTMLTextAreaElement).value).toBe(
      "Спокійна, любить гуляти.",
    );
    expect(pillButton(SAVE_CHANGES)).toBeNull();
    expect(screen.getAllByText("Усі зміни збережено")).toHaveLength(1);
  });

  it("Esc does nothing to the pill", () => {
    renderForm(published());
    edit();
    fireEvent.keyDown(screen.getByRole("button", { name: SAVE_CHANGES }), { key: "Escape" });
    expect(screen.getAllByText("Є незбережені зміни")).toHaveLength(2);
  });

  it("a draft never shows the pill: its status is the footer's line, with no save or cancel (R4)", async () => {
    const card = draft();
    const client = fakeClient(card);
    renderForm(card, { client });
    edit();
    expect(draftStatus().textContent).toBe("Є незбережені зміни");
    expect(screen.queryByRole("button", { name: /Зберегти/ })).toBeNull();
    client.calls.update.mockResolvedValueOnce({
      ...card,
      description: { uk: "Лагідна.", en: null },
    } as KabinetAnimalView);
    await act(async () => {
      leaveFieldNow();
    });
    expect(screen.getAllByText("Чернетку збережено о 12:00")).toHaveLength(1);
    expect(screen.queryByText("Збережено о 12:00")).toBeNull();
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull();
  });
});

/**
 * R4 (owner-approved redesign, 2026-11-19 §5): a draft's footer is its autosave status and one
 * «Опублікувати»; a listed card offers «Зберегти зміни» only while it has unsaved edits.
 */
describe("the footer by listing state (R4)", () => {
  const edit = (text = "Лагідна.") =>
    fireEvent.change(screen.getByLabelText(/^Опис/), { target: { value: text } });

  it("a draft has no save button; its footer's polite status goes saved, unsaved, saving, saved at", async () => {
    const card = draft();
    const client = fakeClient(card);
    renderForm(card, { client });
    expect(screen.queryByRole("button", { name: /Зберегти/ })).toBeNull();
    const status = draftStatus();
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(status.textContent).toBe("Усі зміни збережено");
    edit();
    expect(draftStatus().textContent).toBe("Є незбережені зміни");
    let release: (view: KabinetAnimalView) => void = () => {};
    client.calls.update.mockImplementationOnce(
      () =>
        new Promise<KabinetAnimalView>((resolve) => {
          release = resolve;
        }),
    );
    leaveFieldNow();
    expect(draftStatus().textContent).toBe("Збереження…");
    await act(async () => release(draft({ description: { uk: "Лагідна.", en: null } })));
    expect(draftStatus().textContent).toBe("Чернетку збережено о 12:00");
    expect(screen.queryByRole("button", { name: /Зберегти/ })).toBeNull();
  });

  it("a draft's disabled «Опублікувати» names what is missing beside it", () => {
    renderForm(draft({ sex: "male" } as Partial<KabinetAnimalView>));
    const publish = screen.getByRole("button", { name: "Опублікувати" });
    expect(publish.getAttribute("aria-disabled")).toBe("true");
    expect(publish.getAttribute("aria-describedby")).toBe("publish-reason");
    expect(document.getElementById("publish-reason")?.textContent).toBe(
      "Щоб опублікувати, ще потрібно: розмір, вік, опис і фото.",
    );
  });

  it("a ready draft's «Опублікувати» is enabled, with no reason written", () => {
    renderForm(draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>));
    const publish = screen.getByRole("button", { name: "Опублікувати" });
    expect(publish.getAttribute("aria-disabled")).toBeNull();
    expect(publish.getAttribute("aria-describedby")).toBeNull();
    expect(document.getElementById("publish-reason")).toBeNull();
  });

  it.each([
    ["published", published()],
    [
      "reserved",
      published({
        listing: {
          kind: "reserved",
          since: NOW,
          publishedAt: NOW,
          confirmedAt: NOW,
          undoable: null,
        },
      } as Partial<KabinetAnimalView>),
    ],
  ] as const)(
    "a %s card: no «Зберегти зміни» until an edit, then it saves and goes",
    async (_kind, card) => {
      const client = fakeClient(card);
      renderForm(card, { client });
      expect(screen.queryByRole("button", { name: /Зберегти/ })).toBeNull();
      expect(screen.queryByRole("button", { name: "Опублікувати" })).toBeNull();
      edit();
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
      });
      expect(client.calls.update).toHaveBeenCalledWith({
        animalId: ID,
        expectedVersion: 0,
        patch: { description: { uk: "Лагідна.", en: null } },
      });
      expect(screen.queryByRole("button", { name: SAVE_CHANGES })).toBeNull();
      expect(screen.getAllByText("Збережено о 12:00").length).toBeGreaterThan(0);
    },
  );

  it("a published card's failed save still says so and offers the retry", async () => {
    const card = published();
    const client = fakeClient(card);
    client.calls.update.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderForm(card, { client });
    edit();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(screen.getAllByText("Не вдалося зберегти").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Спробувати ще раз" })).toBeTruthy();
    expect((screen.getByLabelText(/^Опис/) as HTMLTextAreaElement).value).toBe("Лагідна.");
  });

  it("a published card's conflict still shows the conflict and «Показати поточну версію»", async () => {
    const card = published();
    const client = fakeClient(card);
    client.calls.update.mockRejectedValueOnce(apiError("CONFLICT"));
    renderForm(card, { client });
    edit();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SAVE_CHANGES }));
    });
    expect(
      screen.getAllByText(
        "Хтось змінив цю картку після того, як ви її відкрили. Ваші останні зміни не збережено. Ось поточна версія – внесіть їх ще раз.",
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Показати поточну версію" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: SAVE_CHANGES })).toBeNull();
  });

  /** Drawn, as opposed to kept for screen readers only (`sr-only`, the profile page's own rule). */
  const drawn = (text: string) =>
    screen.getAllByText(text).filter((element) => element.closest(".sr-only") === null);

  it("a listed card shows «Є незбережені зміни» once, in the pill; the line under the tabs is heard, not drawn", () => {
    renderForm(published());
    edit();
    expect(drawn("Є незбережені зміни")).toHaveLength(1);
    const heard = screen
      .getAllByRole("status")
      .find(
        (element) =>
          element.textContent === "Є незбережені зміни" && element.closest(".sr-only") !== null,
      );
    expect(heard?.getAttribute("aria-live")).toBe("polite");
  });

  it("a draft shows its status once, in the footer", () => {
    renderForm(draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>));
    edit("Інший опис.");
    expect(drawn("Є незбережені зміни")).toHaveLength(1);
    expect(screen.getAllByText("Є незбережені зміни")).toHaveLength(1);
  });

  it("a draft that can't publish shows the reason in place of the status text, which stays a live region", () => {
    renderForm(draft({ sex: "male" } as Partial<KabinetAnimalView>));
    const reason = "Щоб опублікувати, ще потрібно: розмір, вік, опис і фото.";
    expect(drawn(reason)).toHaveLength(1);
    expect(draftStatus().textContent).toBe("Усі зміни збережено");
    expect(draftStatus().getAttribute("aria-live")).toBe("polite");
    expect(drawn("Усі зміни збережено")).toHaveLength(0);
  });

  it("pressing the disabled «Опублікувати» repeats the reason for screen readers, not on screen", async () => {
    const user = userEvent.setup();
    renderForm(draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>), {
      publishGate: { kind: "blocked", why: "application" },
    });
    const why = "Опублікувати можна після перевірки притулку.";
    await user.click(screen.getByRole("button", { name: "Опублікувати" }));
    expect(formStatus().textContent).toBe(why);
    expect(drawn(why)).toHaveLength(1);
  });
});

describe("a shelter with no adopter contact (owner, 2026-11-19)", () => {
  const WHY = "Додайте хоча б один контакт, щоб люди могли вам написати.";

  it("disables «Опублікувати», says why, links to the contacts tab, and never publishes", async () => {
    const user = userEvent.setup();
    const client = renderForm(
      draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>),
      { publishGate: { kind: "blocked", why: "no_contact" } },
    );
    const publish = screen.getByRole("button", { name: "Опублікувати" });
    expect(publish.getAttribute("aria-disabled")).toBe("true");
    // The sentence and its link sit beside the button, in the footer (R4).
    expect(publish.getAttribute("aria-describedby")).toBe("publish-reason");
    expect(document.getElementById("publish-reason")?.textContent).toBe(WHY);
    const bar = publish.closest("[data-bottom-bar]") as HTMLElement;
    expect(within(bar).getByRole("link", { name: "Додати контакт" }).getAttribute("href")).toBe(
      "/kabinet/prytulok?tab=kontakty",
    );
    await user.click(publish);
    expect(client.calls.transition).not.toHaveBeenCalled();
    expect(formStatus().textContent).toBe(WHY);
  });

  it("says why when the server refuses the publish for want of a contact", async () => {
    const user = userEvent.setup();
    const ready = draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>);
    const client = fakeClient(ready);
    client.calls.transition.mockRejectedValueOnce(apiError("CONTACT_REQUIRED"));
    renderForm(ready, { client });
    await user.click(screen.getByRole("button", { name: "Опублікувати" }));
    expect(await screen.findByText(WHY)).toBeTruthy();
  });
});

describe("a shelter still in application (D2, D5)", () => {
  const BLOCKED: PublishGate = { kind: "blocked", why: "application" };
  const WHY = "Опублікувати можна після перевірки притулку.";

  it("keeps «Опублікувати» focusable but disabled, described by why, and never publishes", async () => {
    const user = userEvent.setup();
    const client = renderForm(
      draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>),
      {
        publishGate: BLOCKED,
      },
    );
    const publish = screen.getByRole("button", { name: "Опублікувати" });
    expect(publish.getAttribute("aria-disabled")).toBe("true");
    // Written beside the button (R4), ahead of any gap: this form can't fix it.
    expect(publish.getAttribute("aria-describedby")).toBe("publish-reason");
    expect(document.getElementById("publish-reason")?.textContent).toBe(WHY);
    await user.click(publish);
    expect(client.calls.transition).not.toHaveBeenCalled();
    expect(formStatus().textContent).toBe(WHY);
  });

  it("says why when the server refuses the publish (approval not yet given)", async () => {
    const user = userEvent.setup();
    const client = fakeClient(
      draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>),
    );
    client.calls.transition.mockRejectedValueOnce(
      apiError("AWAITING_APPROVAL", { action: "publish" }),
    );
    renderForm(draft({ ...complete, photos: [PHOTO] } as Partial<KabinetAnimalView>), { client });
    await user.click(screen.getByRole("button", { name: "Опублікувати" }));
    expect(await screen.findByText(WHY)).toBeTruthy();
  });

  it("a new card past the 30-draft cap says so, and stops saving itself", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const client = fakeClient(null);
    client.calls.createDraft.mockRejectedValue(apiError("DRAFT_LIMIT_REACHED", { max: 30 }));
    renderForm(null, { client });
    fireEvent.change(screen.getByLabelText("Імʼя"), { target: { value: "Ластівка" } });
    fireEvent.click(within(screen.getByRole("group", { name: "Вид" })).getByLabelText("Собака"));
    await act(async () => {
      leaveFieldNow();
    });
    expect(screen.getByText("До перевірки можна додати не більше 30 чернеток.")).toBeTruthy();
    const asked = client.calls.createDraft.mock.calls.length;
    // A changed field would restart the wait; the refusal must not, or it repeats every 10 s.
    fireEvent.change(screen.getByLabelText("Імʼя"), { target: { value: "Ластівочка" } });
    await act(async () => {
      vi.advanceTimersByTime(20_000);
    });
    expect(client.calls.createDraft).toHaveBeenCalledTimes(asked);
  });
});

describe("«Де зараз тварина» (owner, 2026-11-18)", () => {
  const IN_KYIV: AnimalFormLocation = { shelterCityName: "Київ", ownCity: null };

  it("«В іншому місті», a city picked, the field left: the save sends the location", async () => {
    const client = renderForm(draft(), { location: IN_KYIV });
    const user = userEvent.setup();
    expect(
      (screen.getByRole("radio", { name: "У місті притулку (Київ)" }) as HTMLInputElement).checked,
    ).toBe(true);
    await user.click(screen.getByRole("radio", { name: "В іншому місті" }));
    await user.type(screen.getByRole("combobox", { name: /Населений пункт/ }), "Бров");
    await user.click(await screen.findByRole("option", { name: /м\. Бровари/ }));
    await leaveField();
    await waitFor(() => expect(client.calls.update).toHaveBeenCalledTimes(1));
    expect(client.calls.update.mock.calls[0]?.[0]).toEqual({
      animalId: ID,
      expectedVersion: 0,
      patch: { location: { kind: "own_city", cityId: BROVARY } },
    });
  });

  it("a new animal: createDraft first, then the patch carries the location", async () => {
    const client = renderForm(null, { location: IN_KYIV });
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Імʼя"), "Ластівка");
    await user.click(within(screen.getByRole("group", { name: "Вид" })).getByLabelText("Собака"));
    await user.click(screen.getByRole("radio", { name: "В іншому місті" }));
    await user.type(screen.getByRole("combobox", { name: /Населений пункт/ }), "Бров");
    await user.click(await screen.findByRole("option", { name: /м\. Бровари/ }));
    await leaveField();
    await waitFor(() => expect(client.calls.update).toHaveBeenCalledTimes(1));
    expect(client.calls.createDraft).toHaveBeenCalledWith({ name: "Ластівка", species: "dog" });
    expect(client.calls.update.mock.calls[0]?.[0]).toEqual({
      animalId: ID,
      expectedVersion: 0,
      patch: { location: { kind: "own_city", cityId: BROVARY } },
    });
  });

  it("«В іншому місті» with no city picked is not saved, and says why", async () => {
    const client = renderForm(draft(), { location: IN_KYIV });
    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: "В іншому місті" }));
    await user.click(document.getElementById("animal-location-city") as HTMLElement);
    await user.tab();
    expect(client.calls.update).not.toHaveBeenCalled();
    expect(screen.getAllByText("Оберіть населений пункт зі списку").length).toBeGreaterThan(0);
    expect(draftStatus().textContent).toBe("Перевірте 1 поле");
  });

  it("a stored own city shows by name; back to the shelter's city sends shelter_city", async () => {
    const client = renderForm(draft({ location: { kind: "own_city", cityId: BROVARY } }), {
      location: { shelterCityName: "Київ", ownCity: { value: BROVARY, label: "м. Бровари" } },
    });
    const user = userEvent.setup();
    expect(
      (screen.getByRole("radio", { name: "В іншому місті" }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(screen.getByDisplayValue("м. Бровари")).toBeTruthy();
    await user.click(screen.getByRole("radio", { name: "У місті притулку (Київ)" }));
    await leaveField();
    await waitFor(() => expect(client.calls.update).toHaveBeenCalledTimes(1));
    expect(client.calls.update.mock.calls[0]?.[0]).toMatchObject({
      patch: { location: { kind: "shelter_city" } },
    });
  });

  it("without the page's labels, no section is shown", () => {
    renderForm(draft());
    expect(screen.queryByRole("radiogroup", { name: "Де зараз тварина" })).toBeNull();
  });
});
