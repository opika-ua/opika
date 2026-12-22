import type { KabinetShelterView } from "@opika/contracts";
import {
  CONTACT_TOO_MANY_CHANNELS_MESSAGE,
  SHELTER_DESCRIPTION_TOO_LONG_MESSAGE,
} from "@opika/domain";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { KabinetProfileClient } from "../../../api/kabinet-browser-client";
import type { DonationOutcome } from "./donation-outcome";
import { LiveVerificationChip, LiveVerificationStatus } from "./LiveVerificationStatus";
import { ProfileEditor } from "./ProfileEditor";

/**
 * K4's editor, behaviour only (Oleksii, 2026-10-17: "Test logic, not looks").
 * Every string asserted here is Oleksii's Ukrainian transcribed from his K4
 * file (`k4-copy-uk.md`) and his later "K4 copy fixes", never read from
 * `uk.ts`, so a drift in the catalogue fails here. The API is a fake client
 * with the browser client's shape; the server side of each call is
 * `handlers.test.ts`'s.
 */

const baseView = (overrides: Partial<KabinetShelterView> = {}): KabinetShelterView => ({
  id: "51000000-0000-4000-8000-000000000001" as KabinetShelterView["id"],
  displayName: "Притулок «Домівка»",
  earlyListing: { kind: "none" },
  registration: { source: "operator" },
  description: { uk: "Опис", en: null },
  organisationKind: null,
  legalEntity: {
    kind: "registered_ngo",
    legalName: "ГО «Домівка для хвостатих»",
    edrpou: "43218765" as never,
    registeredAt: new Date("2020-01-01T00:00:00Z"),
  },
  cityId: "c1000000-0000-4000-8000-000000000001" as never,
  premises: {
    kind: "address",
    address: {
      line1: "вул. Київська, 300",
      line2: null,
      postalCode: "07400",
      cityId: "c1000000-0000-4000-8000-000000000001" as never,
      district: null,
      coordinates: { lat: 50.5, lng: 30.8 },
    },
  },
  contact: {
    primary: { kind: "phone", e164: "+380671234567" },
    additional: [{ kind: "telegram", handle: "domivka_brovary" }],
  },
  donation: { url: "https://dobro.ua/fund/domivka", provider: "other" },
  pendingDonation: null,
  logo: null,
  version: 3,
  verification: { status: "verified", since: new Date("2025-03-14T10:00:00Z") },
  ...overrides,
});

const apiError = (code: string) => Object.assign(new Error(code), { code });

type Fake = {
  [K in keyof KabinetProfileClient["shelter"]["profile"]]: ReturnType<typeof vi.fn>;
};

function fakeClient(view: KabinetShelterView, overrides: Partial<Fake> = {}) {
  const echo = (patch: (input: never) => Partial<KabinetShelterView>) =>
    vi.fn(async (input: never) => ({ ...view, version: view.version + 1, ...patch(input) }));
  const fns: Fake = {
    get: vi.fn(async () => view),
    updateContact: echo((input: { contact: KabinetShelterView["contact"] }) => ({
      contact: input.contact,
    })),
    updateDescription: echo((input: { description: KabinetShelterView["description"] }) => ({
      description: input.description,
    })),
    proposeDonation: echo((input: { url: string }) => ({
      pendingDonation: {
        link: { url: input.url, provider: "other" },
        proposedAt: new Date("2026-10-17T09:00:00Z"),
        proposedBy: "33333333-3333-4333-8333-333333333333" as never,
      },
    })),
    cancelDonationProposal: echo(() => ({ pendingDonation: null })),
    updateIdentity: echo((input: { displayName: string }) => ({ displayName: input.displayName })),
    updateOrganisationKind: echo(
      (input: { organisationKind: KabinetShelterView["organisationKind"] }) => ({
        organisationKind: input.organisationKind,
      }),
    ),
    pause: echo((input: { reason: { code: "relocation"; note: string | null } }) => ({
      verification: {
        status: "paused",
        since: new Date("2026-10-17T09:00:00Z"),
        reason: input.reason,
      },
    })),
    resume: echo(() => ({
      verification: { status: "verified", since: new Date("2025-03-14T10:00:00Z") },
    })),
    ...overrides,
  };
  return { fns, client: { shelter: { profile: fns } } as unknown as KabinetProfileClient };
}

function renderEditor(
  options: {
    view?: KabinetShelterView;
    overrides?: Partial<Fake>;
    donationOutcome?: DonationOutcome;
    identityEditable?: boolean;
  } = {},
) {
  const view = options.view ?? baseView();
  const { fns, client } = fakeClient(view, options.overrides);
  render(
    <ProfileEditor
      initialView={view}
      cityName="Бровари"
      operatorName="Олексій"
      donationOutcome={options.donationOutcome ?? { kind: "none" }}
      identityEditable={options.identityEditable ?? false}
      client={client}
    />,
  );
  return fns;
}

/** Selects the sub-tab (every panel stays mounted, only the active one is visible), then the section. */
const inTab = (tab: string, name: string) => {
  fireEvent.click(screen.getByRole("tab", { name: tab }));
  return screen.getByRole("region", { name });
};
/** A tab whose section has no heading of its own: the panel, named by its tab, is the scope. */
const inPanel = (tab: string) => {
  fireEvent.click(screen.getByRole("tab", { name: tab }));
  return screen.getByRole("tabpanel", { name: tab });
};
const contacts = () => inPanel("Контакти");
const about = () => inTab("Профіль", "Про притулок");
const aboutField = () =>
  within(about()).getByRole("textbox", { name: "Про притулок" }) as HTMLTextAreaElement;
const donation = () => inPanel("Збір коштів");

