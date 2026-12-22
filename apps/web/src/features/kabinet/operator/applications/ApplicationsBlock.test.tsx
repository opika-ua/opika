import type { ApplicationQueueItemView, ApplicationsQueueView } from "@opika/contracts";
import type { CityId, ShelterId } from "@opika/domain";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act, type ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../../../ui/Toast";
import { apiError } from "../actions/test-fixtures";
import { ApplicationsBlock } from "./ApplicationsBlock";
import type { ApplicationsClient } from "./applications-client";
import { ApplicationDecision, DonationQueueDecision, reasonOf } from "./QueueDecisions";
import { legalKindOfOrganisation, UNDO_WINDOW_MS } from "./queue-verify";

/** The «Заявки» block as the operator meets it: what each card says, and what each button sends. */

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const NOW = new Date("2026-11-20T10:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const SHELTER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as ShelterId;
const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" as ShelterId;
const CITY = "cccccccc-cccc-4ccc-8ccc-cccccccccccc" as CityId;
const LINK = "https://www.instagram.com/lapa_help/";

const card = (overrides: Partial<ApplicationQueueItemView> = {}): ApplicationQueueItemView => ({
  shelterId: SHELTER,
  version: 3,
  name: "Лапа допомоги",
  organisationKind: "charity_fund",
  cityId: CITY,
  appliedAt: new Date(NOW.getTime() - HOUR),
  link: LINK,
  contact: { kind: "telegram", handle: "lapa_help" },
  email: "lapa@example.org",
  emailStatus: "confirmed",
  duplicates: [],
  drafts: { animals: 3, photos: 7 },
  ...overrides,
});

const view = (overrides: Partial<ApplicationsQueueView> = {}): ApplicationsQueueView => ({
  applications: [card()],
  unreadable: [],
  listedUnverified: [],
  pendingDonations: [],
  funnel: {
    windowDays: 30,
    counts: [
      { kind: "registered", count: 5 },
      { kind: "email_confirmed", count: 4 },
      { kind: "first_draft", count: 3 },
      { kind: "approved", count: 2 },
      { kind: "first_published", count: 1 },
    ],
  },
  ...overrides,
});

function fakeClient() {
  const fns = {
    accept: vi.fn(),
    verify: vi.fn(),
    reject: vi.fn(),
    approve: vi.fn(),
    rejectDonation: vi.fn(),
  };
  const client = {
    registry: {
      applications: { accept: fns.accept, acceptAndVerify: fns.verify, reject: fns.reject },
      donation: { approve: fns.approve, reject: fns.rejectDonation },
    },
  } as unknown as ApplicationsClient;
  return { client, fns };
}

beforeEach(() => router.refresh.mockReset());

describe("ApplicationsBlock", () => {
  it("names the count and shows the card's facts, the link in full and opened apart", () => {
    render(<ApplicationsBlock view={view()} cityNames={{ [CITY]: "Бровари" }} now={NOW} />);
    expect(screen.getByRole("heading", { level: 2, name: "Заявки (1)" })).toBeTruthy();
    const link = screen.getByRole("link", { name: LINK });
    expect(link.getAttribute("href")).toBe(LINK);
    expect(link.getAttribute("rel")).toBe("noopener noreferrer nofollow");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(screen.getByText("Бровари")).toBeTruthy();
    expect(screen.getByText("@lapa_help")).toBeTruthy();
    expect(screen.getByText("Email підтверджено")).toBeTruthy();
    expect(screen.getByText("Чернетки: 3 · фото: 7")).toBeTruthy();
    expect(screen.queryByText("Чекає понад 36 годин")).toBeNull();
  });

  it("shows the kind the applicant chose read-only, and «Не вказано» on an older application", () => {
    const older = card({ shelterId: OTHER, name: "Старіша", organisationKind: null });
    render(
      <ApplicationsBlock view={view({ applications: [card(), older] })} cityNames={{}} now={NOW} />,
    );
    expect(screen.getByText("Тип організації: Благодійний фонд")).toBeTruthy();
    expect(screen.getByText("Тип організації: Не вказано")).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("a card without its link says so, and the cards beside it render as usual", () => {
    const linkless = card({ shelterId: OTHER, name: "Без посилання", link: null });
    render(
      <ApplicationsBlock
        view={view({ applications: [card(), linkless] })}
        cityNames={{}}
        now={NOW}
      />,
    );
    const cardOf = (name: string) =>
      within(screen.getByRole("heading", { level: 3, name }).closest("li") as HTMLElement);
    expect(cardOf("Лапа допомоги").getByRole("link", { name: LINK })).toBeTruthy();
    const missing = cardOf("Без посилання");
    expect(missing.getByText("Сайт або сторінка в соцмережі: Не записано")).toBeTruthy();
    expect(missing.getByRole("button", { name: "Схвалити" })).toBeTruthy();
  });

  it("a card without a contact says so (it registered without one)", () => {
    render(
      <ApplicationsBlock
        view={view({ applications: [card({ contact: null })] })}
        cityNames={{}}
        now={NOW}
      />,
    );
    expect(screen.getByText("Контакти: не вказано")).toBeTruthy();
  });

  it("a row the server couldn't read gets its own card with the shelter id, and counts", () => {
    render(
      <ApplicationsBlock
        view={view({ unreadable: [{ shelterId: OTHER, appliedAt: NOW }] })}
        cityNames={{}}
        now={NOW}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Заявки (2)" })).toBeTruthy();
    expect(screen.getByRole("link", { name: LINK })).toBeTruthy();
    const broken = within(screen.getByText(OTHER).closest("li") as HTMLElement);
    expect(
      broken.getByText(
        "Цю заявку не вдалося показати. Відкрийте притулок у списку, щоб переглянути її.",
      ),
    ).toBeTruthy();
    expect(broken.getByText(OTHER)).toBeTruthy();
    expect(broken.queryByRole("button")).toBeNull();
  });

  it("unreadable rows keep the oldest-first order and the 36-hour mark; an undated one goes last", () => {
    const UNDATED = "dddddddd-dddd-4ddd-8ddd-dddddddddddd" as ShelterId;
    render(
      <ApplicationsBlock
        view={view({
          applications: [card({ appliedAt: new Date(NOW.getTime() - HOUR) })],
          unreadable: [
            { shelterId: UNDATED, appliedAt: null },
            { shelterId: OTHER, appliedAt: new Date(NOW.getTime() - 40 * HOUR) },
          ],
        })}
        cityNames={{}}
        now={NOW}
      />,
    );
    const items = [OTHER, "Лапа допомоги", UNDATED].map(
      (text) => screen.getByText(text).closest("li") as HTMLElement,
    );
    const order = items.map((item) => [...(item.parentElement?.children ?? [])].indexOf(item));
    expect(order).toEqual([0, 1, 2]);
    expect(within(items[0] as HTMLElement).getByText("Чекає понад 36 годин")).toBeTruthy();
    expect(within(items[2] as HTMLElement).queryByText("Чекає понад 36 годин")).toBeNull();
  });

  it("marks an application waiting longer than 36 hours", () => {
    const old = card({ appliedAt: new Date(NOW.getTime() - 37 * HOUR) });
    render(<ApplicationsBlock view={view({ applications: [old] })} cityNames={{}} now={NOW} />);
    expect(screen.getByText("Чекає понад 36 годин")).toBeTruthy();
  });

  it("names each possible duplicate and why, linking to it", () => {
    const flagged = card({
      duplicates: [{ kind: "same_link", shelterId: OTHER, shelterName: "Інший" }],
    });
    render(<ApplicationsBlock view={view({ applications: [flagged] })} cityNames={{}} now={NOW} />);
    const link = screen.getByRole("link", {
      name: "Можливий дублікат: Інший (те саме посилання)",
    });
    expect(link.getAttribute("href")).toBe(`/kabinet/prytulky/${OTHER}`);
  });

  it("lists accepted applications still shown early, with the days left", () => {
    render(
      <ApplicationsBlock
        view={view({
          applications: [],
          listedUnverified: [
            {
              shelterId: OTHER,
              name: "Схвалений",
              cityId: CITY,
              expiresAt: NOW,
              daysLeft: 22,
              remind: false,
            },
          ],
        })}
        cityNames={{}}
        now={NOW}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Заявки (0)" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Схвалений" })).toBeTruthy();
    expect(screen.getByText("До кінця показу: 22 дні")).toBeTruthy();
  });

  /** D3: money never goes live unchecked, so the queue shows S4's holder check beside «Схвалити». */
  it.each([
    [
      { kind: "registered_ngo", name: "ГО «Лапа»" },
      "Перевірте, що власник рахунку збігається з організацією",
      "Юридична особа: ГО «Лапа»",
    ],
    [
      { kind: "unregistered_initiative", name: "Олена К." },
      "Перевірте, що власник рахунку – контактна особа ініціативи",
      "Контактна особа: Олена К.",
    ],
    [
      null,
      "Перевірте, що власник рахунку збігається з організацією",
      "Юридична особа: Не записано",
    ],
  ] as const)(
    "a donation link's card names who should hold the account (%#)",
    (legalEntity, hint, holder) => {
      render(
        <ApplicationsBlock
          view={view({
            applications: [],
            pendingDonations: [
              {
                shelterId: OTHER,
                name: "Лапа",
                version: 2,
                proposedUrl: "https://send.monobank.ua/jar/abc",
                legalEntity,
              },
            ],
          })}
          cityNames={{}}
          now={NOW}
        />,
      );
      const donation = within(screen.getByRole("listitem"));
      expect(donation.getByText(hint)).toBeTruthy();
      // The name to compare sits before «Схвалити», where the decision is made.
      const name = donation.getByText(holder);
      const approve = donation.getByRole("button", { name: "Схвалити" });
      expect(name.compareDocumentPosition(approve) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    },
  );

  it("shows the funnel's counts per step for the last 30 days", () => {
    render(<ApplicationsBlock view={view()} cityNames={{}} now={NOW} />);
    const table = screen.getByRole("table", { name: "Реєстрації за 30 днів" });
    const row = within(table).getByRole("row", { name: /Підтвердили email/ });
    expect(within(row).getByText("4")).toBeTruthy();
    expect(within(table).getAllByRole("row")).toHaveLength(5);
  });
});

/** The row's decisions wait 10 s for «Скасувати» (owner, 2026-12-22): fake timers drive the window. */
const beaconUrl = (procedure: string) => `${window.location.origin}/api/kabinet/${procedure}`;

function decision(
  client: ApplicationsClient,
  props: Partial<ComponentProps<typeof ApplicationDecision>> = {},
) {
  return render(
    <ToastProvider dismissLabel="Закрити">
      <ApplicationDecision
        shelterId={SHELTER}
        version={3}
        name="Лапа"
        emailStatus="confirmed"
        organisationKind="charity_fund"
        link={LINK}
        cityName="Бровари"
        today="2026-11-20"
        client={client}
        {...props}
      />
    </ToastProvider>,
  );
}

const press = (element: HTMLElement) => act(() => element.click());
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value } });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
/** Lets the send's promise settle and React render what it set. */
const settle = () => act(async () => {});
const toastUndo = () => screen.getByRole("button", { name: "Скасувати" });

