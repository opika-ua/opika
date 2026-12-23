import type { KabinetShelterView } from "@opika/contracts";
import { uk } from "@opika/i18n";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ProfileEditing } from "./home";
import { ShelterProfile } from "./ShelterProfile";

/**
 * The read-only "your shelter" page (KS-Q1, Oleksii: "A"). Its strings are
 * Oleksii's final Ukrainian (2026-10-14); elements are found by catalogue key and what's
 * asserted is structure and data: every value a label-value row, nothing
 * editable, the verification block apart, the support mode signals.
 */

const view = (overrides: Partial<KabinetShelterView> = {}): KabinetShelterView => ({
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
  donation: null,
  pendingDonation: null,
  logo: null,
  version: 3,
  verification: { status: "verified", since: new Date("2025-03-14T10:00:00Z") },
  ...overrides,
});

const renderProfile = (
  overrides: Partial<KabinetShelterView> = {},
  viewer: "admin" | "support" = "admin",
) =>
  render(
    <ShelterProfile
      person={null}
      view={view(overrides)}
      cityName="Бровари"
      viewer={viewer}
      operator={{ kind: "configured", name: "Олексій" }}
    />,
  );

/** The row whose label is `label`: its value element. */
const rowValue = (label: string): string => {
  const term = screen.getByText(label, { selector: "dt" });
  const value = term.nextElementSibling;
  if (value === null || value.tagName !== "DD") throw new Error(`no value for ${label}`);
  return value.textContent ?? "";
};

const t = uk.kabinet.profile;
const aboutRegion = () => screen.getByRole("region", { name: "Про притулок" });