describe("contacts (answer 3, answer 4)", () => {
  it("offers save and cancel only once something changed, and cancel puts the stored values back", async () => {
    renderEditor();
    const c = within(contacts());
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380 50 111-22-33");
    expect(screen.getByRole("button", { name: "Зберегти" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Скасувати" }));
    expect((phone as HTMLInputElement).value).toBe("+380671234567");
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
  });

  it("normalises silently and saves with the version it read, then confirms with the time", async () => {
    const fns = renderEditor();
    const c = within(contacts());
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380 50 111-22-33");
    const telegram = c.getByLabelText(/^Telegram/);
    await userEvent.clear(telegram);
    await userEvent.type(telegram, "t.me/lapa_shelter");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(fns.updateContact).toHaveBeenCalledWith({
      contact: {
        primary: { kind: "phone", e164: "+380501112233" },
        additional: [{ kind: "telegram", handle: "lapa_shelter" }],
      },
      expectedVersion: 3,
    });
    // The confirmation is in the pill and repeated in the status line under the tabs.
    expect(screen.getAllByText(/^Усі зміни збережено$/)).toHaveLength(2);
  });

  it("names the bad field with his message and sends nothing", async () => {
    const fns = renderEditor();
    const c = within(contacts());
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380670000002213");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(
      c.getByText("Вкажіть український номер: +380 і ще 9 цифр, наприклад +380 67 123 45 67."),
    ).toBeTruthy();
    expect(phone.getAttribute("aria-invalid")).toBe("true");
    expect(fns.updateContact).not.toHaveBeenCalled();
  });

  it("names a bad form link under its own field and counts it with the others", async () => {
    const fns = renderEditor();
    const c = within(contacts());
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380670000002213");
    const form = c.getByRole("textbox", { name: /Анкета/ });
    await userEvent.type(form, "http://forms.example/anketa");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(form.getAttribute("aria-invalid")).toBe("true");
    expect(c.getByText("Лише посилання, що починаються з https://.")).toBeTruthy();
    expect(screen.getAllByText("Перевірте 2 поля").length).toBeGreaterThan(0);
    expect(fns.updateContact).not.toHaveBeenCalled();
  });

  it("a stored contact over the cap loads with the cap's message; removing a row lets it save", async () => {
    const email = (n: number) => ({ kind: "email", address: `a${n}@domivka.example` }) as const;
    const fns = renderEditor({
      view: baseView({
        contact: {
          primary: { kind: "phone", e164: "+380671234567" },
          additional: [email(1), email(2), email(3), email(4), email(5)],
        },
      }),
    });
    const c = within(contacts());
    const message = "Можна залишити до 4 інших способів звʼязку. Приберіть зайві, щоб зберегти.";
    expect(c.getByText(message)).toBeTruthy();
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "067 123 45 67");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(c.getByRole("alert").textContent).toBe(message);
    expect(fns.updateContact).not.toHaveBeenCalled();

    const rows = c.getAllByRole("group", { name: /Інший спосіб звʼязку/ });
    expect(rows).toHaveLength(5);
    await userEvent.click(within(rows[4] as HTMLElement).getByRole("button", { name: "Прибрати" }));
    expect(c.queryByText(message)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(fns.updateContact).toHaveBeenCalledTimes(1);
  });

  it("maps the server's channel-cap refusal to the same message", async () => {
    const fns = renderEditor({
      overrides: {
        updateContact: vi.fn(async () => {
          throw Object.assign(new Error("BAD_REQUEST"), {
            code: "BAD_REQUEST",
            data: {
              issues: [
                { path: ["contact", "additional"], message: CONTACT_TOO_MANY_CHANNELS_MESSAGE },
              ],
            },
          });
        }),
      },
    });
    const c = within(contacts());
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "067 123 45 67");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(fns.updateContact).toHaveBeenCalledTimes(1);
    expect((await c.findByRole("alert")).textContent).toBe(
      "Можна залишити до 4 інших способів звʼязку. Приберіть зайві, щоб зберегти.",
    );
  });

  it("refuses to save with no channel at all", async () => {
    const fns = renderEditor();
    const c = within(contacts());
    await userEvent.clear(c.getByLabelText(/^Телефон/));
    await userEvent.clear(c.getByLabelText(/^Telegram/));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    // K4-B4, answer 3: his U+02BC apostrophe.
    expect(c.getByRole("alert").textContent).toBe("Залиште хоча б один спосіб звʼязку.");
    expect(fns.updateContact).not.toHaveBeenCalled();
  });

  it("CONFLICT: says so in the bar, keeps nothing saved, and shows the current version on request", async () => {
    const current = baseView({
      version: 9,
      contact: { primary: { kind: "phone", e164: "+380509999999" }, additional: [] },
    });
    const fns = renderEditor({
      overrides: {
        updateContact: vi.fn(async () => {
          throw apiError("CONFLICT");
        }),
        get: vi.fn(async () => current),
      },
    });
    const c = within(contacts());
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380501112233");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(
      screen.getAllByText(
        "Профіль змінили після того, як ви його відкрили. Ваші зміни не збережено. Ось поточна версія – внесіть зміни ще раз.",
      ),
    ).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Показати поточну версію" }));
    expect(fns.get).toHaveBeenCalledOnce();
    expect((c.getByLabelText(/^Телефон/) as HTMLInputElement).value).toBe("+380509999999");
    expect((c.getByLabelText(/^Telegram/) as HTMLInputElement).value).toBe("");
  });

  it("a lost connection: the short failure in the bar and a retry that sends again", async () => {
    const updateContact = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(baseView({ version: 4 }));
    renderEditor({ overrides: { updateContact } });
    const c = within(contacts());
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380501112233");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(screen.getAllByText("Не вдалося зберегти")).toHaveLength(2);
    // The longer text never shows beside the short one.
    expect(screen.queryByText(/^Не збереглося/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Спробувати ще раз" }));
    expect(updateContact).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Не вдалося зберегти")).toBeNull();
  });

  it("stored contacts that don't fit show as editable «other» rows of any kind; adding stops at four rows", async () => {
    renderEditor({
      view: baseView({
        contact: {
          primary: { kind: "email", address: "a@example.org" },
          additional: [
            { kind: "email", address: "b@example.org" },
            { kind: "email", address: "c@example.org" },
            { kind: "email", address: "d@example.org" },
          ],
        },
      }),
    });
    const c = within(contacts());
    const rows = c.getAllByRole("group", { name: /Інший спосіб звʼязку/ });
    expect(rows).toHaveLength(4);
    const kindOptions = within(rows[0] as HTMLElement)
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(kindOptions).toEqual([
      "Телефон",
      "Telegram",
      "Viber",
      "WhatsApp",
      "Електронна пошта",
      "Сайт",
      "Instagram",
      "Facebook",
    ]);
    expect(c.queryByRole("button", { name: "Додати ще один спосіб звʼязку" })).toBeNull();
    await userEvent.click(within(rows[1] as HTMLElement).getByRole("button", { name: "Прибрати" }));
    await userEvent.click(c.getByRole("button", { name: "Додати ще один спосіб звʼязку" }));
    const added = c.getAllByRole("group", { name: /Інший спосіб звʼязку/ })[3] as HTMLElement;
    expect(
      within(added)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Viber", "WhatsApp", "Електронна пошта", "Сайт", "Instagram", "Facebook"]);
    // The form has its own field; it is never offered as an «other» kind.
    expect(c.getByRole("textbox", { name: /Анкета/ })).toBeTruthy();
  });

  it("takes an Instagram @handle and a Facebook link in new rows and saves their canonical forms", async () => {
    const fns = renderEditor();
    const c = within(contacts());
    const addRow = async (kind: string, value: string) => {
      await userEvent.click(c.getByRole("button", { name: "Додати ще один спосіб звʼязку" }));
      const row = c.getAllByRole("group", { name: /Інший спосіб звʼязку/ }).at(-1) as HTMLElement;
      await userEvent.selectOptions(within(row).getByLabelText("Тип"), kind);
      await userEvent.type(within(row).getByLabelText(kind), value);
    };
    await addRow("Instagram", "@Dobri_Lapy");
    await addRow("Facebook", "https://m.facebook.com/dobri.lapy/?ref=x");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(fns.updateContact).toHaveBeenCalledWith(
      expect.objectContaining({
        contact: expect.objectContaining({
          additional: expect.arrayContaining([
            { kind: "instagram", handle: "dobri_lapy" },
            { kind: "facebook", url: "https://www.facebook.com/dobri.lapy" },
          ]),
        }),
      }),
    );
  });

  it("names a bad Instagram or Facebook value with its own message and sends nothing", async () => {
    const fns = renderEditor();
    const c = within(contacts());
    for (const [kind, value] of [
      ["Instagram", "https://instagram.com/p/abc"],
      ["Facebook", "https://evil.example/dobri.lapy"],
    ] as const) {
      await userEvent.click(c.getByRole("button", { name: "Додати ще один спосіб звʼязку" }));
      const row = c.getAllByRole("group", { name: /Інший спосіб звʼязку/ }).at(-1) as HTMLElement;
      await userEvent.selectOptions(within(row).getByLabelText("Тип"), kind);
      await userEvent.type(within(row).getByLabelText(kind), value);
    }
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(
      c.getByText(
        "Нікнейм в Instagram: до 30 латинських літер, цифр, крапок або підкреслень. Можна вставити посилання на профіль.",
      ),
    ).toBeTruthy();
    expect(
      c.getByText(
        "Потрібне посилання на сторінку в Facebook, наприклад https://www.facebook.com/…",
      ),
    ).toBeTruthy();
    expect(fns.updateContact).not.toHaveBeenCalled();
  });

  it("shows his contacts caption (K4-B4, answer 1: reveal views carry the current contacts)", () => {
    renderEditor();
    expect(
      within(contacts()).getByText(
        "Нові контакти побачать одразу після збереження – коли натиснуть «Дати сімʼю».",
      ),
    ).toBeTruthy();
    // CB-B1, item 1
    expect(
      within(contacts()).getByText(
        "Ці контакти бачить людина, коли натискає «Дати сімʼю», – і пише вам сама. Листування йде напряму, без посередників.",
      ),
    ).toBeTruthy();
  });
});

describe("per-section saves share one version (answer 1)", () => {
  it("saving contacts and then the shelter's text sends the version the first save returned", async () => {
    const fns = renderEditor();
    const c = within(contacts());
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380501112233");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    await userEvent.type(aboutField(), " Пишіть.");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(fns.updateDescription).toHaveBeenCalledWith(
      expect.objectContaining({ expectedVersion: 4 }),
    );
  });
});

describe("the shelter's text («Про притулок»)", () => {
  /** `Intl` puts a no-break space in 1,500; the text queries collapse it to a plain one. */
  const counter = (count: number | string) => `${count} з 1 500 символів`;
  const TOO_LONG = "Текст довший за 1 500 символів. Скоротіть його, щоб зберегти.";
  const paste = async (text: string) => {
    await userEvent.click(aboutField());
    await userEvent.paste(text);
  };
  const save = () => userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
  const withText = (text: string | null) =>
    baseView({ description: text === null ? null : { uk: text, en: null } });

  it("shows the owner's hint and the live-on-save caption, and no preview", () => {
    renderEditor();
    const section = within(about());
    expect(
      section.getByText(
        "Розкажіть, хто ви і як працюєте. Варто додати, як часто ви оновлюєте картки.",
      ),
    ).toBeTruthy();
    expect(
      section.getByText("Текст зʼявиться на сторінці притулку одразу після збереження."),
    ).toBeTruthy();
    expect(section.queryByText(/Так це виглядає/)).toBeNull();
  });

  it("loads the stored text, and an empty one as an empty field", () => {
    renderEditor({ view: withText("Волонтери з Броварів.") });
    expect(aboutField().value).toBe("Волонтери з Броварів.");
    cleanup();
    renderEditor({ view: withText(null) });
    expect(aboutField().value).toBe("");
  });

  it("counts characters as «{count} з 1 500 символів», and the extra ones past the cap", async () => {
    renderEditor({ view: withText(null) });
    const section = within(about());
    await userEvent.type(aboutField(), "Оновлюємо щодня");
    expect(section.getByText(counter(15))).toBeTruthy();
    await userEvent.clear(aboutField());
    await paste("а".repeat(1505));
    expect(section.getByText("Зайвих символів: 5")).toBeTruthy();
  });

  it("makes the counter a polite live region only near the cap", async () => {
    renderEditor({ view: withText(null) });
    const section = within(about());
    expect(section.getByText(counter(0)).getAttribute("aria-live")).toBe("off");
    await paste("а".repeat(1450));
    expect(section.getByText(counter("1 450")).getAttribute("aria-live")).toBe("polite");
  });

  it("saves the typed text trimmed with the version read; the stored English goes back as it is", async () => {
    const stored = { text: "A small shelter.", provenance: "human" as const };
    const fns = renderEditor({
      view: baseView({ description: { uk: "Невеликий притулок.", en: stored } }),
    });
    await userEvent.type(aboutField(), " Пишіть.  ");
    await save();
    expect(fns.updateDescription).toHaveBeenCalledWith({
      description: { uk: "Невеликий притулок. Пишіть.", en: stored },
      expectedVersion: 3,
    });
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
  });

  it("a blank text is saved as no text (null)", async () => {
    const fns = renderEditor();
    await userEvent.clear(aboutField());
    await userEvent.type(aboutField(), "   ");
    await save();
    expect(fns.updateDescription).toHaveBeenCalledWith({ description: null, expectedVersion: 3 });
  });

  it("takes braces and line breaks as plain text", async () => {
    const fns = renderEditor({ view: withText(null) });
    await userEvent.type(aboutField(), "Пишіть {{щодня}.{Enter}Дякуємо.");
    await save();
    expect(fns.updateDescription).toHaveBeenCalledWith({
      description: { uk: "Пишіть {щодня}.\nДякуємо.", en: null },
      expectedVersion: 3,
    });
  });

  it("accepts exactly 1,500 characters and refuses 1,501 on the page, sending nothing", async () => {
    const fns = renderEditor({ view: withText(null) });
    await paste("а".repeat(1500));
    await save();
    expect(fns.updateDescription).toHaveBeenCalledTimes(1);
    cleanup();
    const refused = renderEditor({ view: withText(null) });
    await paste("а".repeat(1501));
    expect(within(about()).getByText(TOO_LONG)).toBeTruthy();
    await save();
    expect(refused.updateDescription).not.toHaveBeenCalled();
    expect(aboutField().getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(aboutField());
  });

  it("a stored text over the cap loads with the over-limit counter and the message at once", () => {
    renderEditor({ view: withText("а".repeat(1520)) });
    const section = within(about());
    expect(section.getByText("Зайвих символів: 20")).toBeTruthy();
    expect(section.getByText(TOO_LONG)).toBeTruthy();
    expect(aboutField().getAttribute("aria-invalid")).toBe("true");
    expect(aboutField().value).toHaveLength(1520);
  });

  it("an untouched over-cap text does not block saving the contacts, and is not sent", async () => {
    const fns = renderEditor({ view: withText("а".repeat(1520)) });
    const phone = within(contacts()).getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380501112233");
    await save();
    expect(fns.updateContact).toHaveBeenCalledTimes(1);
    expect(fns.updateDescription).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
  });

  it("once edited, the over-cap text is refused on the page until it is trimmed, then saves", async () => {
    const fns = renderEditor({ view: withText("а".repeat(1520)) });
    await userEvent.type(aboutField(), "б");
    await save();
    expect(fns.updateDescription).not.toHaveBeenCalled();
    expect(within(about()).getByText(TOO_LONG)).toBeTruthy();
    await userEvent.clear(aboutField());
    await userEvent.type(aboutField(), "Коротко.");
    expect(within(about()).queryByText(TOO_LONG)).toBeNull();
    await save();
    expect(fns.updateDescription).toHaveBeenCalledWith({
      description: { uk: "Коротко.", en: null },
      expectedVersion: 3,
    });
  });

  it("a server refusal with the cap's fixed message shows the same message, then clears when edited", async () => {
    const tooLong = Object.assign(new Error("BAD_REQUEST"), {
      code: "BAD_REQUEST",
      data: {
        issues: [{ path: ["description", "uk"], message: SHELTER_DESCRIPTION_TOO_LONG_MESSAGE }],
      },
    });
    const fns = renderEditor({
      view: withText(null),
      overrides: { updateDescription: vi.fn(async () => Promise.reject(tooLong)) },
    });
    await userEvent.type(aboutField(), "Невелика.");
    await save();
    expect(fns.updateDescription).toHaveBeenCalledTimes(1);
    expect(within(about()).getByText(TOO_LONG)).toBeTruthy();
    expect(screen.queryByText("Не вдалося зберегти")).toBeNull();
    await userEvent.type(aboutField(), "!");
    expect(within(about()).queryByText(TOO_LONG)).toBeNull();
  });

  it("another BAD_REQUEST is the generic failure, not the cap's message", async () => {
    renderEditor({
      view: withText(null),
      overrides: { updateDescription: vi.fn(async () => Promise.reject(apiError("BAD_REQUEST"))) },
    });
    await userEvent.type(aboutField(), "Невелика.");
    await save();
    expect(within(about()).queryByText(TOO_LONG)).toBeNull();
    expect(screen.getAllByText("Не вдалося зберегти").length).toBeGreaterThan(0);
  });

  it("a CONFLICT offers the current version, which replaces the field", async () => {
    const current = baseView({ version: 4, description: { uk: "Хтось змінив текст.", en: null } });
    renderEditor({
      overrides: {
        updateDescription: vi.fn(async () => Promise.reject(apiError("CONFLICT"))),
        get: vi.fn(async () => current),
      },
    });
    await userEvent.type(aboutField(), " Пишіть.");
    await save();
    await userEvent.click(screen.getByRole("button", { name: "Показати поточну версію" }));
    expect(aboutField().value).toBe("Хтось змінив текст.");
  });
});

describe("«Хто ви» (owner, 2026-12-22)", () => {
  const save = () => userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
  const kindField = () =>
    within(inPanel("Профіль")).getByRole("combobox", { name: "Хто ви" }) as HTMLSelectElement;
  const optionNames = () =>
    Array.from(kindField().options).map((option) => option.textContent ?? "");

  it("offers «Оберіть» while nothing is chosen, then saves the choice with the version read", async () => {
    const fns = renderEditor();
    expect(kindField().value).toBe("");
    expect(optionNames()).toEqual([
      "Оберіть",
      "Притулок",
      "Благодійний фонд",
      "Громадська організація",
      "Волонтерська ініціатива",
      "Волонтер (приватна особа)",
    ]);
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
    await userEvent.selectOptions(kindField(), "Благодійний фонд");
    await save();
    expect(fns.updateOrganisationKind).toHaveBeenCalledWith({
      organisationKind: "charity_fund",
      expectedVersion: 3,
    });
    expect(kindField().value).toBe("charity_fund");
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
  });

  it("once chosen it can change but not be cleared: «Оберіть» is gone", async () => {
    const fns = renderEditor({ view: baseView({ organisationKind: "shelter" }) });
    expect(kindField().value).toBe("shelter");
    expect(optionNames()).not.toContain("Оберіть");
    await userEvent.selectOptions(kindField(), "Волонтер (приватна особа)");
    await save();
    expect(fns.updateOrganisationKind).toHaveBeenCalledWith({
      organisationKind: "individual_volunteer",
      expectedVersion: 3,
    });
  });

  it("a CONFLICT offers the current version, which replaces the choice", async () => {
    const current = baseView({ version: 4, organisationKind: "public_organisation" });
    renderEditor({
      overrides: {
        updateOrganisationKind: vi.fn(async () => Promise.reject(apiError("CONFLICT"))),
        get: vi.fn(async () => current),
      },
    });
    await userEvent.selectOptions(kindField(), "Притулок");
    await save();
    await userEvent.click(screen.getByRole("button", { name: "Показати поточну версію" }));
    expect(kindField().value).toBe("public_organisation");
  });
});

describe("the donation link (N20)", () => {
  const field = () => within(donation()).getByLabelText(/^Посилання на збір/) as HTMLInputElement;

  it("starts at the live link, offers sending only for a different link, and previews its host", async () => {
    renderEditor();
    const d = within(donation());
    expect(field().value).toBe("https://dobro.ua/fund/domivka");
    expect(d.queryByRole("button", { name: "Надіслати на перевірку" })).toBeNull();
    await userEvent.clear(field());
    await userEvent.type(field(), "https://send.monobank.ua/jar/abc");
    expect(d.getByText("Так це побачать люди:")).toBeTruthy();
    expect(d.getByText("send.monobank.ua ↗")).toBeTruthy();
    expect(d.getByRole("button", { name: "Надіслати на перевірку" })).toBeTruthy();
  });

  it("shows his donation note under the field (CB-B1, item 2)", () => {
    renderEditor();
    expect(
      within(donation()).getByText(
        "Лише https. Через сайт гроші не проходять – це зовнішнє посилання.",
      ),
    ).toBeTruthy();
  });

  it("refuses http and not-a-link with his messages", async () => {
    const fns = renderEditor();
    const d = within(donation());
    await userEvent.clear(field());
    await userEvent.type(field(), "http://dobro.ua/x");
    await userEvent.click(d.getByRole("button", { name: "Надіслати на перевірку" }));
    expect(d.getByText("Лише посилання, що починаються з https://.")).toBeTruthy();
    await userEvent.clear(field());
    await userEvent.type(field(), "просто текст");
    await userEvent.click(d.getByRole("button", { name: "Надіслати на перевірку" }));
    expect(d.getByText("Це не схоже на посилання.")).toBeTruthy();
    expect(fns.proposeDonation).not.toHaveBeenCalled();
  });

  it.each([
    [
      "https://send.monobank.ua@evil.example/jar",
      "У посиланні не має бути імені чи пароля перед адресою сайту (як у https://імʼя@сайт). Скопіюйте адресу з рядка браузера.",
    ],
    [
      "https://xn--monobank-9ve.ua/jar",
      "Адреси з кириличними літерами (і такі, що починаються з «xn--») не приймаються. Вкажіть сторінку збору на сервісі з латинською адресою, наприклад monobank.",
    ],
    [
      "https://send.m\u043enobank.ua/jar",
      "Адреси з кириличними літерами (і такі, що починаються з «xn--») не приймаються. Вкажіть сторінку збору на сервісі з латинською адресою, наприклад monobank.",
    ],
    // A LiqPay checkout session: made-up timestamp and token in the real shape.
    ...[
      "https://www.liqpay.ua/uk/checkout/card/checkout_1700000000000_TestToken42",
      "https://liqpay.ua/uk/checkout/card/checkout_1700000000000_TestToken42",
      "https://WWW.LIQPAY.UA/UK/CHECKOUT/CARD/CHECKOUT_1700000000000_TESTTOKEN42",
    ].map((url) => [
      url,
      "Це одноразова сторінка оплати, вона перестане працювати. Додайте постійне посилання: сторінку збору на вашому сайті або банку в monobank.",
    ]),
  ])("refuses %s before sending, as the server would", async (url, message) => {
    const fns = renderEditor();
    const d = within(donation());
    await userEvent.clear(field());
    await userEvent.type(field(), url);
    expect(d.queryByText("send.monobank.ua ↗")).toBeNull();
    expect(d.queryByText(/liqpay\.ua ↗/i)).toBeNull();
    await userEvent.click(d.getByRole("button", { name: "Надіслати на перевірку" }));
    expect(d.getByText(message)).toBeTruthy();
    // On the field: it is invalid and its description is the message.
    const description = (field().getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent ?? "");
    expect(field().getAttribute("aria-invalid")).toBe("true");
    expect(description).toContain(message);
    expect(fns.proposeDonation).not.toHaveBeenCalled();
  });

  it.each(["https://www.liqpay.ua/uk/checkout/domivka", "https://send.monobank.ua/jar/TestJar42"])(
    "sends %s, a page that stays",
    async (url) => {
      const fns = renderEditor();
      const d = within(donation());
      await userEvent.clear(field());
      await userEvent.type(field(), url);
      await userEvent.click(d.getByRole("button", { name: "Надіслати на перевірку" }));
      expect(fns.proposeDonation).toHaveBeenCalledExactlyOnceWith({ url });
    },
  );

  it("promises the preview only for a shelter people can already see", async () => {
    const unverified = baseView({
      verification: { status: "suspended", since: new Date("2026-10-01T00:00:00Z") } as never,
    });
    renderEditor({ view: unverified });
    const d = within(donation());
    await userEvent.clear(field());
    await userEvent.type(field(), "https://send.monobank.ua/jar/abc");
    expect(d.getByText("Так це побачать люди, коли притулок пройде перевірку:")).toBeTruthy();
    expect(d.queryByText("Так це побачать люди:")).toBeNull();
  });

  it("tells the shelter the operator removed the link, with the reason and the note verbatim", () => {
    renderEditor({
      view: baseView({ donation: null }),
      donationOutcome: {
        kind: "removed",
        reason: { code: "cannot_confirm", note: "Сторінка не відкривається" },
      },
    });
    expect(
      within(donation()).getByText(
        "Посилання на збір більше не показується: Не вдалося підтвердити, куди веде посилання. Сторінка не відкривається Надішліть нове – я його перевірю.",
      ),
    ).toBeTruthy();
  });

  it("explains a suspension that parked the link, while suspended and after reinstatement", () => {
    const pendingDonation = {
      link: { url: "https://send.monobank.ua/jar/abc", provider: "monobank_jar" },
      proposedAt: new Date("2026-10-16T09:00:00Z"),
      proposedBy: null,
    } as never;
    const suspended = renderEditor({
      view: baseView({
        donation: null,
        pendingDonation,
        verification: { status: "suspended", since: new Date("2026-10-20T00:00:00Z") } as never,
      }),
      donationOutcome: { kind: "suspended" },
    });
    expect(suspended).toBeDefined();
    const d = within(donation());
    expect(
      d.getByText(
        "Поки притулок призупинено, посилання на збір не показується. Після відновлення я перевірю його ще раз.",
      ),
    ).toBeTruthy();
    expect(d.queryByText(/чекає, поки я знову його схвалю/)).toBeNull();
    cleanup();

    renderEditor({
      view: baseView({ donation: null, pendingDonation }),
      donationOutcome: { kind: "suspended" },
    });
    expect(
      within(donation()).getByText("Посилання send.monobank.ua чекає, поки я знову його схвалю."),
    ).toBeTruthy();
  });

  it("proposes, then shows the waiting block, and cancels it", async () => {
    const fns = renderEditor();
    const d = within(donation());
    await userEvent.clear(field());
    await userEvent.type(field(), "https://send.monobank.ua/jar/abc");
    await userEvent.click(d.getByRole("button", { name: "Надіслати на перевірку" }));
    expect(fns.proposeDonation).toHaveBeenCalledWith({ url: "https://send.monobank.ua/jar/abc" });
    expect(d.getByRole("status").textContent).toBe("Надіслано. Я перевірю посилання.");
    expect(d.getByText("Чекає на перевірку")).toBeTruthy();
    expect(d.getByText("Запропоновано: send.monobank.ua")).toBeTruthy();
    expect(d.getByText(/^Надіслано \d+ жовтня 2026/)).toBeTruthy();
    // The live link is untouched.
    expect(field().value).toBe("https://dobro.ua/fund/domivka");
    await userEvent.click(d.getByRole("button", { name: "Скасувати пропозицію" }));
    expect(fns.cancelDonationProposal).toHaveBeenCalledOnce();
    expect(d.getByRole("status").textContent).toBe(
      "Пропозицію скасовано. Поточне посилання лишається.",
    );
    expect(d.queryByText("Чекає на перевірку")).toBeNull();
  });

  it("while one waits, says another replaces it", async () => {
    renderEditor({
      view: baseView({
        pendingDonation: {
          link: { url: "https://send.monobank.ua/jar/abc", provider: "monobank_jar" },
          proposedAt: new Date("2026-10-16T09:00:00Z"),
          proposedBy: "33333333-3333-4333-8333-333333333333" as never,
        },
      }),
    });
    await userEvent.clear(field());
    await userEvent.type(field(), "https://dobro.ua/fund/new");
    expect(
      within(donation()).getByText(
        "Якщо надіслати інше посилання, воно замінить те, що чекає на перевірку.",
      ),
    ).toBeTruthy();
  });

  it("shows the declined line (answer 12) until a new proposal", async () => {
    renderEditor({ donationOutcome: { kind: "declined" } });
    const d = within(donation());
    const declined =
      "Останнє запропоноване посилання не підтверджено. Якщо незрозуміло чому – напишіть мені.";
    expect(d.getByText(declined)).toBeTruthy();
    await userEvent.clear(field());
    await userEvent.type(field(), "https://send.monobank.ua/jar/abc");
    await userEvent.click(d.getByRole("button", { name: "Надіслати на перевірку" }));
    expect(d.queryByText(declined)).toBeNull();
  });

  it("a failed send: his donation failure text", async () => {
    renderEditor({
      overrides: {
        proposeDonation: vi.fn(async () => {
          throw new TypeError("Failed to fetch");
        }),
      },
    });
    const d = within(donation());
    await userEvent.clear(field());
    await userEvent.type(field(), "https://send.monobank.ua/jar/abc");
    await userEvent.click(d.getByRole("button", { name: "Надіслати на перевірку" }));
    expect(d.getByRole("alert").textContent).toBe(
      "Не надіслано. Перевірте зʼєднання і спробуйте ще раз.",
    );
  });
});

/** Pause and resume sit on the Профіль tab (the editor opens on it). */
const renderInAccount = (options: Parameters<typeof renderEditor>[0] = {}) => renderEditor(options);

describe("pause and resume (N21)", () => {
  const REASONS = [
    "Сезонна перерва",
    "Переїзд",
    "Немає вільних місць",
    "Бракує волонтерів",
    "Інше",
  ];

  it("pauses through the reason dialog, which needs a reason; the note is optional", async () => {
    const fns = renderInAccount();
    await userEvent.click(screen.getByRole("button", { name: "Призупинити прийом звернень" }));
    const dialog = within(screen.getByRole("dialog", { name: "Призупинити прийом звернень?" }));
    expect(
      dialog.getByText(
        "Поки прийом звернень на паузі, ваших тварин немає в галереї та пошуку. Сторінки тварин і притулку відкриваються за прямим посиланням – там видно, що прийом звернень на паузі.",
      ),
    ).toBeTruthy();
    const select = dialog.getByLabelText("Причина");
    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Оберіть причину", ...REASONS]);
    await userEvent.click(dialog.getByRole("button", { name: "Призупинити прийом звернень" }));
    expect(fns.pause).not.toHaveBeenCalled();
    expect(select.getAttribute("aria-invalid")).toBe("true");
    // The refusal is words, not only a flag: visible, and what the focused select is described by.
    const message = dialog.getByText("Оберіть причину", { selector: "p" });
    expect(select.getAttribute("aria-describedby")).toContain(message.id);
    expect(document.activeElement).toBe(select);
    await userEvent.selectOptions(select, "Переїзд");
    await userEvent.type(dialog.getByLabelText(/^Коментар/), "  Переїжджаємо до Бучі  ");
    await userEvent.click(dialog.getByRole("button", { name: "Призупинити прийом звернень" }));
    expect(fns.pause).toHaveBeenCalledWith({
      reason: { code: "relocation", note: "Переїжджаємо до Бучі" },
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Прийом звернень на паузі.")).toBeTruthy();
    // The paused line names the reason's label and never the note (fix 5);
    // the note sits under it, labelled «Коментар» (K4-B4, answer 2).
    expect(
      screen.getByText(/^Прийом звернень на паузі з \d+ жовтня 2026 р?\.? ?· Переїзд$/),
    ).toBeTruthy();
    const note = screen.getByText("Переїжджаємо до Бучі");
    expect(note.tagName).toBe("DD");
    expect(note.previousElementSibling?.textContent).toBe("Коментар");
    expect(screen.getByRole("button", { name: "Відновити прийом звернень" })).toBeTruthy();
  });

  it("shows his note hint under the note field (K4-B4, answer 2)", async () => {
    renderInAccount();
    await userEvent.click(screen.getByRole("button", { name: "Призупинити прийом звернень" }));
    const dialog = within(screen.getByRole("dialog"));
    const hint = dialog.getByText(
      "Коментар бачите ви, інші адміністратори притулку і я. Людям, які шукають тварину, він не показується.",
    );
    const field = dialog.getByLabelText(/^Коментар/);
    expect(field.getAttribute("aria-describedby")).toContain(hint.parentElement?.id ?? "missing");
    // The contract's cap, by its own number (K4-T15).
    expect(field.getAttribute("maxlength")).toBe("2000");
  });

  // The kit's Modal is a native <dialog>: Esc is the platform's `cancel` event, then `close`. happy-dom
  // fires neither on a key press, so the test sends the event the browser would and closes as it does.
  const pressEscape = (): boolean => {
    const dialog = screen.getByRole("dialog") as HTMLDialogElement;
    const cancel = new Event("cancel", { cancelable: true });
    dialog.dispatchEvent(cancel);
    if (!cancel.defaultPrevented) act(() => dialog.close());
    return cancel.defaultPrevented;
  };

  it("Escape and ✕ close the dialog without pausing", async () => {
    const fns = renderInAccount();
    await userEvent.click(screen.getByRole("button", { name: "Призупинити прийом звернень" }));
    expect(pressEscape()).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Призупинити прийом звернень" }));
    await userEvent.click(screen.getByRole("button", { name: "Закрити" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fns.pause).not.toHaveBeenCalled();
  });

  it("ILLEGAL_TRANSITION on pause: his message, in the dialog", async () => {
    renderInAccount({
      overrides: {
        pause: vi.fn(async () => {
          throw apiError("ILLEGAL_TRANSITION");
        }),
      },
    });
    await userEvent.click(screen.getByRole("button", { name: "Призупинити прийом звернень" }));
    const dialog = within(screen.getByRole("dialog"));
    await userEvent.selectOptions(dialog.getByLabelText("Причина"), "Немає вільних місць");
    await userEvent.click(dialog.getByRole("button", { name: "Призупинити прийом звернень" }));
    expect(dialog.getByRole("alert").textContent).toBe(
      "Зараз не вийде поставити прийом звернень на паузу: статус притулку змінився. Оновіть сторінку.",
    );
  });

  it("while the pause is in flight, Escape, ✕ and «Скасувати» don't close the dialog, so a refusal is still shown", async () => {
    let answer: (error: unknown) => void = () => {};
    renderInAccount({
      overrides: {
        pause: vi.fn(
          () =>
            new Promise((_resolve, fail) => {
              answer = fail;
            }),
        ),
      },
    });
    await userEvent.click(screen.getByRole("button", { name: "Призупинити прийом звернень" }));
    const dialog = within(screen.getByRole("dialog", { name: "Призупинити прийом звернень?" }));
    await userEvent.selectOptions(dialog.getByLabelText("Причина"), "Немає вільних місць");
    await userEvent.click(dialog.getByRole("button", { name: "Призупинити прийом звернень" }));
    expect(pressEscape()).toBe(true);
    await userEvent.click(dialog.getByRole("button", { name: "Закрити" }));
    await userEvent.click(dialog.getByRole("button", { name: "Скасувати" }));
    expect(screen.getByRole("dialog", { name: "Призупинити прийом звернень?" })).toBeTruthy();

    await act(async () => answer(apiError("ILLEGAL_TRANSITION")));
    expect(dialog.getByRole("alert").textContent).toBe(
      "Зараз не вийде поставити прийом звернень на паузу: статус притулку змінився. Оновіть сторінку.",
    );
    // Answered, it closes again as before.
    expect(pressEscape()).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  const paused = () =>
    baseView({
      verification: {
        status: "paused",
        since: new Date("2026-10-10T09:00:00Z"),
        reason: { code: "capacity_reached", note: "Повні вольєри" },
      },
    });

  it("resumes with no confirmation", async () => {
    const fns = renderInAccount({ view: paused() });
    // The stored note, under the paused line (K4-B4, answer 2).
    expect(screen.getByText("Повні вольєри").previousElementSibling?.textContent).toBe("Коментар");
    await userEvent.click(screen.getByRole("button", { name: "Відновити прийом звернень" }));
    expect(fns.resume).toHaveBeenCalledOnce();
    expect(screen.getByText("Прийом звернень відновлено. Ваших тварин знову видно.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Призупинити прийом звернень" })).toBeTruthy();
  });

  it("the page header chip follows a pause and a resume, not the stale server render", async () => {
    const view = baseView();
    const { client } = fakeClient(view);
    render(
      <LiveVerificationStatus initial="verified">
        <LiveVerificationChip fallback="verified" />
        <ProfileEditor
          initialView={view}
          cityName="Бровари"
          operatorName="Олексій"
          donationOutcome={{ kind: "none" }}
          client={client}
        />
      </LiveVerificationStatus>,
    );
    // The first match is the header chip (the Перевірка tab holds a second).
    const chip = () => screen.getAllByText(/^(Перевірено|На паузі)$/)[0] as HTMLElement;
    expect(chip().textContent).toBe("Перевірено");
    await userEvent.click(screen.getByRole("button", { name: "Призупинити прийом звернень" }));
    const dialog = within(screen.getByRole("dialog"));
    await userEvent.selectOptions(dialog.getByLabelText("Причина"), "Переїзд");
    await userEvent.click(dialog.getByRole("button", { name: "Призупинити прийом звернень" }));
    await waitFor(() => expect(chip().textContent).toBe("На паузі"));
    await userEvent.click(screen.getByRole("button", { name: "Відновити прийом звернень" }));
    await waitFor(() => expect(chip().textContent).toBe("Перевірено"));
  });

  it("ILLEGAL_TRANSITION on resume: his message", async () => {
    renderInAccount({
      view: paused(),
      overrides: {
        resume: vi.fn(async () => {
          throw apiError("ILLEGAL_TRANSITION");
        }),
      },
    });
    await userEvent.click(screen.getByRole("button", { name: "Відновити прийом звернень" }));
    expect(screen.getByRole("alert").textContent).toBe(
      "Звідси прийом звернень зараз не відновити: статус притулку змінився. Напишіть мені.",
    );
  });

  it.each(["pending", "under_review"] as const)("offers neither while %s", (status) => {
    renderInAccount({ view: baseView({ verification: { status, since: new Date() } }) });
    expect(screen.queryByRole("button", { name: /прийом звернень/ })).toBeNull();
  });

  it("the pause control is on the Профіль tab, with its explanation", () => {
    renderInAccount();
    const panel = screen.getByRole("tabpanel", { name: "Профіль" });
    expect(within(panel).getByRole("button", { name: "Призупинити прийом звернень" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Акаунт" })).toBeNull();
  });

  it("says what pausing does above the button, and prints the label once", () => {
    renderInAccount();
    const panel = screen.getByRole("tabpanel", { name: "Профіль" });
    const explanation = within(panel).getByText(
      "Поки прийом звернень на паузі, ваших тварин немає в галереї та пошуку. Сторінки тварин і притулку відкриваються за прямим посиланням – там видно, що прийом звернень на паузі.",
    );
    const button = within(panel).getByRole("button", { name: "Призупинити прийом звернень" });
    expect(
      explanation.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(within(panel).getAllByText("Призупинити прийом звернень")).toHaveLength(1);
    // The section is still named, by its button.
    expect(within(panel).getByRole("region", { name: "Призупинити прийом звернень" })).toBeTruthy();
  });

  it("does not repeat the tab's name as a heading", () => {
    renderInAccount();
    const panel = screen.getByRole("tabpanel", { name: "Профіль" });
    expect(within(panel).queryByRole("heading", { name: "Профіль" })).toBeNull();
  });

  it("after pausing, the control offers to resume", async () => {
    renderInAccount();
    await userEvent.click(screen.getByRole("button", { name: "Призупинити прийом звернень" }));
    const dialog = within(screen.getByRole("dialog"));
    await userEvent.selectOptions(dialog.getByLabelText("Причина"), "Переїзд");
    await act(async () => {
      await userEvent.click(dialog.getByRole("button", { name: "Призупинити прийом звернень" }));
    });
    expect(screen.getByRole("button", { name: "Відновити прийом звернень" })).toBeTruthy();
  });
});

/**
 * Inbox K4-T16 (Oleksii, 2026-10-17: "Your decisions (pause note length cap;
 * re-read after a lost save response): fine."): when no answer arrives, the
 * section reads the profile again; the saved value there means «Збережено.»,
 * anything else his failure text. A server refusal is never re-read.
 */
describe("a save whose answer is lost (K4-T16)", () => {
  const FAILED = "Не вдалося зберегти";
  const lost = () =>
    vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });

  it("contacts: the re-read shows the saved value, so it counts as saved", async () => {
    const saved = { primary: { kind: "phone" as const, e164: "+380501112233" }, additional: [] };
    // jsonb hands keys back in its own order; the comparison must not care.
    const stored = baseView({
      version: 4,
      contact: { additional: [], primary: { e164: "+380501112233", kind: "phone" } } as never,
    });
    const fns = renderEditor({
      overrides: { updateContact: lost(), get: vi.fn(async () => stored) },
    });
    const c = within(contacts());
    await userEvent.clear(c.getByLabelText(/^Telegram/));
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380501112233");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(fns.updateContact).toHaveBeenCalledWith({ contact: saved, expectedVersion: 3 });
    expect(fns.get).toHaveBeenCalledOnce();
    expect(screen.getAllByText(/^Усі зміни збережено$/).length).toBeGreaterThan(0);
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  it("contacts: the re-read shows the old value, so the failure shows", async () => {
    const fns = renderEditor({ overrides: { updateContact: lost() } });
    const c = within(contacts());
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380501112233");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(fns.get).toHaveBeenCalledOnce();
    expect(screen.getAllByText(FAILED).length).toBeGreaterThan(0);
  });

  it("the text: the re-read shows the new text (English dropped by the server), so it counts as saved", async () => {
    const fns = renderEditor({
      overrides: {
        updateDescription: lost(),
        get: vi.fn(async () =>
          baseView({ version: 4, description: { uk: "Опис Пишіть.", en: null } }),
        ),
      },
    });
    await userEvent.type(aboutField(), " Пишіть.");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(fns.get).toHaveBeenCalledOnce();
    expect(screen.getAllByText(/^Усі зміни збережено$/).length).toBeGreaterThan(0);
  });

  it("a server refusal is not re-read: the failure shows at once", async () => {
    const fns = renderEditor({
      overrides: {
        updateContact: vi.fn(async () => {
          throw apiError("INTERNAL_SERVER_ERROR");
        }),
      },
    });
    const c = within(contacts());
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380 50 111 22 33");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(screen.getAllByText(FAILED).length).toBeGreaterThan(0);
    expect(fns.get).not.toHaveBeenCalled();
  });
});

describe("the page's one save bar and the sub-tabs", () => {
  const dirtyPhone = async () => {
    const c = within(contacts());
    const phone = c.getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380 50 111-22-33");
  };
  const dirtyAbout = async () => {
    await userEvent.type(aboutField(), " Пишіть.");
  };
  /** Resolves a microtask after the commit that makes `node` read `text`: the first frame showing it. */
  const whenReads = (node: HTMLElement, text: RegExp) =>
    new Promise<void>((resolve) => {
      const observer = new MutationObserver(() => {
        if (!text.test(node.textContent ?? "")) return;
        observer.disconnect();
        resolve();
      });
      observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    });

  it("shows no bar until something is unsaved, announces it politely, and hides it after a save", async () => {
    renderEditor();
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
    await dirtyPhone();
    expect(screen.getByRole("button", { name: "Зберегти" })).toBeTruthy();
    // The polite live region exists from the start and gains the message; focus stays in the field.
    const live = screen
      .getAllByRole("status")
      .find((node) => node.textContent === "Є незбережені зміни");
    expect(live).toBeTruthy();
    expect(document.activeElement?.tagName).toBe("INPUT");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
  });

  it("an edit survives a tab switch, and the bar stays while it is unsaved", async () => {
    renderEditor();
    await dirtyPhone();
    fireEvent.click(screen.getByRole("tab", { name: "Збір коштів" }));
    expect(screen.getByRole("button", { name: "Зберегти" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Контакти" }));
    expect((within(contacts()).getByLabelText(/^Телефон/) as HTMLInputElement).value).toBe(
      "+380 50 111-22-33",
    );
  });

  it("one press of «Зберегти» saves every unsaved section in turn, each with the fresh version", async () => {
    const fns = renderEditor();
    await dirtyPhone();
    await dirtyAbout();
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    // Page order: the text (Профіль) first with the version read, then the contacts with the one it returned.
    expect(fns.updateDescription).toHaveBeenCalledWith(
      expect.objectContaining({ expectedVersion: 3 }),
    );
    expect(fns.updateContact).toHaveBeenCalledWith(expect.objectContaining({ expectedVersion: 4 }));
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
  });

  // The save tests above, checked at the moment they flaked (#299's merge, #308): the answers
  // commit outside any event, and the bar must not outlive them by a frame.
  it("the unsaved bar is gone in the same frame the last save lands", async () => {
    renderEditor();
    await dirtyPhone();
    await dirtyAbout();
    // The status line reads «Усі зміни збережено» only once every save has landed.
    const line = screen.getAllByText("Є незбережені зміни")[0]?.closest('[role="status"]');
    const saved = whenReads(line as HTMLElement, /^Усі зміни збережено$/);
    const click = userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    await saved;
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
    await click;
  });

  it("«Скасувати» puts every unsaved section back and hides the bar", async () => {
    renderEditor();
    await dirtyPhone();
    await dirtyAbout();
    await userEvent.click(screen.getByRole("button", { name: "Скасувати" }));
    expect((within(contacts()).getByLabelText(/^Телефон/) as HTMLInputElement).value).toBe(
      "+380671234567",
    );
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
  });

  it("a refused save keeps the bar and shows the tab that holds the problem", async () => {
    const fns = renderEditor();
    fireEvent.click(screen.getByRole("tab", { name: "Контакти" }));
    const phone = within(contacts()).getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380670000002213");
    fireEvent.click(screen.getByRole("tab", { name: "Збір коштів" }));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(fns.updateContact).not.toHaveBeenCalled();
    expect(screen.getByRole("tab", { name: "Контакти" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(screen.getByRole("button", { name: "Зберегти" })).toBeTruthy();
  });

  it("the tab is in the URL as ?tab= (not for the first), and a sub-tab list is keyboard-operable", async () => {
    renderEditor();
    fireEvent.click(screen.getByRole("tab", { name: "Збір коштів" }));
    expect(window.location.search).toBe("?tab=zbir");
    fireEvent.click(screen.getByRole("tab", { name: "Профіль" }));
    expect(window.location.search).toBe("");
    screen.getByRole("tab", { name: "Профіль" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Контакти" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(window.location.search).toBe("?tab=kontakty");
  });

  it("after a save, «Переглянути» opens the public shelter page in a new tab", async () => {
    renderEditor();
    await dirtyAbout();
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    const link = screen.getByRole("link", { name: /^Переглянути/ });
    expect(link.getAttribute("href")).toBe(`/prytulky/${baseView().id}`);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link.textContent).toContain("(відкриється в новій вкладці)");
  });
});

describe("the save pill on the shelter page", () => {
  const dirtyAbout = async () => {
    await userEvent.type(aboutField(), " Пишіть.");
  };

  it("S1: nothing to act on shows no pill, only the quiet line under the tabs", () => {
    renderEditor();
    expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull();
    expect(screen.getAllByText("Усі зміни збережено")).toHaveLength(1);
  });

  it("S5: counts the fields to fix, and «Показати» brings the first one into view and focuses it", async () => {
    renderEditor();
    fireEvent.click(screen.getByRole("tab", { name: "Контакти" }));
    const phone = within(contacts()).getByLabelText(/^Телефон/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "+380670000002213");
    fireEvent.click(screen.getByRole("tab", { name: "Збір коштів" }));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(screen.getAllByText("Перевірте 1 поле")).toHaveLength(2);
    // Move away again, then ask the pill to show the problem.
    fireEvent.click(screen.getByRole("tab", { name: "Збір коштів" }));
    await userEvent.click(screen.getByRole("button", { name: "Показати" }));
    expect(screen.getByRole("tab", { name: "Контакти" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(document.activeElement).toBe(within(contacts()).getByLabelText(/^Телефон/));
  });

  it("S6: a failed save shows only the short failure, never the long one, and the retry repeats it", async () => {
    const updateDescription = vi
      .fn()
      .mockRejectedValueOnce(apiError("INTERNAL_SERVER_ERROR"))
      .mockResolvedValueOnce(baseView({ version: 4 }));
    renderEditor({ overrides: { updateDescription } });
    await dirtyAbout();
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(screen.getAllByText("Не вдалося зберегти")).toHaveLength(2);
    expect(screen.queryByText(/^Не збереглося/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Спробувати ще раз" }));
    expect(updateDescription).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Не вдалося зберегти")).toBeNull();
  });

  it("S3: both buttons are inert while saving", async () => {
    let finish: (view: KabinetShelterView) => void = () => {};
    const updateDescription = vi.fn(
      () =>
        new Promise<KabinetShelterView>((resolve) => {
          finish = resolve;
        }),
    );
    renderEditor({ overrides: { updateDescription } });
    await dirtyAbout();
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(screen.getAllByText("Збереження…")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Зберегти" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    expect(screen.getByRole("button", { name: "Скасувати" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    await act(async () => finish(baseView({ version: 4 })));
    expect(screen.getAllByText(/^Усі зміни збережено$/)).toHaveLength(2);
  });

  it("S4 leaves after 4 s and the line keeps reading «Усі зміни збережено»; hover holds it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderEditor();
      await dirtyAbout();
      await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
      const link = screen.getByRole("link", { name: /^Переглянути/ });
      const bar = link.parentElement?.parentElement as HTMLElement;
      act(() => {
        fireEvent.mouseEnter(bar);
      });
      act(() => {
        vi.advanceTimersByTime(30_000);
      });
      expect(screen.getByRole("link", { name: /^Переглянути/ })).toBeTruthy();
      act(() => {
        fireEvent.mouseLeave(bar);
      });
      act(() => {
        vi.advanceTimersByTime(4000);
      });
      expect(screen.queryByRole("link", { name: /^Переглянути/ })).toBeNull();
      expect(screen.getAllByText(/^Усі зміни збережено$/)).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("self-registration's editability (§4, §5)", () => {
  const NAME = "Назва притулку чи ініціативи";

  it("an application has no donation link to propose yet, and says when it can", () => {
    renderEditor({
      view: baseView({
        verification: { status: "application", since: new Date("2026-11-18T09:00:00Z") },
      } as Partial<KabinetShelterView>),
    });
    const panel = within(donation());
    expect(
      panel.getByText("Посилання на збір можна додати після перевірки притулку."),
    ).toBeTruthy();
    expect(panel.queryByRole("textbox")).toBeNull();
  });

  it("no name field while self-registration is off: the page is as it was", () => {
    renderEditor();
    expect(screen.queryByRole("textbox", { name: NAME })).toBeNull();
  });

  it("with it on, the shelter renames itself through updateIdentity, on the version it read", async () => {
    const fns = renderEditor({ identityEditable: true });
    fireEvent.click(screen.getByRole("tab", { name: "Профіль" }));
    const field = screen.getByRole("textbox", { name: NAME }) as HTMLInputElement;
    expect(field.value).toBe(baseView().displayName);
    await userEvent.clear(field);
    await userEvent.type(field, "Хвостики");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(fns.updateIdentity).toHaveBeenCalledWith({
      displayName: "Хвостики",
      expectedVersion: baseView().version,
    });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Зберегти" })).toBeNull());
  });

  it("an empty name is refused on the field and nothing is sent", async () => {
    const fns = renderEditor({ identityEditable: true });
    fireEvent.click(screen.getByRole("tab", { name: "Профіль" }));
    await userEvent.clear(screen.getByRole("textbox", { name: NAME }));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти" }));
    expect(fns.updateIdentity).not.toHaveBeenCalled();
    expect(screen.getByText("Заповніть це поле.")).toBeTruthy();
  });
});