let beacon: ReturnType<typeof vi.fn>;

/** Fake timers and a recording `sendBeacon`, for the describes that drive the 10 s window. */
function withWindow() {
  beforeEach(() => {
    vi.useFakeTimers();
    beacon = vi.fn(() => true);
    Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

const beaconInput = (call: number): Record<string, unknown> =>
  (JSON.parse(String(beacon.mock.calls[call]?.[1])) as { json: Record<string, unknown> }).json;

const KEY = expect.stringMatching(/^[0-9a-f-]{36}$/);

describe("ApplicationDecision: «Схвалити» waits for «Скасувати»", () => {
  withWindow();
  it("sends nothing for 10 s, then once, with the card's version and a key; says so and re-reads", async () => {
    const { client, fns } = fakeClient();
    fns.accept.mockResolvedValue({ kind: "decided", status: "pending" });
    decision(client);
    await press(screen.getByRole("button", { name: "Схвалити" }));
    expect(screen.getByText("Схвалено")).toBeTruthy();
    await wait(UNDO_WINDOW_MS - 1);
    expect(fns.accept).not.toHaveBeenCalled();
    await wait(1);
    await settle();
    expect(fns.accept).toHaveBeenCalledTimes(1);
    expect(fns.accept).toHaveBeenCalledWith({
      shelterId: SHELTER,
      expectedVersion: 3,
      idempotencyKey: KEY,
    });
    expect(screen.getByText("Заявку схвалено")).toBeTruthy();
    expect(router.refresh).toHaveBeenCalled();
    // Sent is sent: a later hide sends nothing more.
    window.dispatchEvent(new Event("pagehide"));
    expect(beacon).not.toHaveBeenCalled();
  });

  it("«Скасувати» sends nothing, ever: not after the window, not when the tab closes", async () => {
    const { client, fns } = fakeClient();
    decision(client);
    await press(screen.getByRole("button", { name: "Схвалити" }));
    await press(toastUndo());
    await wait(UNDO_WINDOW_MS * 3);
    window.dispatchEvent(new Event("pagehide"));
    await settle();
    expect(fns.accept).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Схвалити" }).getAttribute("aria-disabled"),
    ).toBeNull();
  });

  it("a tab closing inside the window sends one beacon, and the timer sends nothing after it", async () => {
    const { client, fns } = fakeClient();
    decision(client);
    await press(screen.getByRole("button", { name: "Схвалити" }));
    window.dispatchEvent(new Event("pagehide"));
    window.dispatchEvent(new Event("pagehide"));
    await wait(UNDO_WINDOW_MS * 2);
    await settle();
    expect(beacon).toHaveBeenCalledTimes(1);
    expect(beacon.mock.calls[0]?.[0]).toBe(beaconUrl("registry/applications/accept"));
    expect(beaconInput(0)).toEqual({ shelterId: SHELTER, expectedVersion: 3, idempotencyKey: KEY });
    expect(fns.accept).not.toHaveBeenCalled();
  });

  const setVisibility = (state: "hidden" | "visible") => {
    Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  };

  it("a tab hidden and shown again inside the window sends nothing, and «Скасувати» still works", async () => {
    const { client, fns } = fakeClient();
    decision(client);
    await press(screen.getByRole("button", { name: "Схвалити" }));
    setVisibility("hidden");
    await wait(UNDO_WINDOW_MS / 2);
    setVisibility("visible");
    expect(beacon).not.toHaveBeenCalled();
    expect(fns.accept).not.toHaveBeenCalled();
    await press(toastUndo());
    await wait(UNDO_WINDOW_MS * 2);
    window.dispatchEvent(new Event("pagehide"));
    await settle();
    expect(fns.accept).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
  });

  it("a tab hidden past the window sends once through the ordinary call, and its answer shows", async () => {
    const { client, fns } = fakeClient();
    fns.accept.mockResolvedValue({ kind: "already_decided", status: "pending" });
    decision(client);
    await press(screen.getByRole("button", { name: "Схвалити" }));
    setVisibility("hidden");
    await wait(UNDO_WINDOW_MS);
    await settle();
    setVisibility("visible");
    expect(beacon).not.toHaveBeenCalled();
    expect(fns.accept).toHaveBeenCalledTimes(1);
    expect(screen.getByText("З поточного статусу так не можна. Сторінку оновлено.")).toBeTruthy();
    expect(router.refresh).toHaveBeenCalled();
  });

  it("a refusal after the window is said in the row, not in a toast", async () => {
    const { client, fns } = fakeClient();
    fns.accept.mockResolvedValue({ kind: "email_unconfirmed" });
    decision(client);
    await press(screen.getByRole("button", { name: "Схвалити" }));
    await wait(UNDO_WINDOW_MS);
    await settle();
    expect(screen.getByRole("alert").textContent).toBe(
      "Не вдалося схвалити: Email не підтверджено. Спробуйте ще раз.",
    );
    expect(screen.queryByText("Схвалено")).toBeNull();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("a failed send is said in the row and the buttons work again", async () => {
    const { client, fns } = fakeClient();
    fns.accept.mockRejectedValue(apiError("INTERNAL_SERVER_ERROR"));
    decision(client);
    await press(screen.getByRole("button", { name: "Схвалити" }));
    await wait(UNDO_WINDOW_MS);
    await settle();
    expect(screen.getByRole("alert").textContent).toBe("Не вдалося. Спробуйте ще раз.");
    expect(
      screen.getByRole("button", { name: "Схвалити" }).getAttribute("aria-disabled"),
    ).toBeNull();
  });

  it("a second tap while the toast is up starts nothing more", async () => {
    const { client, fns } = fakeClient();
    fns.accept.mockResolvedValue({ kind: "decided", status: "pending" });
    decision(client);
    const button = screen.getByRole("button", { name: "Схвалити" });
    await press(button);
    await press(button);
    expect(screen.getAllByText("Схвалено")).toHaveLength(1);
    await wait(UNDO_WINDOW_MS);
    await settle();
    expect(fns.accept).toHaveBeenCalledTimes(1);
  });
});

describe("ApplicationDecision: the email gate (D1)", () => {
  withWindow();
  it("neither approval does anything while the email is unconfirmed", async () => {
    const { client, fns } = fakeClient();
    decision(client, { emailStatus: "unconfirmed" });
    const accept = screen.getByRole("button", { name: "Схвалити" });
    const verify = screen.getByRole("button", { name: "Схвалити й підтвердити" });
    expect(accept.getAttribute("aria-disabled")).toBe("true");
    expect(verify.getAttribute("aria-disabled")).toBe("true");
    await press(accept);
    await press(verify);
    await wait(UNDO_WINDOW_MS);
    expect(screen.queryByRole("textbox", { name: "Код ЄДРПОУ" })).toBeNull();
    expect(screen.queryByText("Схвалено")).toBeNull();
    expect(fns.accept).not.toHaveBeenCalled();
    expect(fns.verify).not.toHaveBeenCalled();
  });
});

describe("ApplicationDecision: «Схвалити й підтвердити»", () => {
  withWindow();
  const openForm = () => press(screen.getByRole("button", { name: "Схвалити й підтвердити" }));
  const submitButton = () => {
    const buttons = screen.getAllByRole("button", { name: "Схвалити й підтвердити" });
    return buttons[buttons.length - 1] as HTMLElement;
  };

  it("opens below the row, prefilled from «Хто ви» and the name, the ЄДРПОУ empty, submit last", async () => {
    const { client } = fakeClient();
    decision(client, { organisationKind: "public_organisation", name: "Лапа допомоги" });
    await openForm();
    expect(
      (screen.getByRole("radio", { name: "Громадська організація чи фонд" }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(
      (screen.getByRole("textbox", { name: "Юридична особа" }) as HTMLInputElement).value,
    ).toBe("Лапа допомоги");
    expect((screen.getByRole("textbox", { name: "Код ЄДРПОУ" }) as HTMLInputElement).value).toBe(
      "",
    );
    expect(screen.getByText("Код ЄДРПОУ – 8 цифр.")).toBeTruthy();
    expect(screen.getByText("Бровари")).toBeTruthy();
    expect(screen.getByRole("group", { name: "Дата реєстрації" })).toBeTruthy();
    // The submit is the form's last control, so on a phone nothing needs scrolling back up to.
    const form = submitButton().closest("form") as HTMLFormElement;
    const controls = form.querySelectorAll("input, button, a");
    expect(controls.item(controls.length - 1)).toBe(submitButton());
  });

  it.each([
    ["shelter", null],
    [null, null],
    ["volunteer_initiative", "unregistered_initiative"],
    ["individual_volunteer", "unregistered_initiative"],
    ["charity_fund", "registered_ngo"],
    ["public_organisation", "registered_ngo"],
  ] as const)("«Хто ви» %s starts the legal form at %s", async (kind, expected) => {
    expect(legalKindOfOrganisation(kind)).toBe(expected);
    const { client } = fakeClient();
    decision(client, { organisationKind: kind });
    await openForm();
    const checked = screen
      .getAllByRole("radio")
      .filter((radio) => (radio as HTMLInputElement).checked)
      .map((radio) => radio.getAttribute("value"));
    expect(checked).toEqual(expected === null ? [] : [expected]);
  });

  it("an initiative gets the note and the card link, and no form to send", async () => {
    const { client } = fakeClient();
    decision(client, { organisationKind: "volunteer_initiative" });
    await openForm();
    expect(
      screen.getByText(
        "Ініціативі потрібна рекомендація або документи постійної роботи – перевірте в картці.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Відкрити картку" }).getAttribute("href")).toContain(
      SHELTER,
    );
    expect(screen.queryByRole("textbox", { name: "Код ЄДРПОУ" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Схвалити й підтвердити" })).toHaveLength(1);
  });

  it("the submit stays inert until the open sources are ticked; then it waits, and sends once", async () => {
    const { client, fns } = fakeClient();
    fns.verify.mockResolvedValue({ kind: "decided", status: "verified" });
    decision(client, { organisationKind: null });
    await openForm();
    await press(screen.getByRole("radio", { name: "ФОП" }));
    expect(screen.queryByRole("group", { name: "Дата реєстрації" })).toBeNull();
    type("Юридична особа", "ФОП Коваль О. І.");
    type("Код ЄДРПОУ", "12345678");
    type("Вулиця, будинок", "вул. Липова, 3");
    expect(submitButton().getAttribute("aria-disabled")).toBe("true");
    await press(submitButton());
    expect(screen.queryByText("Схвалено й підтверджено")).toBeNull();
    expect(screen.getByRole("link", { name: LINK })).toBeTruthy();
    await press(screen.getByRole("checkbox", { name: "Відкриті джерела перевірено" }));
    expect(submitButton().getAttribute("aria-disabled")).toBeNull();
    await press(submitButton());
    expect(screen.getByText("Схвалено й підтверджено")).toBeTruthy();
    expect(fns.verify).not.toHaveBeenCalled();
    await wait(UNDO_WINDOW_MS);
    await settle();
    expect(fns.verify).toHaveBeenCalledTimes(1);
    expect(fns.verify).toHaveBeenCalledWith({
      shelterId: SHELTER,
      expectedVersion: 3,
      idempotencyKey: KEY,
      legalEntity: { kind: "sole_proprietor", legalName: "ФОП Коваль О. І.", edrpou: "12345678" },
      street: "вул. Липова, 3",
      openSourcesChecked: true,
    });
    expect(screen.getByText("Заявку схвалено")).toBeTruthy();
  });

  it("a missing street or ЄДРПОУ is said on its field, and nothing starts", async () => {
    const { client, fns } = fakeClient();
    decision(client, { organisationKind: null });
    await openForm();
    await press(screen.getByRole("radio", { name: "ФОП" }));
    await press(screen.getByRole("checkbox", { name: "Відкриті джерела перевірено" }));
    await press(submitButton());
    expect(screen.getAllByText("Це поле потрібне.")).toHaveLength(2);
    expect(screen.queryByText("Схвалено й підтверджено")).toBeNull();
    await wait(UNDO_WINDOW_MS);
    expect(fns.verify).not.toHaveBeenCalled();
  });

  it("an application with no link can't be ticked, so the submit stays inert", async () => {
    const { client } = fakeClient();
    decision(client, { link: null });
    await openForm();
    const tick = screen.getByRole("checkbox", { name: "Відкриті джерела перевірено" });
    expect((tick as HTMLInputElement).disabled).toBe(true);
    expect(submitButton().getAttribute("aria-disabled")).toBe("true");
  });

  it("a tab closing in the window sends the whole form by beacon, once", async () => {
    const { client, fns } = fakeClient();
    decision(client, { organisationKind: null });
    await openForm();
    await press(screen.getByRole("radio", { name: "ФОП" }));
    type("Код ЄДРПОУ", "12345678");
    type("Вулиця, будинок", "вул. Липова, 3");
    await press(screen.getByRole("checkbox", { name: "Відкриті джерела перевірено" }));
    await press(submitButton());
    window.dispatchEvent(new Event("pagehide"));
    window.dispatchEvent(new Event("pagehide"));
    await wait(UNDO_WINDOW_MS);
    await settle();
    expect(beacon).toHaveBeenCalledTimes(1);
    expect(beacon.mock.calls[0]?.[0]).toBe(beaconUrl("registry/applications/acceptAndVerify"));
    expect(beaconInput(0)).toEqual({
      shelterId: SHELTER,
      expectedVersion: 3,
      idempotencyKey: KEY,
      legalEntity: { kind: "sole_proprietor", legalName: "Лапа", edrpou: "12345678" },
      street: "вул. Липова, 3",
      openSourcesChecked: true,
    });
    expect(fns.verify).not.toHaveBeenCalled();
  });
});

describe("ApplicationDecision: «Відхилити»", () => {
  it("a preset, sent at once with no note; a refusal keeps the dialog open", async () => {
    const { client, fns } = fakeClient();
    fns.reject.mockRejectedValueOnce(apiError("INTERNAL_SERVER_ERROR"));
    fns.reject.mockResolvedValueOnce({ kind: "decided", status: "rejected" });
    decision(client, { emailStatus: "unconfirmed" });
    await userEvent.click(screen.getByRole("button", { name: "Відхилити" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Відхилити «Лапа»?" }));
    const confirm = dialog.getByRole("button", { name: "Відхилити" });
    await userEvent.click(confirm);
    expect(fns.reject).not.toHaveBeenCalled();
    await userEvent.selectOptions(
      dialog.getByRole("combobox", { name: "Причина" }),
      "duplicate_submission",
    );
    await userEvent.click(confirm);
    expect(fns.reject).toHaveBeenCalledWith({
      shelterId: SHELTER,
      expectedVersion: 3,
      reason: { code: "duplicate_submission", note: null },
    });
    expect(await dialog.findByRole("alert")).toBeTruthy();
    // Said once: the card keeps quiet while the dialog carries the alert.
    expect(screen.getAllByRole("alert", { hidden: true })).toHaveLength(1);
    await userEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText("Відхилено")).toBeTruthy();
  });
});

describe("reasonOf", () => {
  it("needs a code, and the text for «Інше» only", () => {
    expect(reasonOf("", "")).toBeNull();
    expect(reasonOf("other", "  ")).toBeNull();
    expect(reasonOf("other", " Немає контактів ")).toEqual({
      code: "other",
      note: "Немає контактів",
    });
    expect(reasonOf("not_animal_welfare", " ")).toEqual({
      code: "not_animal_welfare",
      note: null,
    });
  });
});

function donation(client: ApplicationsClient) {
  return render(
    <ToastProvider dismissLabel="Закрити">
      <DonationQueueDecision
        shelterId={SHELTER}
        version={4}
        proposedUrl="https://send.monobank.ua/jar/abc"
        client={client}
      />
    </ToastProvider>,
  );
}

describe("DonationQueueDecision", () => {
  withWindow();
  it("«Схвалити» waits 10 s, then approves the proposal at the version read, with a key", async () => {
    const { client, fns } = fakeClient();
    fns.approve.mockResolvedValue({});
    donation(client);
    await press(screen.getByRole("button", { name: "Схвалити" }));
    expect(screen.getByText("Посилання схвалено")).toBeTruthy();
    await wait(UNDO_WINDOW_MS - 1);
    expect(fns.approve).not.toHaveBeenCalled();
    await wait(1);
    await settle();
    expect(fns.approve).toHaveBeenCalledTimes(1);
    expect(fns.approve).toHaveBeenCalledWith({
      shelterId: SHELTER,
      expectedVersion: 4,
      idempotencyKey: KEY,
    });
    expect(screen.getByText("Посилання схвалено.")).toBeTruthy();
  });

  it("«Скасувати» sends nothing; a tab closing in a new window sends one beacon", async () => {
    const { client, fns } = fakeClient();
    donation(client);
    await press(screen.getByRole("button", { name: "Схвалити" }));
    await press(toastUndo());
    await wait(UNDO_WINDOW_MS);
    expect(fns.approve).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
    await press(screen.getByRole("button", { name: "Схвалити" }));
    window.dispatchEvent(new Event("pagehide"));
    await wait(UNDO_WINDOW_MS);
    expect(beacon).toHaveBeenCalledTimes(1);
    expect(beacon.mock.calls[0]?.[0]).toBe(beaconUrl("registry/donation/approve"));
    expect(beaconInput(0)).toEqual({ shelterId: SHELTER, expectedVersion: 4, idempotencyKey: KEY });
    expect(fns.approve).not.toHaveBeenCalled();
  });

  it("a proposal changed meanwhile is CONFLICT: said, and the page re-read", async () => {
    vi.useRealTimers();
    const { client, fns } = fakeClient();
    fns.rejectDonation.mockRejectedValue(apiError("CONFLICT"));
    donation(client);
    await userEvent.click(screen.getByRole("button", { name: "Відхилити" }));
    expect(
      await screen.findByText("Пропозиція змінилася, поки сторінка була відкрита. Тут – поточна."),
    ).toBeTruthy();
    expect(router.refresh).toHaveBeenCalled();
  });
});