describe("ShelterProfile (K4, read-only)", () => {
  it("shows every contact channel as a row, primary first, labelled by kind", () => {
    renderProfile();
    expect(rowValue(uk.kabinet.profileChannel.phone)).toBe("+380671234567");
    expect(rowValue(uk.kabinet.profileChannel.telegram)).toBe("@domivka_brovary");
  });

  it("has nothing editable: no inputs, no textareas, no save button", () => {
    const { container } = renderProfile();
    expect(container.querySelectorAll("input, textarea, select")).toHaveLength(0);
    // The only controls are the header's: the account button (sign-out lives in its menu).
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Притулок «Домівка»",
    ]);
  });

  it("reads «Не записано» for a value the record doesn't hold, never blank", () => {
    renderProfile();
    expect(rowValue(t.donationLink)).toBe("Не записано");
  });

  it("reads «Не записано» under «Контакти» for a shelter that registered without one", () => {
    renderProfile({ contact: null });
    expect(
      within(screen.getByRole("region", { name: "Контакти" })).getByText("Не записано"),
    ).toBeTruthy();
  });

  it("reads «Не записано» under «Про притулок» when the shelter has no text", () => {
    renderProfile({ description: null });
    expect(within(aboutRegion()).getByText("Не записано")).toBeTruthy();
  });

  it("shows the shelter's text under «Про притулок» as written, line breaks kept and braces plain", () => {
    renderProfile({ description: { uk: "Ми з Броварів.\n\nОновлюємо {щосуботи}.", en: null } });
    const text = within(aboutRegion()).getByText(/Ми з Броварів/);
    expect(text.textContent).toBe("Ми з Броварів.\n\nОновлюємо {щосуботи}.");
    expect(within(aboutRegion()).queryByText("Не записано")).toBeNull();
  });

  // CB-B1, items 1 and 2: his replacements, transcribed (no «реєстр»).
  it("captions contacts and fundraising with his text", () => {
    renderProfile();
    expect(
      within(screen.getByRole("region", { name: t.contactsTitle })).getByText(
        "Ці контакти бачить людина, коли натискає «Дати сімʼю», – і пише вам сама. Листування йде напряму, без посередників.",
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("region", { name: t.donationTitle })).getByText(
        "Лише https. Через сайт гроші не проходять – це зовнішнє посилання.",
      ),
    ).toBeTruthy();
  });

  it("shows the live link, and the proposal waiting for approval", () => {
    renderProfile({
      donation: { url: "https://dobro.ua/fund/domivka", provider: "dobro_ua" as never },
      pendingDonation: {
        link: { url: "https://send.monobank.ua/jar/abc", provider: "monobank_jar" as never },
        proposedAt: new Date(),
        proposedBy: "33333333-3333-4333-8333-333333333333" as never,
      },
    });
    expect(rowValue(t.donationLink)).toBe("https://dobro.ua/fund/domivka");
    expect(rowValue(t.donationPending)).toBe("https://send.monobank.ua/jar/abc");
  });

  it("keeps the verified details in their own block: legal name, grouped EDRPOU, status with its date, address", () => {
    renderProfile();
    const block = screen.getByRole("region", { name: t.lockedTitle });
    expect(rowValue(t.legalName)).toBe("ГО «Домівка для хвостатих»");
    expect(rowValue(t.edrpou)).toBe("43 218 765");
    expect(rowValue(t.registrationStatus)).toContain("14 березня 2025");
    expect(rowValue(t.registrationStatus)).toContain(uk.kabinet.profileStatus.verified);
    // His «{status} · з {date}» (row 55), filled: transcribed, not read from the catalogue.
    // Native Intl uk-UA (long date) appends «р.», which his example «14 березня 2025» omits
    // (inbox EM-T13).
    expect(rowValue(t.registrationStatus)).toBe("Перевірено · з 14 березня 2025 р.");
    expect(rowValue(t.address)).toBe("Бровари, вул. Київська, 300");
    // Row 57, his replacement (2026-10-14), transcribed: the caption under the
    // address, inside the same block.
    expect(
      within(block).getByText("Ті, хто шукає тварину, не бачать точної адреси – лише місто."),
    ).toBeTruthy();
  });

  it("names the operator in the block's note, without an instruction it gives no channel for", () => {
    renderProfile();
    const block = screen.getByRole("region", { name: t.lockedTitle });
    const note = within(block).getByText(t.lockedNote.replaceAll("{operator}", "Олексій"));
    // KS-T10: no operator address is configured, so the note may not tell the
    // shelter to write to anyone (review of #93, finding 6).
    expect(note.textContent).not.toMatch(/write to|напишіть/i);
  });

  it("prints an operator name carrying $& and $1 literally (review finding 2)", () => {
    render(
      <ShelterProfile
        person={null}
        view={view()}
        cityName="Бровари"
        viewer="admin"
        operator={{ kind: "configured", name: "Олексій $& $1" }}
      />,
    );
    expect(
      screen.getByText(
        "Ці дані встановлює Олексій $& $1 під час перевірки притулку. Тут вони лише для перегляду.",
      ),
    ).toBeTruthy();
  });

  // Round-2 answer 6: no name configured, lower case mid-sentence - the
  // locked note's own fallback, distinct from the decision's signature
  // (capitalised, stands alone), which moved to `KabinetHome` (Головна) with
  // `VerificationDecision.test.tsx`'s own fallback case.
  it("with no operator name configured: the locked note keeps «адміністратор сайту»", () => {
    render(
      <ShelterProfile
        person={null}
        view={view()}
        cityName="Бровари"
        viewer="admin"
        operator={{ kind: "fallback" }}
      />,
    );
    expect(
      screen.getByText(
        "Ці дані встановлює адміністратор сайту під час перевірки притулку. Тут вони лише для перегляду.",
      ),
    ).toBeTruthy();
  });

  it("puts the note after the title, and the status chip in the same block", () => {
    renderProfile();
    const block = screen.getByRole("region", { name: t.lockedTitle });
    const note = within(block).getByText(t.lockedNote.replaceAll("{operator}", "Олексій"));
    const chip = within(block).getByText(uk.kabinet.profileStatus.verified, { selector: "span" });
    const title = within(block).getByRole("heading", { name: t.lockedTitle });
    expect(title.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(chip).toBeTruthy();
  });

  it("shows an unregistered initiative's contact person, and no EDRPOU row", () => {
    renderProfile({
      legalEntity: { kind: "unregistered_initiative", contactPersonName: "Олена Коваль" },
    });
    expect(rowValue(t.contactPerson)).toBe("Олена Коваль");
    expect(screen.queryByText(t.edrpou, { selector: "dt" })).toBeNull();
  });

  it("reads «Ще не заповнено» for a form recorded alone by the one-click verify (owner, 2026-12-23)", () => {
    renderProfile({
      legalEntity: { kind: "registered_ngo", legalName: null, edrpou: null, registeredAt: null },
      premises: { kind: "not_recorded" },
    });
    expect(rowValue(t.legalName)).toBe("Ще не заповнено");
    expect(rowValue(t.edrpou)).toBe("Ще не заповнено");
  });

  it("reads «Ще не заповнено» for an initiative's contact person not yet recorded", () => {
    renderProfile({
      legalEntity: { kind: "unregistered_initiative", contactPersonName: null },
      premises: { kind: "not_recorded" },
    });
    expect(rowValue(t.contactPerson)).toBe("Ще не заповнено");
  });

  const CITY_LOCKED = "Місто підтверджено під час перевірки. Щоб змінити його, напишіть мені.";
  it.each([
    ["verified", { status: "verified", since: new Date("2025-03-14T10:00:00Z") }],
    [
      "paused",
      {
        status: "paused",
        since: new Date("2025-03-14T10:00:00Z"),
        reason: { code: "relocation", note: null },
      },
    ],
    ["suspended", { status: "suspended", since: new Date("2025-03-14T10:00:00Z") }],
  ] as const)(
    "%s with no premises: the city lock note with the operator's address",
    (_status, verification) => {
      renderProfile({ verification: verification as never, premises: { kind: "not_recorded" } });
      const note = screen.getByText(CITY_LOCKED, { exact: false });
      const link = within(note).getByRole("link", { name: "hello@opika.org.ua" });
      expect(link.getAttribute("href")).toBe("mailto:hello@opika.org.ua");
    },
  );

  it("an open review with nothing recorded: no city lock note", () => {
    renderProfile({
      verification: { status: "under_review", since: new Date("2025-03-14T10:00:00Z") } as never,
      premises: { kind: "not_recorded" },
    });
    expect(screen.queryByText(CITY_LOCKED, { exact: false })).toBeNull();
  });

  it("shows an initiative in foster homes as «Немає: тварини на перетримках» next to the address", () => {
    renderProfile({
      legalEntity: { kind: "unregistered_initiative", contactPersonName: "Олена Коваль" },
      premises: { kind: "foster_homes" },
    });
    expect(rowValue(t.address)).toBe("Немає: тварини на перетримках");
  });

  it.each([
    ["pending", { status: "pending", since: new Date("2025-03-14T10:00:00Z") }],
    ["under_review", { status: "under_review", since: new Date("2025-03-14T10:00:00Z") }],
    [
      "paused",
      {
        status: "paused",
        since: new Date("2025-03-14T10:00:00Z"),
        reason: { code: "relocation", note: null },
      },
    ],
    [
      "rejected",
      {
        status: "rejected",
        at: new Date("2025-03-14T10:00:00Z"),
        reason: { code: "spam", note: "Ні" },
      },
    ],
    [
      "suspended",
      {
        status: "suspended",
        at: new Date("2025-03-14T10:00:00Z"),
        reason: { code: "other", note: "Ні" },
      },
    ],
  ] as const)(
    "labels a %s shelter's chip and status row by its own state",
    (status, verification) => {
      renderProfile({ verification: verification as KabinetShelterView["verification"] });
      const label = uk.kabinet.profileStatus[status];
      expect(rowValue(t.registrationStatus)).toContain(label);
      expect(rowValue(t.registrationStatus)).toContain("14 березня 2025");
    },
  );

  // Kabinet redesign Phase 2 PR 1: the pending-review note (G3, audit
  // 2026-10-22) moved to Головна (`KabinetHome.test.tsx`) along with the
  // rejected/suspended notice (`VerificationDecision`) - this screen no
  // longer renders either, since "what needs attention" now belongs on the
  // landing page, not here.

  // Audit 2026-10-22 #13, transcribed: the page also holds the data set during verification.
  it("introduces the page as the shelter's data, public and from verification", () => {
    renderProfile();
    expect(
      screen.getByText(
        "Дані притулку: те, що бачать ті, хто шукає тварину, і те, що встановлено під час перевірки.",
      ),
    ).toBeTruthy();
  });

  it("dates a status by the day it was in Kyiv, not the server's zone", () => {
    // 22:30 UTC on 13 March is already 14 March in Kyiv.
    renderProfile({
      verification: { status: "verified", since: new Date("2025-03-13T22:30:00Z") },
    });
    expect(rowValue(t.registrationStatus)).toContain("14 березня 2025");
  });

  /** The banner's title, filled the way `SupportBanner` fills it (EM-Q2). */
  const bannerTitle = uk.kabinet.support.title.replaceAll("{shelter}", "Притулок «Домівка»");

  it("an admin gets sign-out in the account menu and no support banner", async () => {
    renderProfile();
    await userEvent.click(screen.getByRole("button", { name: "Притулок «Домівка»" }));
    expect(screen.getByRole("button", { name: t.signOut })).toBeDefined();
    expect(screen.queryByRole("region", { name: bannerTitle })).toBeNull();
  });

  it("a support view gets the banner, sign-out disabled, and no sign-out button", async () => {
    renderProfile({}, "support");
    await userEvent.click(screen.getByRole("button", { name: "Притулок «Домівка»" }));
    const banner = screen.getByRole("region", { name: bannerTitle });
    expect(within(banner).getByRole("button", { name: uk.kabinet.support.exit })).toBeDefined();
    expect(
      within(banner).getByText(
        uk.kabinet.support.body.replaceAll("{shelter}", "Притулок «Домівка»"),
      ),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: t.signOut })).toBeNull();
    expect(screen.getAllByText(uk.kabinet.support.signOutDisabled).length).toBeGreaterThan(0);
  });
});

