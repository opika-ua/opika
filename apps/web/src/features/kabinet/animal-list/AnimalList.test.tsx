import type { KabinetAnimalView, KabinetCursor, KabinetShelterView } from "@opika/contracts";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { KabinetAnimalListClient } from "../../../api/kabinet-browser-client";
import type { AnimalFormEditing } from "../animal-form/AnimalForm";
import { AnimalList } from "./AnimalList";
import type { AnimalListPageData, AnimalRow } from "./list-model";

/**
 * K2's list, behaviour only (Test logic, not looks). Every Ukrainian string
 * asserted here is Oleksii's, transcribed from his files (`k2-copy-uk.md`,
 * 2026-10-18, and the K3, K4 and R-UI files it reuses) or from the card spec
 * and its approval (2026-11-12), never read from `uk.ts`. The API is a fake client with the browser client's shape; what
 * the server does with each call is `handlers.test.ts`'s and
 * `listing-moves-table.test.ts`'s (#126).
 */

const NOW = new Date("2026-10-18T09:00:00.000Z");
const DAY = 86_400_000;
const OLD = new Date(NOW.getTime() - 40 * DAY);
const PHOTO = { storageKey: "/photos/1.jpg", width: 1600, height: 2000, alt: null };
const AGE = { kind: "declared_bucket", bucket: "young", declaredAt: new Date("2026-09-01") };

const idOf = (n: number) => `a1000000-0000-4000-8000-00000000000${n}` as AnimalRow["id"];

const row = (n: number, overrides: Partial<AnimalRow>): AnimalRow =>
  ({
    id: idOf(n),
    name: "Без імені",
    species: "dog",
    sex: "male",
    size: "medium",
    age: AGE,
    listing: { kind: "draft" },
    lastUpdatedAt: NOW,
    coverPhoto: PHOTO,
    freshness: null,
    publishGaps: [],
    ...overrides,
  }) as AnimalRow;

const PUBLISHED = row(1, {
  name: "Рекс",
  listing: { kind: "published", publishedAt: OLD, confirmedAt: OLD, undoable: null },
  freshness: { kind: "stale", confirmedAt: OLD, ageDays: 40 },
});
const RESERVED = row(2, {
  name: "Мурка",
  species: "cat",
  sex: "female",
  size: "small",
  listing: {
    kind: "reserved",
    since: NOW,
    publishedAt: OLD,
    confirmedAt: new Date(NOW.getTime() - 3 * DAY),
    undoable: null,
  },
  freshness: { kind: "fresh", confirmedAt: new Date(NOW.getTime() - 3 * DAY), ageDays: 3 },
});
const READY_DRAFT = row(3, { name: "Ластівка" });
const GAPPY_DRAFT = row(4, {
  name: "Сірко",
  sex: "unknown",
  size: null,
  age: null,
  coverPhoto: null,
  publishGaps: [{ kind: "size" }, { kind: "age" }, { kind: "description" }, { kind: "photo" }],
} as Partial<AnimalRow>);
const ADOPTED = row(5, {
  name: "Бім",
  listing: {
    kind: "adopted",
    adoptedAt: new Date("2026-09-12T10:00:00Z"),
    showcase: { kind: "hidden" },
  },
});
const WITHDRAWN = row(6, {
  name: "Дуся",
  listing: {
    kind: "withdrawn",
    withdrawnAt: new Date("2026-10-02T10:00:00Z"),
    reason: { code: "transferred", note: null },
  },
});

const COUNTS = { draft: 2, published: 1, reserved: 1, adopted: 1, withdrawn: 1 };
const FIRST: AnimalListPageData = {
  items: [PUBLISHED, RESERVED, READY_DRAFT, GAPPY_DRAFT, ADOPTED, WITHDRAWN],
  nextCursor: null,
  counts: COUNTS,
  staleCount: 1,
};

/** The animal a call answers: the row's facts with a new listing. */
const viewOf = (from: AnimalRow, listing: KabinetAnimalView["listing"]): KabinetAnimalView =>
  ({
    location: { kind: "shelter_city" },
    id: from.id,
    name: from.name,
    species: from.species,
    sex: from.sex,
    size: from.size,
    coatLength: null,
    age: from.age,
    description: { uk: "Опис", en: null },
    photos: from.coverPhoto === null ? [] : [from.coverPhoto],
    photoCrops: [],
    vaccination: { source: "shelter_declared", state: "unknown", declaredAt: NOW },
    spayNeuter: { source: "shelter_declared", state: "unknown", declaredAt: NOW },
    documentReadiness: { kind: "unknown" },
    temperament: [],
    colour: null,
    medicalNotes: null,
    listing,
    publicLocation: null,
    createdAt: NOW,
    lastUpdatedAt: from.lastUpdatedAt,
    version: 1,
  }) as KabinetAnimalView;

const apiError = (code: string, data?: unknown) => Object.assign(new Error(code), { code, data });

type Fn = ReturnType<typeof vi.fn>;
type Handlers = Partial<
  Record<
    "list" | "byId" | "transition" | "confirm" | "undoConfirm" | "deleteDraft" | "resume",
    (input: never) => Promise<unknown>
  >
>;

function fakeClient(handlers: Handlers = {}) {
  const calls = {
    list: vi.fn(handlers.list ?? (async () => FIRST)),
    byId: vi.fn(handlers.byId ?? (async () => viewOf(PUBLISHED, PUBLISHED.listing))),
    transition: vi.fn(handlers.transition ?? (async () => viewOf(PUBLISHED, PUBLISHED.listing))),
    confirm: vi.fn(handlers.confirm ?? (async () => ({}))),
    undoConfirm: vi.fn(handlers.undoConfirm ?? (async () => ({}))),
    deleteDraft: vi.fn(handlers.deleteDraft ?? (async () => ({}))),
    resume: vi.fn(handlers.resume ?? (async () => ({}))),
  } satisfies Record<string, Fn>;
  const client = {
    shelter: {
      animals: {
        list: calls.list,
        byId: calls.byId,
        transition: calls.transition,
        confirm: calls.confirm,
        undoConfirm: calls.undoConfirm,
        deleteDraft: calls.deleteDraft,
      },
      profile: { resume: calls.resume },
    },
  } as unknown as KabinetAnimalListClient;
  return { client, calls };
}

const VERIFIED = { status: "verified", since: new Date("2025-03-14T10:00:00Z") } as const;
const shelterIn = (
  verification: KabinetShelterView["verification"],
  earlyListing: KabinetShelterView["earlyListing"] = { kind: "none" },
) =>
  ({
    id: "51000000-0000-4000-8000-000000000001",
    displayName: "Притулок «Домівка»",
    verification,
    earlyListing,
  }) as unknown as KabinetShelterView;

const OPEN: AnimalFormEditing = { kind: "open" };

function renderList({
  first = FIRST,
  verification = VERIFIED,
  earlyListing = { kind: "none" },
  editing = OPEN,
  viewer = "admin",
  handlers = {},
  clock = () => NOW,
}: {
  first?: AnimalListPageData;
  verification?: KabinetShelterView["verification"];
  earlyListing?: KabinetShelterView["earlyListing"];
  editing?: AnimalFormEditing;
  viewer?: "admin" | "support";
  handlers?: Handlers;
  clock?: () => Date;
} = {}) {
  const { client, calls } = fakeClient(handlers);
  render(
    <AnimalList
      shelter={shelterIn(verification, earlyListing)}
      first={first}
      viewer={viewer}
      editing={editing}
      client={client}
      clock={clock}
    />,
  );
  return calls;
}

const rowOf = (name: string) => screen.getByRole("listitem", { name });
const inRow = (name: string) => within(rowOf(name));
const moreOf = (name: string) => inRow(name).getByRole("button", { name: `Інші дії: ${name}` });
const statusOf = (name: string) => inRow(name).getByRole("button", { name: /^Статус: / });
/** The card's ⋯. */
const openMenu = async (name: string) => {
  await userEvent.click(moreOf(name));
};
/** The card's status chip, which opens the moves the FSM allows from its state. */
const openStatus = async (name: string) => {
  await userEvent.click(statusOf(name));
};
/** «Повернути в чернетки» from the withdrawn card's status menu. */
const restoreDusia = async () => {
  await openStatus("Дуся");
  await userEvent.click(screen.getByRole("button", { name: "Повернути в чернетки" }));
};
/** The line a card control sits in: the freshness line or the action row. */
const lineOf = (control: HTMLElement) => control.parentElement as HTMLElement;
/** A card's facts, item by item: the first `InlineList` in the card. */
const factsOf = (name: string) =>
  Array.from(rowOf(name).querySelectorAll(".inline-list")[0]?.children[0]?.children ?? []).map(
    (item) => item.textContent,
  );
/** The freshness line: the date and, when fresh, the confirm link, drawn as one `InlineList`. */
const freshnessLineOf = (control: HTMLElement) => control.closest(".inline-list") as HTMLElement;
const statusText = () => screen.getByRole("status").textContent;
const alertText = () =>
  screen
    .getAllByRole("alert")
    .map((node) => node.textContent)
    .join(" ");

afterEach(() => {
  vi.useRealTimers();
});

describe("the page: header, rows, order note", () => {
  it("the title, the caption counting every card, and «Додати тварину» to K3's create page", async () => {
    renderList();
    expect(screen.getByRole("heading", { level: 1, name: "Тварини" })).toBeTruthy();
    // The separator is drawn (`InlineList`), so the name and the count are text of their own.
    expect(screen.getByText("Притулок «Домівка»")).toBeTruthy();
    expect(screen.getByText("6 карток")).toBeTruthy();
    expect(screen.queryByText(/Домівка» ·/)).toBeNull();
    expect(screen.getByRole("link", { name: "Додати тварину" }).getAttribute("href")).toBe(
      "/kabinet/tvaryny/nova",
    );
    // The order note sits behind a «?» button, closed until pressed.
    const NOTE =
      "У галереї картки впорядковані за датою: відвідувач сам обирає, спочатку найсвіжіші чи ті, хто чекає найдовше (серед карток, оновлених за останні 30 днів). Змінити порядок або підняти картку тут не можна.";
    expect(screen.queryByText(NOTE)).toBeNull();
    const info = screen.getByRole("button", { name: "Як впорядковано список" });
    expect(info.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(info);
    expect(info.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(NOTE)).toBeTruthy();
    // It opens in a card of its own, not in the page's flow.
    expect(screen.getByText(NOTE).closest("header")).toBeNull();
  });

  it("each row: the name, the status chip, the meta line and the line that says where it stands", () => {
    renderList();
    expect(inRow("Рекс").getByText("Опубліковано")).toBeTruthy();
    // The facts are one line whose separators are drawn (`InlineList`), never text.
    expect(factsOf("Рекс")).toEqual(["Собака", "хлопчик", "молодий", "середній"]);
    expect(inRow("Рекс").getByText("Оновлено 40 днів тому")).toBeTruthy();
    expect(inRow("Мурка").getByText("Домовляються")).toBeTruthy();
    expect(factsOf("Мурка")).toEqual(["Кіт", "дівчинка", "молода", "мала"]);
    expect(factsOf("Сірко")).toEqual(["Собака", "стать не вказана"]);
    expect(inRow("Сірко").getByText("Ті, хто шукає тварину, цю чернетку не бачать.")).toBeTruthy();
    expect(inRow("Бім").getByText("Удома з 12 вересня")).toBeTruthy();
    expect(
      inRow("Дуся").getByText("Знято з показу 2 жовтня · переведено до іншого притулку"),
    ).toBeTruthy();
  });
});

/**
 * Review of #129, note 5: the mock's 72px thumbnail, the card's cover photo
 * (the row view's `coverPhoto`), decorative; no image for a card without one.
 */
describe("the row's thumbnail", () => {
  it("a card with a photo shows its cover; one without shows no image", () => {
    renderList();
    const cover = rowOf("Ластівка").querySelector("img");
    expect(cover).not.toBeNull();
    expect(cover?.getAttribute("alt")).toBe("");
    expect(decodeURIComponent(cover?.getAttribute("src") ?? "")).toContain("/photos/1.jpg");
    expect(rowOf("Сірко").querySelector("img")).toBeNull();
  });

  it("the photo link stays out of the tab order and out of the accessibility tree", () => {
    renderList();
    const photoLink = rowOf("Рекс").querySelector("a[aria-hidden='true']");
    expect(photoLink?.getAttribute("tabindex")).toBe("-1");
  });
});

describe("filters and counts (N3)", () => {
  it("one tab per kind with its inventory count, «Усі» selected", () => {
    renderList();
    const chips = within(screen.getByRole("tablist", { name: "Показати" })).getAllByRole("tab");
    expect(chips.map((chip) => chip.getAttribute("aria-label"))).toEqual([
      "Усі · 6",
      "Чернетки · 2",
      "Опубліковано · 1",
      "Домовляються · 1",
      "Удома · 1",
      "Знято з показу · 1",
    ]);
    expect(chips.map((chip) => chip.getAttribute("aria-selected"))).toEqual([
      "true",
      "false",
      "false",
      "false",
      "false",
      "false",
    ]);
  });

  it("a chip asks the server for that kind and shows its answer", async () => {
    const calls = renderList({
      handlers: {
        list: async () => ({ ...FIRST, items: [READY_DRAFT, GAPPY_DRAFT] }),
      },
    });
    await userEvent.click(screen.getByRole("tab", { name: "Чернетки · 2" }));
    expect(calls.list).toHaveBeenCalledWith({
      filter: { kind: "listing", listing: "draft" },
      cursor: null,
      limit: 50,
    });
    expect(screen.getByRole("tab", { name: "Чернетки · 2" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(screen.queryByRole("listitem", { name: "Рекс" })).toBeNull();
    expect(rowOf("Ластівка")).toBeTruthy();
  });

  it("a group with no cards says so", async () => {
    renderList({ handlers: { list: async () => ({ ...FIRST, items: [] }) } });
    await userEvent.click(screen.getByRole("tab", { name: "Удома · 1" }));
    expect(screen.getByText("У цій групі поки немає карток.")).toBeTruthy();
  });

  /** Two chips in quick succession: the later one's answer wins, whatever order they arrive in. */
  it("a chip's late answer doesn't overwrite the chip chosen after it", async () => {
    let draftsAnswer: (page: AnimalListPageData) => void = () => {};
    renderList({
      handlers: {
        list: (input: { filter: { kind: string; listing?: string } }) =>
          input.filter.kind === "listing" && input.filter.listing === "draft"
            ? new Promise<AnimalListPageData>((resolve) => {
                draftsAnswer = resolve;
              })
            : Promise.resolve({ ...FIRST, items: [PUBLISHED] }),
      } as Handlers,
    });
    await userEvent.click(screen.getByRole("tab", { name: "Чернетки · 2" }));
    await userEvent.click(screen.getByRole("tab", { name: "Опубліковано · 1" }));
    expect(rowOf("Рекс")).toBeTruthy();
    await act(async () => {
      draftsAnswer({ ...FIRST, items: [READY_DRAFT, GAPPY_DRAFT] });
    });
    expect(rowOf("Рекс")).toBeTruthy();
    expect(screen.queryByRole("listitem", { name: "Ластівка" })).toBeNull();
    expect(
      screen.getByRole("tab", { name: "Опубліковано · 1" }).getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("a list that fails to load says so, and «Спробувати ще раз» asks again", async () => {
    let fail = true;
    const calls = renderList({
      handlers: {
        list: async () => {
          if (fail) throw new TypeError("Failed to fetch");
          return FIRST;
        },
      },
    });
    await userEvent.click(screen.getByRole("tab", { name: "Опубліковано · 1" }));
    expect(
      screen.getByText("Список не завантажився. Перевірте зʼєднання і спробуйте ще раз."),
    ).toBeTruthy();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Спробувати ще раз" }));
    expect(calls.list).toHaveBeenCalledTimes(2);
    expect(rowOf("Рекс")).toBeTruthy();
  });
});

describe("the stale strip (N5, the card spec's rule 10)", () => {
  it("names how many, with the caption while the shelter is verified", () => {
    renderList();
    expect(screen.getByText("1 картка давно не оновлювалась")).toBeTruthy();
    expect(
      screen.getByText(
        "Ті, хто шукає тварину, бачать на них давню дату. Якщо нічого не змінилося, достатньо натиснути «Ще шукає» чи «Ще домовляються».",
      ),
    ).toBeTruthy();
  });

  /** Intl plural rules: the noun and the verb agree at each boundary (1, 2, 5, 11, 21). */
  it.each([
    [1, "1 картка давно не оновлювалась"],
    [2, "2 картки давно не оновлювались"],
    [5, "5 карток давно не оновлювались"],
    [11, "11 карток давно не оновлювались"],
    [21, "21 картка давно не оновлювалась"],
  ])("%i: «%s»", (staleCount, line) => {
    renderList({ first: { ...FIRST, staleCount } });
    expect(screen.getByRole("region", { name: line })).toBeTruthy();
  });

  it("«Показати» opens the server's stale filter; «Показати всі» leaves it", async () => {
    const calls = renderList({
      first: { ...FIRST, staleCount: 3 },
      handlers: { list: async () => ({ ...FIRST, items: [PUBLISHED], staleCount: 3 }) },
    });
    await userEvent.click(screen.getByRole("button", { name: "Показати" }));
    expect(calls.list).toHaveBeenLastCalledWith({
      filter: { kind: "stale" },
      cursor: null,
      limit: 50,
    });
    expect(screen.queryByRole("listitem", { name: "Мурка" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Показати всі" }));
    expect(calls.list).toHaveBeenLastCalledWith({
      filter: { kind: "all" },
      cursor: null,
      limit: 50,
    });
  });

  /** Review of #129, note 6: the region is named by his sentence, not by a button's label. */
  it("the strip is a region named by its own sentence", () => {
    renderList();
    const strip = screen.getByRole("region", { name: "1 картка давно не оновлювалась" });
    const show = within(strip).getByRole("button", { name: "Показати" });
    // «Показати» is described by the sentence, so it is never a bare «Show» out of context.
    expect(show.getAttribute("aria-describedby")).toBe(
      within(strip).getByText("1 картка давно не оновлювалась").id,
    );
    expect(screen.queryByRole("region", { name: "Показати всі" })).toBeNull();
  });

  it("no stale cards, no strip", () => {
    renderList({ first: { ...FIRST, staleCount: 0 } });
    expect(screen.queryByText(/давно не оновлювал/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Показати" })).toBeNull();
  });
});

const RESERVED_REX = {
  kind: "reserved",
  since: NOW,
  publishedAt: OLD,
  confirmedAt: OLD,
  undoable: null,
} as const;

describe("listing moves: each request, and its refusal", () => {
  it("«Домовляються» reserves at once: the request, the card in place, his line in a toast, the counts read again", async () => {
    const calls = renderList({
      handlers: { transition: async () => viewOf(PUBLISHED, RESERVED_REX) },
    });
    await openStatus("Рекс");
    await userEvent.click(screen.getByRole("button", { name: "Домовляються" }));
    expect(calls.transition).toHaveBeenCalledWith({
      animalId: PUBLISHED.id,
      event: { type: "reserve" },
    });
    expect(screen.getByText("Рекс: почали домовлятися.")).toBeTruthy();
    expect(statusOf("Рекс").textContent).toBe("Домовляються");
    // Commitment #7: a reserve keeps the confirmation, so the card keeps its date.
    expect(inRow("Рекс").getByText("Оновлено 40 днів тому")).toBeTruthy();
    expect(calls.list).toHaveBeenCalledWith({ filter: { kind: "all" }, cursor: null, limit: 1 });
  });

  it("reserve, then the toast's «Скасувати»: the reverse move, and the card is published again", async () => {
    const calls = renderList({
      handlers: {
        transition: async (input: { event: { type: string } }) =>
          input.event.type === "reserve"
            ? viewOf(PUBLISHED, RESERVED_REX)
            : viewOf(PUBLISHED, PUBLISHED.listing),
      } as Handlers,
    });
    await openStatus("Рекс");
    await userEvent.click(screen.getByRole("button", { name: "Домовляються" }));
    await userEvent.click(screen.getByRole("button", { name: "Скасувати" }));
    expect(calls.transition).toHaveBeenLastCalledWith({
      animalId: PUBLISHED.id,
      event: { type: "release" },
    });
    expect(statusOf("Рекс").textContent).toBe("Опубліковано");
    expect(screen.getByText("Рекс: знову шукає дім.")).toBeTruthy();
    // The undo's own toast offers no second undo.
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(statusOf("Рекс")));
  });

  it("on a status tab, a moved card leaves it, and the undo brings it back to its place (spec rule 3)", async () => {
    renderList({
      handlers: {
        list: async () => ({ ...FIRST, items: [PUBLISHED] }),
        transition: async (input: { event: { type: string } }) =>
          input.event.type === "reserve"
            ? viewOf(PUBLISHED, RESERVED_REX)
            : viewOf(PUBLISHED, PUBLISHED.listing),
      } as Handlers,
    });
    await userEvent.click(screen.getByRole("tab", { name: "Опубліковано · 1" }));
    await openStatus("Рекс");
    await userEvent.click(screen.getByRole("button", { name: "Домовляються" }));
    expect(screen.queryByRole("listitem", { name: "Рекс" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Скасувати" }));
    expect(statusOf("Рекс").textContent).toBe("Опубліковано");
  });

  it("a move the card no longer allows: his «змінилася в іншому вікні»", async () => {
    renderList({
      handlers: { transition: async () => Promise.reject(apiError("ILLEGAL_TRANSITION")) },
    });
    await openStatus("Рекс");
    await userEvent.click(screen.getByRole("button", { name: "Домовляються" }));
    expect(alertText()).toContain(
      "Картка змінилася в іншому вікні. Оновіть сторінку, щоб побачити поточну версію.",
    );
    expect(statusOf("Рекс").textContent).toBe("Опубліковано");
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull();
  });

  it("«Опубліковано» on a reserved card releases; a missing card is his not-found sentence", async () => {
    const calls = renderList({
      handlers: { transition: async () => Promise.reject(apiError("NOT_FOUND")) },
    });
    await openStatus("Мурка");
    await userEvent.click(screen.getByRole("button", { name: "Опубліковано" }));
    expect(calls.transition).toHaveBeenCalledWith({
      animalId: RESERVED.id,
      event: { type: "release" },
    });
    expect(alertText()).toContain(
      "Цієї тварини немає у вашому списку: картку видалено або посилання неправильне.",
    );
  });

  it("«Повернути в чернетки» (the withdrawn card's status menu) restores at once, with no undo", async () => {
    const calls = renderList({
      handlers: { transition: async () => viewOf(WITHDRAWN, { kind: "draft" }) },
    });
    await restoreDusia();
    expect(calls.transition).toHaveBeenCalledWith({
      animalId: WITHDRAWN.id,
      event: { type: "restore_to_draft" },
    });
    expect(statusText()).toBe("Дуся: повернуто в чернетки.");
    expect(inRow("Дуся").getByText("Чернетка")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull();
  });

  it("too many actions: his rate-limit sentence", async () => {
    renderList({
      handlers: { transition: async () => Promise.reject(apiError("TOO_MANY_REQUESTS")) },
    });
    await restoreDusia();
    expect(alertText()).toContain(
      "Забагато дій за короткий час. Зачекайте хвилину й спробуйте ще раз.",
    );
  });

  it("no answer at all: the row is read again, and a move that landed is reported as done", async () => {
    const calls = renderList({
      handlers: {
        transition: async () => Promise.reject(new TypeError("Failed to fetch")),
        byId: async () => viewOf(WITHDRAWN, { kind: "draft" }),
      },
    });
    await restoreDusia();
    expect(calls.byId).toHaveBeenCalledWith({ animalId: WITHDRAWN.id });
    expect(statusText()).toBe("Дуся: повернуто в чернетки.");
  });

  it("no answer, and the re-read shows nothing moved: his «Не вдалося»", async () => {
    renderList({
      handlers: {
        transition: async () => Promise.reject(new TypeError("Failed to fetch")),
        byId: async () => viewOf(WITHDRAWN, WITHDRAWN.listing),
      },
    });
    await restoreDusia();
    expect(alertText()).toContain("Не вдалося. Перевірте зʼєднання і спробуйте ще раз.");
  });
});

describe("publishing from the list", () => {
  it.each([
    ["verified", VERIFIED, "Опубліковано. Тепер картку бачать ті, хто шукає тварину."],
    [
      "pending",
      { status: "pending", since: NOW } as const,
      "Опубліковано. Ті, хто шукає тварину, побачать картку, щойно притулок пройде перевірку.",
    ],
    [
      "paused",
      {
        status: "paused",
        since: NOW,
        reason: { code: "relocation", note: null },
      } as const,
      "Опубліковано. Цю картку зараз ніхто не бачить.",
    ],
  ])(
    "a ready draft publishes; a %s shelter hears only what is true for it (his answer 5)",
    async (_s, verification, line) => {
      const calls = renderList({
        verification,
        handlers: {
          transition: async () =>
            viewOf(READY_DRAFT, {
              kind: "published",
              publishedAt: NOW,
              confirmedAt: NOW,
              undoable: null,
            }),
        },
      });
      await userEvent.click(inRow("Ластівка").getByRole("button", { name: "Опублікувати" }));
      expect(calls.transition).toHaveBeenCalledWith({
        animalId: READY_DRAFT.id,
        event: { type: "publish" },
      });
      expect(statusText()).toBe(line);
    },
  );

  it("a draft with gaps: «Опублікувати» stays focusable but does nothing, the gaps written next to it", async () => {
    const calls = renderList();
    const button = inRow("Сірко").getByRole("button", { name: "Опублікувати" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(
      inRow("Сірко").getByText("Щоб опублікувати, ще потрібно: розмір, вік, опис і фото."),
    ).toBeTruthy();
    expect(button).toHaveProperty("disabled", false);
    await userEvent.click(button);
    expect(calls.transition).not.toHaveBeenCalled();
  });

  it("the server's gaps, if it finds any: his «Щоб опублікувати…» with them", async () => {
    renderList({
      handlers: {
        transition: async () =>
          Promise.reject(apiError("PUBLISH_REQUIREMENTS_UNMET", { gaps: [{ kind: "photo" }] })),
      },
    });
    await userEvent.click(inRow("Ластівка").getByRole("button", { name: "Опублікувати" }));
    expect(alertText()).toContain("Щоб опублікувати, ще потрібно: фото.");
  });
});

describe("the «Уже вдома» page switch (owner, 2026-11-30)", () => {
  it("unticked in the dialog, the adoption is sent hidden", async () => {
    const calls = renderList({
      handlers: {
        transition: async () =>
          viewOf(RESERVED, { kind: "adopted", adoptedAt: NOW, showcase: { kind: "hidden" } }),
      },
    });
    await openStatus("Мурка");
    await userEvent.click(screen.getByRole("button", { name: "Уже вдома…" }));
    const dialog = screen.getByRole("dialog", { name: "Мурка уже вдома?" });
    await userEvent.click(
      within(dialog).getByRole("checkbox", { name: "Показати на сторінці «Уже вдома»" }),
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Так, удома" }));
    expect(calls.transition).toHaveBeenCalledWith({
      animalId: RESERVED.id,
      event: { type: "adopt", showcase: "hidden" },
    });
    expect(inRow("Мурка").getByText("Не показується на «Уже вдома»")).toBeTruthy();
  });

  it("an adopted card says where it stands, and its button sends set_showcase", async () => {
    const calls = renderList({
      handlers: {
        transition: async () =>
          viewOf(ADOPTED, {
            kind: "adopted",
            adoptedAt: new Date("2026-09-12T10:00:00Z"),
            showcase: { kind: "shown", since: NOW },
          }),
      },
    });
    expect(inRow("Бім").getByText("Не показується на «Уже вдома»")).toBeTruthy();
    await userEvent.click(
      inRow("Бім").getByRole("button", { name: "Показати на «Уже вдома»: Бім" }),
    );
    expect(calls.transition).toHaveBeenCalledWith({
      animalId: ADOPTED.id,
      event: { type: "set_showcase", showcase: "shown" },
    });
    expect(statusText()).toBe("Бім: показано на «Уже вдома».");
    expect(inRow("Бім").getByText("На сторінці «Уже вдома»")).toBeTruthy();
    expect(inRow("Бім").getByRole("button", { name: "Приховати з «Уже вдома»: Бім" })).toBeTruthy();
  });

  it("no other card has the switch", () => {
    renderList();
    for (const name of ["Рекс", "Мурка", "Ластівка", "Сірко", "Дуся"]) {
      expect(inRow(name).queryByRole("button", { name: /«Уже вдома»:/ })).toBeNull();
    }
  });

  it("the support view sees where the card stands but no switch", () => {
    renderList({ viewer: "support" });
    expect(inRow("Бім").getByText("Не показується на «Уже вдома»")).toBeTruthy();
    expect(inRow("Бім").queryByRole("button", { name: /«Уже вдома»:/ })).toBeNull();
  });
});

describe("«Уже вдома…» (his answer 8a; the dialog's words owner-approved 2026-11-12)", () => {
  it("confirms in a dialog that says it can't be undone, then adopts", async () => {
    const calls = renderList({
      handlers: {
        transition: async () =>
          viewOf(RESERVED, { kind: "adopted", adoptedAt: NOW, showcase: { kind: "hidden" } }),
      },
    });
    await openStatus("Мурка");
    await userEvent.click(screen.getByRole("button", { name: "Уже вдома…" }));
    // Nothing is sent before the dialog's own confirmation.
    expect(calls.transition).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Мурка уже вдома?" });
    expect(
      within(dialog).getByText("Картка зникне з пошуку, і повернути її туди буде не можна."),
    ).toBeTruthy();
    // The «Уже вдома» page is the default (owner, 2026-11-30): ticked, its hint attached.
    const showcase = within(dialog).getByRole("checkbox", {
      name: "Показати на сторінці «Уже вдома»",
    });
    expect(showcase).toHaveProperty("checked", true);
    expect(showcase.getAttribute("aria-describedby")).toBeTruthy();
    expect(
      document.getElementById(showcase.getAttribute("aria-describedby") ?? "")?.textContent,
    ).toContain("Даних родини там немає.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Так, удома" }));
    expect(calls.transition).toHaveBeenCalledWith({
      animalId: RESERVED.id,
      event: { type: "adopt", showcase: "shown" },
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(statusText()).toBe("Мурка: уже вдома.");
    // Adopted is final: a plain chip, no status menu, no undo.
    expect(inRow("Мурка").getByText("Удома")).toBeTruthy();
    expect(inRow("Мурка").queryByRole("button", { name: /^Статус: / })).toBeNull();
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull();
  });

  it("from a published card too; a refusal stays in the dialog", async () => {
    renderList({
      handlers: { transition: async () => Promise.reject(apiError("ILLEGAL_TRANSITION")) },
    });
    await openStatus("Рекс");
    await userEvent.click(screen.getByRole("button", { name: "Уже вдома…" }));
    const dialog = screen.getByRole("dialog", { name: "Рекс уже вдома?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Так, удома" }));
    expect(within(dialog).getByRole("alert").textContent).toBe(
      "Картка змінилася в іншому вікні. Оновіть сторінку, щоб побачити поточну версію.",
    );
  });

  it("«Скасувати» closes it with nothing sent, and focus goes back to the status chip", async () => {
    const calls = renderList();
    await openStatus("Мурка");
    await userEvent.click(screen.getByRole("button", { name: "Уже вдома…" }));
    await userEvent.click(screen.getByRole("button", { name: "Скасувати" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls.transition).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(statusOf("Мурка")));
  });
});

describe("«Зняти з показу» with a reason (his answer 10)", () => {
  it("offers four reasons, not «знайшла дім іншим шляхом», and points a homed animal to «Уже вдома»", async () => {
    const calls = renderList();
    await openStatus("Рекс");
    await userEvent.click(screen.getByRole("button", { name: "Зняти з показу…" }));
    // The existing reason dialog opens; nothing is sent yet.
    expect(calls.transition).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Зняти з показу: Рекс?" });
    expect(
      within(dialog).getByText("Якщо тварина знайшла дім, позначте краще «Уже вдома»."),
    ).toBeTruthy();
    const options = within(within(dialog).getByLabelText("Причина") as HTMLElement)
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual([
      "Оберіть причину",
      "переведено до іншого притулку",
      "тварини не стало",
      "додано помилково",
      "інша причина",
    ]);
  });

  it("without a reason nothing is sent: the select is marked invalid and focused", async () => {
    const calls = renderList();
    await openStatus("Рекс");
    await userEvent.click(screen.getByRole("button", { name: "Зняти з показу…" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Зняти з показу" }));
    const select = within(dialog).getByLabelText("Причина");
    expect(select.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(select);
    expect(calls.transition).not.toHaveBeenCalled();
  });

  it("with a reason and a note: the request carries both, trimmed, and the row shows them", async () => {
    const calls = renderList({
      handlers: {
        transition: async () =>
          viewOf(PUBLISHED, {
            kind: "withdrawn",
            withdrawnAt: NOW,
            reason: { code: "transferred", note: "до Києва" },
          }),
      },
    });
    await openStatus("Рекс");
    await userEvent.click(screen.getByRole("button", { name: "Зняти з показу…" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.selectOptions(within(dialog).getByLabelText("Причина"), "transferred");
    await userEvent.type(within(dialog).getByLabelText(/Коментар/), "  до Києва  ");
    await userEvent.click(within(dialog).getByRole("button", { name: "Зняти з показу" }));
    expect(calls.transition).toHaveBeenCalledWith({
      animalId: PUBLISHED.id,
      event: { type: "withdraw", reason: { code: "transferred", note: "до Києва" } },
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(statusText()).toBe("Рекс: знято з показу.");
    expect(
      inRow("Рекс").getByText(
        "Знято з показу 18 жовтня · переведено до іншого притулку · «до Києва»",
      ),
    ).toBeTruthy();
  });
});

describe("«Видалити чернетку» (K2-T4, his answers 2 and 8b)", () => {
  it("is a draft's whole ⋯ and on nothing else", async () => {
    renderList();
    for (const name of ["Ластівка", "Сірко"]) {
      await openMenu(name);
      const items = within(document.body.querySelector("ul[popover]") as HTMLElement)
        .getAllByRole("listitem")
        .map((item) => item.textContent);
      expect(items).toEqual(["Видалити чернетку"]);
      await userEvent.keyboard("{Escape}");
    }
    for (const name of ["Рекс", "Мурка"]) {
      await openMenu(name);
      expect(screen.queryByRole("button", { name: "Видалити чернетку" })).toBeNull();
      await userEvent.keyboard("{Escape}");
    }
  });

  it("the photos line only when the draft has photos", async () => {
    renderList();
    const PHOTOS =
      "Файли фото не видаляються одразу – якщо їх треба прибрати зовсім, напишіть мені.";
    await openMenu("Ластівка");
    await userEvent.click(screen.getByRole("button", { name: "Видалити чернетку" }));
    let dialog = screen.getByRole("dialog", { name: "Видалити чернетку «Ластівка»?" });
    expect(within(dialog).getByText("Вона назавжди зникне з вашого списку.")).toBeTruthy();
    expect(within(dialog).getByText(PHOTOS)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "Скасувати" }));
    await openMenu("Сірко");
    await userEvent.click(screen.getByRole("button", { name: "Видалити чернетку" }));
    dialog = screen.getByRole("dialog", { name: "Видалити чернетку «Сірко»?" });
    expect(within(dialog).queryByText(PHOTOS)).toBeNull();
  });

  it("deletes: the request, the row gone, his line", async () => {
    const calls = renderList();
    await openMenu("Сірко");
    await userEvent.click(screen.getByRole("button", { name: "Видалити чернетку" }));
    await userEvent.click(screen.getByRole("button", { name: "Видалити" }));
    expect(calls.deleteDraft).toHaveBeenCalledWith({ animalId: GAPPY_DRAFT.id });
    expect(screen.queryByRole("listitem", { name: "Сірко" })).toBeNull();
    expect(statusText()).toBe("Чернетку «Сірко» видалено.");
  });

  /**
   * Commitment #2: the server answers one WAS_PUBLISHED for a draft that was
   * published and for one an adopter's swipe or reveal references (K-Q9), and
   * the screen says one sentence for it, whatever came with it.
   */
  it.each([
    ["no data", undefined],
    ["any data", { reason: "has_activity", swipes: 3 }],
  ])("a refused delete is his one sentence (%s), and the draft stays", async (_what, data) => {
    renderList({
      handlers: { deleteDraft: async () => Promise.reject(apiError("WAS_PUBLISHED", data)) },
    });
    await openMenu("Ластівка");
    await userEvent.click(screen.getByRole("button", { name: "Видалити чернетку" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Видалити" }));
    expect(within(dialog).getByRole("alert").textContent).toBe(
      "Цю картку вже публікували, тож видалити її не можна. Вона лишається у вашому списку як чернетка, і ті, хто шукає тварину, її не бачать.",
    );
    expect(rowOf("Ластівка")).toBeTruthy();
  });
});

/** Рекс at 40 days is stale and Мурка at 3 is fresh; this one, at 12, is aging. */
const AGING = row(7, {
  name: "Деймос",
  listing: {
    kind: "reserved",
    since: NOW,
    publishedAt: OLD,
    confirmedAt: new Date(NOW.getTime() - 12 * DAY),
    undoable: null,
  },
  freshness: { kind: "aging", confirmedAt: new Date(NOW.getTime() - 12 * DAY), ageDays: 12 },
});

/** The toast's «Скасувати» (exact: nothing else on the page is named only that). */
const toastUndo = () => screen.getByRole("button", { name: "Скасувати" });
const pencilOf = (name: string) =>
  inRow(name).getByRole("link", { name: `Редагувати картку: ${name}` });

describe("«Ще шукає» / «Ще домовляються» and the 8-second undo (N4; the toast, owner 2026-11-13)", () => {
  const confirmedNow = (from: AnimalRow) =>
    viewOf(from, {
      kind: from.listing.kind as "published",
      publishedAt: OLD,
      confirmedAt: NOW,
      undoable: { previousConfirmedAt: OLD, confirmedAt: NOW },
    } as KabinetAnimalView["listing"]);

  it("each card its own: «Ще шукає» on a published one, «Ще домовляються» on a reserved one, none elsewhere", () => {
    renderList();
    expect(inRow("Рекс").getByRole("button", { name: "Ще шукає" })).toBeTruthy();
    expect(inRow("Мурка").getByRole("button", { name: "Ще домовляються" })).toBeTruthy();
    for (const name of ["Ластівка", "Бім", "Дуся"]) {
      expect(inRow(name).queryByRole("button", { name: /^Ще (шукає|домовляються)$/ })).toBeNull();
    }
  });

  it("confirms one animal: the request, the card turns fresh (button to link), and the named toast offers «Скасувати» for 8 s", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(NOW);
    const calls = renderList({
      clock: () => new Date(),
      handlers: {
        confirm: async () => ({
          animal: confirmedNow(PUBLISHED),
          undoUntil: new Date(NOW.getTime() + 13_000),
        }),
      },
    });
    expect(pencilOf("Рекс")).toBeTruthy();
    await act(async () => {
      fireEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    });
    expect(calls.confirm).toHaveBeenCalledWith({ animalId: PUBLISHED.id });
    expect(calls.confirm).toHaveBeenCalledTimes(1);
    expect(inRow("Рекс").getByText("Оновлено сьогодні")).toBeTruthy();
    // Fresh now: the confirm is the freshness line's link, «Редагувати» is back in the row.
    expect(
      freshnessLineOf(inRow("Рекс").getByRole("button", { name: "Ще шукає" })).textContent,
    ).toContain("Оновлено сьогодні");
    expect(inRow("Рекс").getByRole("link", { name: "Редагувати" })).toBeTruthy();
    expect(inRow("Рекс").queryByRole("link", { name: /^Редагувати картку/ })).toBeNull();
    expect(screen.getByText("Рекс: підтверджено сьогодні.")).toBeTruthy();
    expect(toastUndo()).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(7_900);
    });
    expect(toastUndo()).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByText("Рекс: підтверджено сьогодні.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull();
  });

  /** One animal per tap (commitment #7): a second tap while the first is in flight sends nothing. */
  it("a second tap while the confirmation is in flight sends nothing", async () => {
    let answer: (value: unknown) => void = () => {};
    const calls = renderList({
      handlers: {
        confirm: () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      },
    });
    const button = inRow("Рекс").getByRole("button", { name: "Ще шукає" });
    await userEvent.click(button);
    await userEvent.click(button);
    expect(calls.confirm).toHaveBeenCalledTimes(1);
    await act(async () => {
      answer({ animal: confirmedNow(PUBLISHED), undoUntil: NOW });
    });
    expect(screen.getByText("Рекс: підтверджено сьогодні.")).toBeTruthy();
  });

  it("several confirms in a row: one toast for each, each naming its animal", async () => {
    renderList({
      first: { ...FIRST, items: [PUBLISHED, AGING] },
      handlers: {
        confirm: async (input: { animalId: string }) => ({
          animal: confirmedNow(input.animalId === AGING.id ? AGING : PUBLISHED),
          undoUntil: NOW,
        }),
      },
    });
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    await userEvent.click(inRow("Деймос").getByRole("button", { name: "Ще домовляються" }));
    expect(screen.getByText("Рекс: підтверджено сьогодні.")).toBeTruthy();
    expect(screen.getByText("Деймос: підтверджено сьогодні.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Скасувати" })).toHaveLength(2);
  });

  it("undo from the toast: the request, his line, the previous date back, and the filled button again", async () => {
    const calls = renderList({
      handlers: {
        confirm: async () => ({ animal: confirmedNow(PUBLISHED), undoUntil: NOW }),
        undoConfirm: async () => viewOf(PUBLISHED, PUBLISHED.listing),
      },
    });
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    await userEvent.click(toastUndo());
    expect(calls.undoConfirm).toHaveBeenCalledWith({ animalId: PUBLISHED.id });
    expect(statusText()).toBe("Скасовано: на картці знову попередня дата.");
    expect(inRow("Рекс").getByText("Оновлено 40 днів тому")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull();
    // Stale again: the confirm is back in the row with the pencil.
    expect(pencilOf("Рекс")).toBeTruthy();
    expect(
      lineOf(inRow("Рекс").getByRole("button", { name: "Ще шукає" })).contains(pencilOf("Рекс")),
    ).toBe(true);
  });

  it("the toast's «Скасувати» runs once: the toast goes with the tap, so nothing is sent twice", async () => {
    let answer: (value: unknown) => void = () => {};
    const calls = renderList({
      handlers: {
        confirm: async () => ({ animal: confirmedNow(PUBLISHED), undoUntil: NOW }),
        undoConfirm: () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      },
    });
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    await userEvent.click(toastUndo());
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull();
    expect(calls.undoConfirm).toHaveBeenCalledTimes(1);
    await act(async () => {
      answer(viewOf(PUBLISHED, PUBLISHED.listing));
    });
    expect(statusText()).toBe("Скасовано: на картці знову попередня дата.");
  });

  it("an undo with no answer: re-read; today's date offers the undo again, the previous date back is «Скасовано»", async () => {
    let stored = viewOf(PUBLISHED, PUBLISHED.listing);
    renderList({
      handlers: {
        confirm: async () => ({ animal: confirmedNow(PUBLISHED), undoUntil: NOW }),
        undoConfirm: async () => Promise.reject(new TypeError("Failed to fetch")),
        byId: async () => stored,
      },
    });
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    // The re-read still shows today's date: the undo didn't happen, and it can be tried again.
    stored = confirmedNow(PUBLISHED);
    await userEvent.click(toastUndo());
    expect(alertText()).toContain("Не вдалося. Перевірте зʼєднання і спробуйте ще раз.");
    expect(inRow("Рекс").getByText("Оновлено сьогодні")).toBeTruthy();
    expect(screen.getByText("Рекс: підтверджено сьогодні.")).toBeTruthy();
    // It did land: the re-read shows the date from before the confirmation.
    stored = viewOf(PUBLISHED, PUBLISHED.listing);
    await userEvent.click(toastUndo());
    expect(statusText()).toBe("Скасовано: на картці знову попередня дата.");
    expect(inRow("Рекс").getByText("Оновлено 40 днів тому")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull();
  });

  it("undo after the server's window (or after a newer write): his «вже не можна», today's date stays, no undo again", async () => {
    renderList({
      first: { ...FIRST, items: [AGING] },
      handlers: {
        confirm: async () => ({ animal: confirmedNow(AGING), undoUntil: NOW }),
        undoConfirm: async () => Promise.reject(apiError("UNDO_EXPIRED")),
        // What the server holds then: today's confirmation (the screen reads it before speaking).
        byId: async () => confirmedNow(AGING),
      },
    });
    await userEvent.click(inRow("Деймос").getByRole("button", { name: "Ще домовляються" }));
    await userEvent.click(toastUndo());
    expect(alertText()).toContain(
      "Скасувати вже не можна: час минув або картку змінено. На картці – сьогоднішня дата.",
    );
    expect(inRow("Деймос").getByText("Оновлено сьогодні")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull();
  });

  it("a move after a confirmation takes its undo away (the server would refuse it)", async () => {
    renderList({
      handlers: {
        confirm: async () => ({ animal: confirmedNow(PUBLISHED), undoUntil: NOW }),
        transition: async () => viewOf(PUBLISHED, RESERVED_REX),
      },
    });
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    expect(screen.getByText("Рекс: підтверджено сьогодні.")).toBeTruthy();
    await openStatus("Рекс");
    await userEvent.click(screen.getByRole("button", { name: "Домовляються" }));
    expect(await screen.findByText("Рекс: почали домовлятися.")).toBeTruthy();
    expect(screen.queryByText("Рекс: підтверджено сьогодні.")).toBeNull();
  });

  it("a confirmation the server refuses: his «Не підтверджено», the date unchanged", async () => {
    renderList({
      handlers: { confirm: async () => Promise.reject(apiError("INTERNAL_SERVER_ERROR")) },
    });
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    expect(alertText()).toContain(
      "Не підтверджено: дата на картці не змінилася. Перевірте зʼєднання і спробуйте ще раз.",
    );
    expect(inRow("Рекс").getByText("Оновлено 40 днів тому")).toBeTruthy();
  });

  it("no answer: re-read; a date that moved is confirmed (the named toast, no undo), one that didn't is «Не підтверджено»", async () => {
    let stored = viewOf(PUBLISHED, PUBLISHED.listing);
    const calls = renderList({
      handlers: {
        confirm: async () => Promise.reject(new TypeError("Failed to fetch")),
        byId: async () => stored,
      },
    });
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    expect(calls.byId).toHaveBeenCalledWith({ animalId: PUBLISHED.id });
    expect(alertText()).toContain("Не підтверджено: дата на картці не змінилася.");

    stored = confirmedNow(PUBLISHED);
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    expect(screen.getByText("Рекс: підтверджено сьогодні.")).toBeTruthy();
    expect(inRow("Рекс").getByText("Оновлено сьогодні")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Скасувати" })).toBeNull();
  });

  it("by keyboard: the pressed button becomes the link and keeps focus; undo gives it back to the button", async () => {
    renderList({
      handlers: {
        confirm: async () => ({ animal: confirmedNow(PUBLISHED), undoUntil: NOW }),
        undoConfirm: async () => viewOf(PUBLISHED, PUBLISHED.listing),
      },
    });
    inRow("Рекс").getByRole("button", { name: "Ще шукає" }).focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() =>
      expect(document.activeElement).toBe(inRow("Рекс").getByRole("button", { name: "Ще шукає" })),
    );
    expect(freshnessLineOf(document.activeElement as HTMLElement).textContent).toContain(
      "Оновлено сьогодні",
    );
    toastUndo().focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(inRow("Рекс").getByText("Оновлено 40 днів тому")).toBeTruthy());
    await waitFor(() =>
      expect(document.activeElement).toBe(inRow("Рекс").getByRole("button", { name: "Ще шукає" })),
    );
    expect(lineOf(document.activeElement as HTMLElement).contains(pencilOf("Рекс"))).toBe(true);
  });
});

/**
 * Review of #129, note 1 (Oleksii, verbatim: "no claims after a lost
 * answer"). When no answer came back and the re-read fails too, nothing is
 * known about the card, so the screen says only that: his K3 «Картка не
 * завантажилась…», never a line about what the date is or whether the move
 * happened. An UNDO_EXPIRED is read again first, since an undo whose answer
 * was lost may have landed.
 */
describe("after a lost answer, only what is known", () => {
  const LOST = () => Promise.reject(new TypeError("Failed to fetch"));
  const CARD_DIDNT_LOAD = "Картка не завантажилась. Перевірте зʼєднання і спробуйте ще раз.";
  const confirmedToday = viewOf(PUBLISHED, {
    kind: "published",
    publishedAt: OLD,
    confirmedAt: NOW,
    undoable: { previousConfirmedAt: OLD, confirmedAt: NOW },
  });

  it("a confirmation whose answer and re-read are both lost: no «дата … не змінилася»", async () => {
    renderList({ handlers: { confirm: LOST, byId: LOST } });
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    expect(alertText()).toContain(CARD_DIDNT_LOAD);
    expect(alertText()).not.toContain("не змінилася");
  });

  it("an undo that landed with its answer lost, then retried: the previous date, not «сьогоднішня дата»", async () => {
    let stored: KabinetAnimalView | null = null;
    const calls = renderList({
      handlers: {
        confirm: async () => ({ animal: confirmedToday, undoUntil: NOW }),
        // The first undo lands on the server; its answer and the re-read are lost.
        undoConfirm: async () => {
          if (stored === null) {
            stored = viewOf(PUBLISHED, PUBLISHED.listing);
            return LOST();
          }
          return Promise.reject(apiError("UNDO_EXPIRED"));
        },
        byId: async () => (calls.undoConfirm.mock.calls.length < 2 ? LOST() : stored),
      },
    });
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    await userEvent.click(toastUndo());
    expect(alertText()).toContain(CARD_DIDNT_LOAD);
    expect(alertText()).not.toContain("Не вдалося");
    // Nothing is known, so the undo is offered again.
    await userEvent.click(toastUndo());
    expect(alertText()).not.toContain("сьогоднішня дата");
    expect(statusText()).toBe("Скасовано: на картці знову попередня дата.");
    expect(inRow("Рекс").getByText("Оновлено 40 днів тому")).toBeTruthy();
  });

  it("UNDO_EXPIRED and the re-read shows today's date: his «…На картці – сьогоднішня дата.»", async () => {
    renderList({
      handlers: {
        confirm: async () => ({ animal: confirmedToday, undoUntil: NOW }),
        undoConfirm: async () => Promise.reject(apiError("UNDO_EXPIRED")),
        byId: async () => confirmedToday,
      },
    });
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    await userEvent.click(toastUndo());
    expect(alertText()).toContain(
      "Скасувати вже не можна: час минув або картку змінено. На картці – сьогоднішня дата.",
    );
  });

  it("UNDO_EXPIRED and the re-read lost: nothing about the date", async () => {
    renderList({
      handlers: {
        confirm: async () => ({ animal: confirmedToday, undoUntil: NOW }),
        undoConfirm: async () => Promise.reject(apiError("UNDO_EXPIRED")),
        byId: LOST,
      },
    });
    await userEvent.click(inRow("Рекс").getByRole("button", { name: "Ще шукає" }));
    await userEvent.click(toastUndo());
    expect(alertText()).toContain(CARD_DIDNT_LOAD);
    expect(alertText()).not.toContain("сьогоднішня дата");
  });

  it("a move whose answer and re-read are both lost: no «Не вдалося»", async () => {
    renderList({ handlers: { transition: LOST, byId: LOST } });
    await restoreDusia();
    expect(alertText()).toContain(CARD_DIDNT_LOAD);
    expect(alertText()).not.toContain("Не вдалося");
  });

  it("a move whose answer is lost and the card is gone: his not-found sentence", async () => {
    renderList({
      handlers: { transition: LOST, byId: async () => Promise.reject(apiError("NOT_FOUND")) },
    });
    await restoreDusia();
    expect(alertText()).toContain(
      "Цієї тварини немає у вашому списку: картку видалено або посилання неправильне.",
    );
  });

  it("a delete whose answer and re-read are both lost: no «Не вдалося», the row kept", async () => {
    renderList({ handlers: { deleteDraft: LOST, byId: LOST } });
    await openMenu("Сірко");
    await userEvent.click(screen.getByRole("button", { name: "Видалити чернетку" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Видалити" }));
    expect(within(dialog).getByRole("alert").textContent).toBe(CARD_DIDNT_LOAD);
    expect(rowOf("Сірко")).toBeTruthy();
  });
});

describe("keyset «Показати ще»", () => {
  const CURSOR = "c1" as KabinetCursor;

  it("asks for the next page by its cursor and appends it", async () => {
    const calls = renderList({
      first: { ...FIRST, items: [PUBLISHED], nextCursor: CURSOR },
      handlers: { list: async () => ({ ...FIRST, items: [RESERVED], nextCursor: null }) },
    });
    await userEvent.click(screen.getByRole("button", { name: "Показати ще" }));
    expect(calls.list).toHaveBeenCalledWith({ filter: { kind: "all" }, cursor: CURSOR, limit: 50 });
    expect(rowOf("Рекс")).toBeTruthy();
    expect(rowOf("Мурка")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Показати ще" })).toBeNull();
  });

  /**
   * Review of #129, note 2 (Oleksii, verbatim: "«Показати ще» must reset with
   * the filter chip"): a chip changed while «Показати ще» is in flight starts
   * the new filter at its first page, and the old filter's late page is
   * dropped rather than appended under the new chip.
   */
  it("a chip changed while «Показати ще» is in flight: the new filter's first page, the old page dropped", async () => {
    let lateMore: (page: AnimalListPageData) => void = () => {};
    const calls = renderList({
      first: { ...FIRST, items: [PUBLISHED], nextCursor: CURSOR },
      handlers: {
        list: (input: { filter: { kind: string }; cursor: KabinetCursor | null }) =>
          input.cursor === CURSOR
            ? new Promise<AnimalListPageData>((resolve) => {
                lateMore = resolve;
              })
            : Promise.resolve({ ...FIRST, items: [READY_DRAFT, GAPPY_DRAFT], nextCursor: null }),
      } as Handlers,
    });
    await userEvent.click(screen.getByRole("button", { name: "Показати ще" }));
    await userEvent.click(screen.getByRole("tab", { name: "Чернетки · 2" }));
    expect(calls.list).toHaveBeenLastCalledWith({
      filter: { kind: "listing", listing: "draft" },
      cursor: null,
      limit: 50,
    });
    expect(rowOf("Ластівка")).toBeTruthy();
    await act(async () => {
      lateMore({ ...FIRST, items: [ADOPTED, WITHDRAWN], nextCursor: "c2" as KabinetCursor });
    });
    expect(
      within(screen.getByRole("tabpanel"))
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(["Ластівка", "Сірко"]);
    expect(screen.queryByRole("button", { name: "Показати ще" })).toBeNull();
  });

  it("a cursor the server no longer accepts starts the list over", async () => {
    const answers = [
      () => Promise.reject(apiError("INVALID_CURSOR")),
      async () => ({ ...FIRST, nextCursor: null }),
    ];
    const calls = renderList({
      first: { ...FIRST, items: [PUBLISHED], nextCursor: CURSOR },
      handlers: { list: async () => (answers.shift() ?? answers[0])?.() },
    });
    await userEvent.click(screen.getByRole("button", { name: "Показати ще" }));
    expect(calls.list).toHaveBeenLastCalledWith({
      filter: { kind: "all" },
      cursor: null,
      limit: 50,
    });
    expect(rowOf("Дуся")).toBeTruthy();
  });

  it("a failed page says so and offers the same request again", async () => {
    renderList({
      first: { ...FIRST, items: [PUBLISHED], nextCursor: CURSOR },
      handlers: { list: async () => Promise.reject(new TypeError("Failed to fetch")) },
    });
    await userEvent.click(screen.getByRole("button", { name: "Показати ще" }));
    expect(
      screen.getByText("Список не завантажився. Перевірте зʼєднання і спробуйте ще раз."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Спробувати ще раз" })).toBeTruthy();
  });
});

describe("empty list", () => {
  const EMPTY = {
    items: [],
    nextCursor: null,
    counts: { draft: 0, published: 0, reserved: 0, adopted: 0, withdrawn: 0 },
    staleCount: 0,
  };

  it("his empty card, «Додати першу тварину» and the caption about a draft", () => {
    renderList({ first: EMPTY });
    expect(screen.getByRole("heading", { name: "Тут поки немає тварин." })).toBeTruthy();
    expect(
      screen.getByText("Додайте першу. Ті, хто шукає тварину, побачать картку після публікації."),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Додати першу тварину" }).getAttribute("href")).toBe(
      "/kabinet/tvaryny/nova",
    );
    expect(
      screen.getByText(
        "Щоб зберегти чернетку, потрібні імʼя та вид – решту можна дописати пізніше.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Показати" })).toBeNull();
  });

  it("a shelter nobody can see: no «побачать картку», the line that says why instead", () => {
    renderList({ first: EMPTY, verification: { status: "pending", since: NOW } });
    expect(screen.queryByText(/побачать картку після публікації/)).toBeNull();
    expect(
      screen.getByText(
        "Опубліковані картки зʼявляться в галереї, щойно притулок пройде перевірку.",
      ),
    ).toBeTruthy();
  });
});

/**
 * His answer 5: a line that says people see a card shows only while the
 * shelter is verified; otherwise one line says why. Each line transcribed
 * from his K2, K4 and R-UI files.
 */
describe("when nobody can see the cards", () => {
  const SEEN_LINES = [
    /Ті, хто шукає тварину, бачать на них давню дату/,
    /побачать картку після публікації/,
  ];

  it.each([
    [
      "paused",
      {
        status: "paused",
        since: new Date("2026-10-10T09:00:00Z"),
        reason: { code: "relocation", note: null },
      },
      [
        "Прийом звернень на паузі з 10 жовтня 2026 р. · Переїзд",
        "Поки прийом звернень на паузі, ваших тварин немає в галереї та пошуку. Сторінки тварин і притулку відкриваються за прямим посиланням – там видно, що прийом звернень на паузі.",
      ],
    ],
    [
      "pending",
      { status: "pending", since: NOW },
      ["Опубліковані картки зʼявляться в галереї, щойно притулок пройде перевірку."],
    ],
    [
      "under review",
      { status: "under_review", since: NOW },
      ["Опубліковані картки зʼявляться в галереї, щойно притулок пройде перевірку."],
    ],
    [
      "rejected",
      { status: "rejected", at: NOW, reason: { code: "insufficient_evidence", note: null } },
      ["Тварин притулку не буде в галереї, доки перевірку не пройдено."],
    ],
    [
      "suspended",
      { status: "suspended", at: NOW, reason: { code: "unresponsive", note: null } },
      [
        "Поки притулок призупинено, його тварин немає в галереї, а посилання на збір не показується.",
      ],
    ],
  ] as const)(
    "%s: the line that says why, and no line saying people see the cards",
    (_s, verification, lines) => {
      renderList({ verification: verification as KabinetShelterView["verification"] });
      for (const line of lines) expect(screen.getByText(line)).toBeTruthy();
      for (const seen of SEEN_LINES) expect(screen.queryByText(seen)).toBeNull();
      // The strip's own fact stays: it is about confirmations, not about who sees what.
      expect(screen.getByText("1 картка давно не оновлювалась")).toBeTruthy();
    },
  );

  it("pending but allowed to show: no list line at all (the screen's banner says it once)", () => {
    renderList({
      verification: { status: "pending", since: NOW } as KabinetShelterView["verification"],
      earlyListing: { kind: "running", expiresAt: new Date("2026-12-01T00:00:00Z"), daysLeft: 10 },
    });
    expect(screen.queryByText(/на перевірці/)).toBeNull();
    expect(
      screen.queryByText(
        "Опубліковані картки зʼявляться в галереї, щойно притулок пройде перевірку.",
      ),
    ).toBeNull();
  });

  it("verified: no such line", () => {
    renderList();
    expect(screen.queryByText(/щойно притулок пройде перевірку/)).toBeNull();
    expect(screen.queryByText(/на паузі/)).toBeNull();
  });

  it("paused: «Відновити прийом звернень» resumes, and the banner goes", async () => {
    const calls = renderList({
      verification: { status: "paused", since: NOW, reason: { code: "relocation", note: null } },
      handlers: { resume: async () => shelterIn(VERIFIED) },
    });
    await userEvent.click(screen.getByRole("button", { name: "Відновити прийом звернень" }));
    expect(calls.resume).toHaveBeenCalledWith({});
    expect(statusText()).toBe("Прийом звернень відновлено. Ваших тварин знову видно.");
    expect(screen.queryByText(/Поки прийом звернень на паузі/)).toBeNull();
  });

  it("a refused resume: his «Звідси прийом звернень зараз не відновити»", async () => {
    renderList({
      verification: { status: "paused", since: NOW, reason: { code: "relocation", note: null } },
      handlers: { resume: async () => Promise.reject(apiError("ILLEGAL_TRANSITION")) },
    });
    await userEvent.click(screen.getByRole("button", { name: "Відновити прийом звернень" }));
    expect(alertText()).toContain(
      "Звідси прийом звернень зараз не відновити: статус притулку змінився. Напишіть мені.",
    );
  });
});

describe("the support view (S5): nothing writes, so no write control is shown", () => {
  it("no write buttons on a card, a plain status chip, no «Додати тварину», no resume; «Редагувати» still opens K3", async () => {
    const calls = renderList({
      viewer: "support",
      editing: { kind: "read_only" },
      verification: { status: "paused", since: NOW, reason: { code: "relocation", note: null } },
    });
    expect(screen.queryByRole("link", { name: "Додати тварину" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Відновити прийом звернень" })).toBeNull();
    expect(inRow("Рекс").queryByRole("button", { name: "Ще шукає" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Статус: / })).toBeNull();
    expect(inRow("Рекс").getByText("Опубліковано")).toBeTruthy();
    expect(inRow("Ластівка").queryByRole("button", { name: "Опублікувати" })).toBeNull();
    expect(inRow("Ластівка").queryByRole("button", { name: /^Інші дії/ })).toBeNull();
    // The ⋯ of a visible card only reads (its public page), so it stays.
    await openMenu("Рекс");
    expect(screen.getByRole("link", { name: /^Відкрити на сайті/ })).toBeTruthy();
    expect(calls.confirm).not.toHaveBeenCalled();
    expect(calls.transition).not.toHaveBeenCalled();
    expect(inRow("Рекс").getByRole("link", { name: "Редагувати" }).getAttribute("href")).toBe(
      `/kabinet/tvaryny/${PUBLISHED.id}`,
    );
  });
});

describe("both menus are keyboard-operable disclosures", () => {
  it.each([
    ["the status chip", () => statusOf("Рекс"), "Домовляються"],
    ["the ⋯", () => moreOf("Рекс"), "Копіювати посилання"],
  ] as const)(
    "%s: Enter opens it, its items are buttons, Escape closes it with focus back",
    async (_what, trigger, item) => {
      renderList();
      const button = trigger();
      button.focus();
      expect(button.getAttribute("aria-expanded")).toBe("false");
      await userEvent.keyboard("{Enter}");
      expect(button.getAttribute("aria-expanded")).toBe("true");
      const entry = screen.getByRole("button", { name: item });
      entry.focus();
      await userEvent.keyboard("{Escape}");
      expect(button.getAttribute("aria-expanded")).toBe("false");
      expect(document.activeElement).toBe(button);
    },
  );

  it("an item runs on Enter", async () => {
    const calls = renderList({
      handlers: { transition: async () => viewOf(PUBLISHED, RESERVED_REX) },
    });
    statusOf("Рекс").focus();
    await userEvent.keyboard("{Enter}");
    screen.getByRole("button", { name: "Домовляються" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(calls.transition).toHaveBeenCalledWith({
      animalId: PUBLISHED.id,
      event: { type: "reserve" },
    });
  });

  it("the status button says the status and what it does, with the animal's name", () => {
    renderList();
    expect(statusOf("Рекс").getAttribute("aria-label")).toBe(
      "Статус: Опубліковано. Змінити статус Рекс",
    );
    expect(statusOf("Мурка").getAttribute("aria-label")).toBe(
      "Статус: Домовляються. Змінити статус Мурка",
    );
  });

  it("the card's repeated buttons are described by the animal's name (P4); the pencil names it", () => {
    renderList();
    for (const [animal, controls] of [
      ["Рекс", [inRow("Рекс").getByRole("button", { name: "Ще шукає" })]],
      [
        "Мурка",
        [
          inRow("Мурка").getByRole("button", { name: "Ще домовляються" }),
          inRow("Мурка").getByRole("link", { name: "Редагувати" }),
        ],
      ],
    ] as const) {
      const name = inRow(animal).getByRole("heading", { name: animal });
      for (const control of controls) {
        expect(control.getAttribute("aria-describedby")).toContain(name.id);
      }
    }
    expect(pencilOf("Рекс").getAttribute("aria-label")).toBe("Редагувати картку: Рекс");
  });
});

describe("each status shows only its own actions (the card spec)", () => {
  const buttonsOf = (name: string) =>
    inRow(name)
      .queryAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent);

  it.each([
    ["Рекс", ["Статус: Опубліковано. Змінити статус Рекс", "Ще шукає", "Інші дії: Рекс"]],
    ["Мурка", ["Статус: Домовляються. Змінити статус Мурка", "Ще домовляються", "Інші дії: Мурка"]],
    ["Ластівка", ["Опублікувати", "Інші дії: Ластівка"]],
    ["Бім", ["Показати на «Уже вдома»: Бім"]],
    ["Дуся", ["Статус: Знято з показу. Змінити статус Дуся"]],
  ])("%s", (name, buttons) => {
    renderList();
    expect(buttonsOf(name)).toEqual(buttons);
    // «Редагувати», or an aging or stale card's pencil, on every card: a link to the card's form.
    expect(
      inRow(name)
        .getByRole("link", { name: /^Редагувати( картку: .+)?$/ })
        .getAttribute("href"),
    ).toMatch(/^\/kabinet\/tvaryny\//);
  });

  it.each([
    ["Рекс", ["Домовляються", "Уже вдома…", "Зняти з показу…"]],
    ["Мурка", ["Опубліковано", "Уже вдома…", "Зняти з показу…"]],
    ["Дуся", ["Повернути в чернетки"]],
  ])(
    "%s's status menu: only what the FSM allows from its state, the current status left out",
    async (name, items) => {
      renderList();
      await openStatus(name);
      expect(
        within(document.body.querySelector("ul[popover]") as HTMLElement)
          .getAllByRole("button")
          .map((button) => button.textContent),
      ).toEqual(items);
    },
  );

  /** The owner's card (2026-11-13): the biggest control is the thing to do now. */
  it.each([
    ["Рекс", "Ще шукає", "stale"],
    ["Деймос", "Ще домовляються", "aging"],
  ])(
    "%s (%s, %s): the filled confirm, the pencil and ⋯ in one row, in that order",
    (name, label) => {
      renderList({ first: { ...FIRST, items: [PUBLISHED, RESERVED, AGING] } });
      const confirm = inRow(name).getByRole("button", { name: label });
      const row = lineOf(confirm);
      expect(row.contains(pencilOf(name))).toBe(true);
      expect(row.contains(moreOf(name))).toBe(true);
      expect(
        confirm.compareDocumentPosition(pencilOf(name)) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        pencilOf(name).compareDocumentPosition(moreOf(name)) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(inRow(name).queryByRole("link", { name: "Редагувати" })).toBeNull();
      expect(row.textContent).not.toContain("Оновлено");
    },
  );

  it("fresh: the confirm is a link after the date, on its line; the row holds «Редагувати» and ⋯", () => {
    renderList();
    const confirm = inRow("Мурка").getByRole("button", { name: "Ще домовляються" });
    expect(freshnessLineOf(confirm).textContent).toContain("Оновлено 3 дні тому");
    // The date is its own element; the separator between them is drawn, never text.
    const date = inRow("Мурка").getByText("Оновлено 3 дні тому");
    expect(date.contains(confirm)).toBe(false);
    expect(date.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const edit = inRow("Мурка").getByRole("link", { name: "Редагувати" });
    const row = lineOf(edit);
    expect(row.contains(moreOf("Мурка"))).toBe(true);
    expect(row.contains(confirm)).toBe(false);
    expect(confirm.compareDocumentPosition(edit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(inRow("Мурка").queryByRole("link", { name: /^Редагувати картку/ })).toBeNull();
  });

  it("the pencil opens the card's form and shows «Редагувати» on hover", async () => {
    renderList();
    expect(pencilOf("Рекс").getAttribute("href")).toBe(`/kabinet/tvaryny/${PUBLISHED.id}`);
    await userEvent.hover(pencilOf("Рекс"));
    expect((await screen.findByRole("tooltip")).textContent).toBe("Редагувати");
  });

  /** A draft keeps #498's row: «Опублікувати» first, «Редагувати» and ⋯ kept together after it. */
  it("Ластівка: «Опублікувати» first, «Редагувати» and ⋯ kept together after it", () => {
    renderList();
    const pair = inRow("Ластівка").getByRole("link", { name: "Редагувати" })
      .parentElement as HTMLElement;
    const first = inRow("Ластівка").getByRole("button", { name: "Опублікувати" });
    expect(pair.contains(moreOf("Ластівка"))).toBe(true);
    expect(pair.contains(first)).toBe(false);
    expect(first.compareDocumentPosition(pair) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("the name is the way into the card's form, and a menu closes on a press outside", () => {
  it("the name, «Редагувати» and the pencil link to the card's form", async () => {
    renderList();
    expect(inRow("Рекс").getByRole("link", { name: "Рекс" }).getAttribute("href")).toBe(
      `/kabinet/tvaryny/${PUBLISHED.id}`,
    );
    expect(pencilOf("Рекс").getAttribute("href")).toBe(`/kabinet/tvaryny/${PUBLISHED.id}`);
    expect(inRow("Мурка").getByRole("link", { name: "Редагувати" }).getAttribute("href")).toBe(
      `/kabinet/tvaryny/${RESERVED.id}`,
    );
  });

  it("a press outside the open ⋯ closes it", async () => {
    renderList();
    await openMenu("Рекс");
    const more = moreOf("Рекс");
    expect(more.getAttribute("aria-expanded")).toBe("true");
    await userEvent.click(screen.getByRole("heading", { level: 1, name: "Тварини" }));
    expect(more.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("a dialog stays open while its call is in flight", () => {
  it("Escape and the ✕ do nothing until the answer is in", async () => {
    let answer: (value: unknown) => void = () => {};
    renderList({
      handlers: {
        transition: () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      },
    });
    await openStatus("Мурка");
    await userEvent.click(screen.getByRole("button", { name: "Уже вдома…" }));
    const dialog = screen.getByRole("dialog", { name: "Мурка уже вдома?" }) as HTMLDialogElement;
    await userEvent.click(within(dialog).getByRole("button", { name: "Так, удома" }));
    const cancel = new Event("cancel", { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    await userEvent.click(within(dialog).getByRole("button", { name: "Закрити" }));
    expect(dialog.open).toBe(true);
    answer(viewOf(RESERVED, { kind: "adopted", adoptedAt: NOW, showcase: { kind: "hidden" } }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("the ⋯ menu: the public page, opened or copied", () => {
  it.each(["Рекс", "Мурка"])(
    "%s: exactly «Відкрити на сайті» and «Копіювати посилання»",
    async (name) => {
      renderList();
      await openMenu(name);
      const items = within(document.body.querySelector("ul[popover]") as HTMLElement).getAllByRole(
        "listitem",
      );
      expect(items).toHaveLength(2);
      const link = screen.getByRole("link", { name: /^Відкрити на сайті/ });
      expect(link.getAttribute("href")).toMatch(/^\/tvaryny\/[0-9a-f-]+$/);
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
      expect(link.textContent).toContain("(відкриється в новій вкладці)");
      expect(screen.getByRole("button", { name: "Копіювати посилання" })).toBeTruthy();
    },
  );

  it("«Копіювати посилання» copies the page's full address and says so", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderList();
    await openMenu("Рекс");
    await userEvent.click(screen.getByRole("button", { name: "Копіювати посилання" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/tvaryny/${PUBLISHED.id}`);
    expect(await screen.findByText("Посилання скопійовано.")).toBeTruthy();
  });

  it.each(["Бім", "Дуся"])(
    "%s (adopted, withdrawn): no ⋯ at all, so no link to a page that isn't there",
    (name) => {
      renderList();
      expect(inRow(name).queryByRole("button", { name: /^Інші дії/ })).toBeNull();
    },
  );
});

/** Owner, 2026-11-18: a shelter admin read the pips as a rating or an online status. */
describe("the freshness line is words only", () => {
  it("no card draws pips, and no date carries a separator", () => {
    renderList({ first: { ...FIRST, items: [...FIRST.items, AGING] } });
    for (const row of screen.getAllByRole("listitem")) {
      expect(row.querySelector("[data-fill]")).toBeNull();
    }
    for (const date of screen.getAllByText(/^Оновлено /)) {
      expect(date.textContent).not.toContain("·");
    }
  });

  it("asks the shelter's own admins to confirm now and then, above the cards", () => {
    renderList({ first: { ...FIRST, staleCount: 0 } });
    const hint = screen.getByText(
      "Підтверджуйте раз на кілька тижнів, що тварина ще шукає дім: люди бачать, коли картку оновили востаннє.",
    );
    const firstCard = screen.getAllByRole("listitem")[0] as HTMLElement;
    expect(hint.compareDocumentPosition(firstCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("leaves the hint out while the stale strip shows: the strip says the same", () => {
    renderList();
    expect(screen.getByText("1 картка давно не оновлювалась")).toBeTruthy();
    expect(
      screen.queryByText(
        "Підтверджуйте раз на кілька тижнів, що тварина ще шукає дім: люди бачать, коли картку оновили востаннє.",
      ),
    ).toBeNull();
  });

  it("leaves the hint out of the support view, which confirms nothing", () => {
    renderList({
      first: { ...FIRST, staleCount: 0 },
      viewer: "support",
      editing: { kind: "read_only" },
    });
    expect(
      screen.queryByText(
        "Підтверджуйте раз на кілька тижнів, що тварина ще шукає дім: люди бачать, коли картку оновили востаннє.",
      ),
    ).toBeNull();
  });
});