/**
 * K4: the page shows the editor exactly when `kabinetHomeOf` opened editing
 * for this viewer, and is the read-only page otherwise.
 */
describe("ShelterProfile with K4 editing", () => {
  const open = {
    kind: "open",
    previewAnimal: null,
    donationOutcome: { kind: "none" },
  } as const;

  it("open for the admin: the editor's fields are there", () => {
    render(
      <ShelterProfile
        person={null}
        view={view()}
        cityName="Бровари"
        viewer="admin"
        operator={{ kind: "configured", name: "Олексій" }}
        editing={open}
      />,
    );
    expect(screen.getByLabelText(/^Телефон/)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Про притулок" })).toBeTruthy();
  });

  it("a support view stays read-only even if editing were open", () => {
    const { container } = render(
      <ShelterProfile
        person={null}
        view={view()}
        cityName="Бровари"
        viewer="support"
        operator={{ kind: "configured", name: "Олексій" }}
        editing={open}
      />,
    );
    expect(container.querySelectorAll("input, textarea, select")).toHaveLength(0);
  });

  it("read-only editing: no field at all", () => {
    const { container } = render(
      <ShelterProfile
        person={null}
        view={view()}
        cityName="Бровари"
        viewer="admin"
        operator={{ kind: "configured", name: "Олексій" }}
        editing={{ kind: "read_only" }}
      />,
    );
    expect(container.querySelectorAll("input, textarea, select")).toHaveLength(0);
  });
});

/**
 * K4-B4, answer 2 (Oleksii, verbatim: "show the pause note under the paused
 * line, labelled «Коментар», visible only to that shelter's admins (and
 * operator/support)."): the read-only page shows it too, so the support view
 * and a read-only admin see what the shelter wrote.
 */
describe("the pause note on the read-only page (K4-B4)", () => {
  const paused = view({
    verification: {
      status: "paused",
      since: new Date("2026-10-10T09:00:00Z"),
      reason: { code: "capacity_reached", note: "Повні вольєри" },
    },
  });

  it.each(["support", "admin"] as const)(
    "%s: the paused line, then «Коментар» and the note",
    (viewer) => {
      render(
        <ShelterProfile
          person={null}
          view={paused}
          cityName="Бровари"
          viewer={viewer}
          operator={{ kind: "configured", name: "Олексій" }}
        />,
      );
      expect(
        screen.getByText(
          /^Прийом звернень на паузі з \d+ жовтня 2026 р?\.? ?· Немає вільних місць$/,
        ),
      ).toBeTruthy();
      const note = screen.getByText("Повні вольєри");
      expect(note.previousElementSibling?.textContent).toBe("Коментар");
    },
  );

  it("no note: the paused line alone", () => {
    render(
      <ShelterProfile
        person={null}
        view={view({
          verification: {
            status: "paused",
            since: new Date("2026-10-10T09:00:00Z"),
            reason: { code: "relocation", note: null },
          },
        })}
        cityName="Бровари"
        viewer="admin"
        operator={{ kind: "configured", name: "Олексій" }}
      />,
    );
    expect(screen.getByText(/· Переїзд$/)).toBeTruthy();
    expect(screen.queryByText("Коментар")).toBeNull();
  });
});

/**
 * K2 (PR 5): the section nav («Розділи кабінету») holds «Тварини», K2's list
 * and the way into K3 now, wherever the list is shown to this viewer (P1):
 * the shelter's own admin with writes open, and the support view, read-only.
 * A shelter whose writes are refused gets a 404 at `/kabinet/tvaryny`
 * (`animal-list-page.test.ts`), so its nav holds the profile alone, as
 * before. The «Нова тварина» link that stood in for the list until PR 5 is
 * gone; the list's «Додати тварину» is its successor.
 */
describe("the section nav (K2)", () => {
  const open = { kind: "open", previewAnimal: null, donationOutcome: { kind: "none" } } as const;
  const renderWith = (viewer: "admin" | "support", editing: ProfileEditing) =>
    render(
      <ShelterProfile
        person={null}
        view={view()}
        cityName="Бровари"
        viewer={viewer}
        operator={{ kind: "configured", name: "Олексій" }}
        editing={editing}
      />,
    );
  const nav = () => screen.getByRole("navigation", { name: "Розділи кабінету" });

  it.each([
    ["the admin with writes open", "admin", open],
    ["the support view", "support", { kind: "read_only" }],
  ] as const)(
    "%s gets «Тварини» (pointing at the list) and the current «Притулок»",
    (_who, viewer, editing) => {
      const { unmount } = renderWith(viewer, editing);
      const links = within(nav()).getAllByRole("link");
      expect(links.map((link) => link.textContent)).toEqual(["Тварини", "Притулок"]);
      expect(links[0]?.getAttribute("href")).toBe("/kabinet/tvaryny");
      expect(links[1]?.getAttribute("href")).toBe("/kabinet/prytulok");
      expect(links[1]?.getAttribute("aria-current")).toBe("page");
      expect(screen.queryByRole("link", { name: "Нова тварина" })).toBeNull();
      unmount();
    },
  );

  it("a shelter whose writes are refused: no «Тварини», no way to a list that 404s", () => {
    renderWith("admin", { kind: "read_only" });
    expect(
      within(nav())
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Притулок"]);
    expect(screen.queryByRole("link", { name: "Тварини" })).toBeNull();
  });
});

describe("Притулок: the public page link and the sub-tabs", () => {
  const open = { kind: "open", previewAnimal: null, donationOutcome: { kind: "none" } } as const;
  const renderOpen = (tab?: string) =>
    render(
      <ShelterProfile
        person={null}
        view={view()}
        cityName="Бровари"
        viewer="admin"
        operator={{ kind: "configured", name: "Олексій" }}
        editing={open}
        {...(tab !== undefined ? { tab } : {})}
      />,
    );

  it("«Сторінка притулку на сайті» opens the public shelter page in a new tab", () => {
    renderOpen();
    const link = screen.getByRole("link", { name: /^Сторінка притулку на сайті/ });
    expect(link.getAttribute("href")).toBe(`/prytulky/${view().id}`);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link.textContent).toContain("(відкриється в новій вкладці)");
  });

  it("the four sub-tabs are there, and ?tab= picks the one shown (an unknown value: the first)", () => {
    const { unmount } = renderOpen("kontakty");
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Профіль",
      "Контакти",
      "Збір коштів",
      "Перевірка",
    ]);
    expect(screen.queryByRole("tab", { name: "Акаунт" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Контакти" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    unmount();
    renderOpen("nonsense");
    expect(screen.getByRole("tab", { name: "Профіль" }).getAttribute("aria-selected")).toBe("true");
  });

  it("the title names the shelter, the status chip follows it, and the one link to the public page sits under", () => {
    render(
      <ShelterProfile
        person={null}
        view={view({ displayName: "Домівка" })}
        cityName="Бровари"
        viewer="admin"
        operator={{ kind: "configured", name: "Олексій" }}
        editing={open}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Домівка" })).toBeTruthy();
    expect(screen.getAllByText("Перевірено").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /^Сторінка притулку на сайті/ })).toHaveLength(1);
    expect(screen.queryByRole("link", { name: /Переглянути сайт/ })).toBeNull();
  });

  it("the tabs are underlined: only the selected one carries the ink bar, none is a filled pill", () => {
    renderOpen("zbir");
    const tabs = screen.getAllByRole("tab");
    const ruled = tabs.filter((tab) => tab.className.includes("after:bg-ink"));
    expect(ruled.map((tab) => tab.textContent)).toEqual(["Збір коштів"]);
    for (const tab of tabs) {
      expect(tab.className.split(" ")).not.toContain("bg-ink");
      expect(tab.className).not.toContain("rounded-pill");
    }
  });

  it("nothing sits between the tabs and the first panel (the saved line is heard, not drawn)", () => {
    renderOpen();
    const status = screen
      .getAllByRole("status")
      .find((node) => node.textContent === "Усі зміни збережено");
    expect(status?.className).toContain("sr-only");
    const tablist = screen.getByRole("tablist");
    expect(tablist.nextElementSibling?.getAttribute("role")).toBe("tabpanel");
  });

  it("the nav stays on a phone while the editor is open (no back link needed)", () => {
    renderOpen();
    expect(screen.getByRole("navigation", { name: "Розділи кабінету" })).toBeTruthy();
  });
});
