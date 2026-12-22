import {
  type CityId,
  ERASED_ADMIN_EMAIL,
  type ModeratorId,
  type ShelterAdminId,
  type ShelterHistoryEntry,
  ShelterHistoryEntrySchema,
  VERIFICATION_EVENT_TYPES,
} from "@opika/domain";
import { describe, expect, it } from "vitest";
import { type HistoryPeople, historyLineOf, historyLineText } from "./history-lines";

/**
 * Every history kind, and every verification move, renders one impersonal
 * line with its actor after « · » (his rule: "history lines are impersonal,
 * with the actor appended as « · {actor}»"). Expected lines are typed out
 * from his Ukrainian (`rui-copy-uk.md` §1.6) and his K3 words, never read from
 * the catalogue, so a drift in either fails here.
 */

const AT = new Date("2026-10-17T09:30:00.000Z");
const ME = "0ec0ec0e-0000-4000-8000-000000000001" as ModeratorId;
const OTHER_OPERATOR = "0ec0ec0e-0000-4000-8000-000000000002" as ModeratorId;
const OLENA = "33333333-3333-4333-8333-333333333333" as ShelterAdminId;
const GONE = "44444444-4444-4444-8444-444444444444" as ShelterAdminId;
const ANIMAL = "55555555-5555-4555-8555-555555555555" as never;

const KYIV = "c1000000-0000-4000-8000-000000000001" as CityId;
const BROVARY = "c2000000-0000-4000-8000-000000000002" as CityId;
const GONE_CITY = "c3000000-0000-4000-8000-000000000003" as CityId;

const people: HistoryPeople = {
  me: ME,
  admins: [{ id: OLENA, name: "Олена", email: "olena@example.org" }],
  cities: { [KYIV]: "Київ", [BROVARY]: "Бровари" },
};

const byMe = { kind: "moderator", moderatorId: ME } as const;
const byOlena = { kind: "shelter_admin", shelterAdminId: OLENA } as const;
const evidence = { items: [], submittedAt: AT };
const link = { url: "https://send.monobank.ua/jar/abc", provider: "monobank_jar" } as const;
const legal = { kind: "unregistered_initiative", contactPersonName: "Олена" } as const;
const address = {
  line1: "вул. Київська, 1",
  line2: null,
  postalCode: null,
  cityId: "c1000000-0000-4000-8000-000000000001" as never,
  district: null,
  coordinates: { lat: 50.4, lng: 30.5 },
};

const verification = (
  event: Extract<ShelterHistoryEntry, { kind: "verification" }>["event"],
  from: Extract<ShelterHistoryEntry, { kind: "verification" }>["from"],
  to: Extract<ShelterHistoryEntry, { kind: "verification" }>["to"],
): ShelterHistoryEntry => ({ kind: "verification", event, from, to });

/** [what, entry, expected line], one row per kind and per verification move. */
const TABLE: [string, ShelterHistoryEntry, string][] = [
  [
    "start_review",
    verification({ type: "start_review", at: AT, reviewerId: ME }, "pending", "under_review"),
    "Взято на розгляд · ви",
  ],
  [
    "accept_application",
    verification({ type: "accept_application", at: AT, moderatorId: ME }, "application", "pending"),
    "Заявку схвалено · ви",
  ],
  [
    "approve",
    verification({ type: "approve", at: AT, moderatorId: ME }, "under_review", "verified"),
    "Схвалено → «Перевірено» · ви",
  ],
  [
    "reject, with his note",
    verification(
      {
        type: "reject",
        at: AT,
        moderatorId: ME,
        reason: { code: "insufficient_evidence", note: "Бракує рекомендації." },
      },
      "under_review",
      "rejected",
    ),
    "Відхилено: Недостатньо доказів. Бракує рекомендації. · ви",
  ],
  [
    "suspend, with his note",
    verification(
      {
        type: "suspend",
        at: AT,
        moderatorId: ME,
        reason: { code: "unresponsive", note: "Не відповідають місяць." },
      },
      "verified",
      "suspended",
    ),
    "Призупинено: Немає звʼязку з притулком. Не відповідають місяць. · ви",
  ],
  [
    "reinstate, naming the status it returns to",
    verification({ type: "reinstate", at: AT, moderatorId: ME }, "suspended", "paused"),
    "Відновлено → «На паузі» · ви",
  ],
  [
    "resubmit, by the shelter",
    verification({ type: "resubmit", at: AT, actor: byOlena, evidence }, "rejected", "pending"),
    "Повернуто на перевірку · Олена",
  ],
  [
    "pause, by the shelter",
    verification(
      { type: "pause", at: AT, actor: byOlena, reason: { code: "relocation", note: null } },
      "verified",
      "paused",
    ),
    "Прийом звернень призупинено: Переїзд · Олена",
  ],
  [
    "pause with the reason other keeps the plain line",
    verification(
      { type: "pause", at: AT, actor: byOlena, reason: { code: "other", note: "Свої причини" } },
      "verified",
      "paused",
    ),
    "Прийом звернень призупинено · Олена",
  ],
  [
    "suspend with a legacy suspected_fraud shows the neutral label",
    verification(
      { type: "suspend", at: AT, moderatorId: ME, reason: { code: "suspected_fraud", note: null } },
      "verified",
      "suspended",
    ),
    "Призупинено: Не вдалося підтвердити дані притулку. · ви",
  ],
  [
    "suspend with cannot_confirm_details",
    verification(
      {
        type: "suspend",
        at: AT,
        moderatorId: ME,
        reason: { code: "cannot_confirm_details", note: "Немає ЄДР" },
      },
      "verified",
      "suspended",
    ),
    "Призупинено: Не вдалося підтвердити дані притулку. Немає ЄДР · ви",
  ],
  [
    "resume, by the operator",
    verification({ type: "resume", at: AT, actor: byMe }, "paused", "verified"),
    "Паузу знято · ви",
  ],
  [
    "shelter_created in the screens",
    { kind: "shelter_created", at: AT, moderatorId: ME, via: "registry" },
    "Притулок створено · ви",
  ],
  [
    "shelter_registered",
    { kind: "shelter_registered", at: AT, shelterAdminId: OLENA },
    "Притулок зареєстровано · Олена",
  ],
  [
    "login_email_changed by the registrant: no address",
    { kind: "login_email_changed", at: AT, by: { kind: "self", shelterAdminId: OLENA } },
    "Змінено пошту для входу · Олена",
  ],
  [
    "not_me_after_approval: no actor, whoever reads the registrant's mail",
    { kind: "not_me_after_approval", at: AT },
    "Після схвалення в листі натиснули «Це не я». Можливо, адресу вказали без відома власника.",
  ],
  [
    "shelter_created by the script",
    { kind: "shelter_created", at: AT, moderatorId: OTHER_OPERATOR, via: "script" },
    "Притулок додано з файлу · адміністратор сайту",
  ],
  [
    "admin_invited",
    { kind: "admin_invited", at: AT, moderatorId: ME, email: "olena@example.org" },
    "Надіслано запрошення: Олена, olena@example.org · ви",
  ],
  [
    "admin_invitation_resent",
    { kind: "admin_invitation_resent", at: AT, moderatorId: ME, email: "OLENA@example.org" },
    "Запрошення надіслано ще раз: Олена · ви",
  ],
  [
    "admin_joined",
    {
      kind: "admin_joined",
      at: AT,
      shelterAdminId: OLENA,
      invitationId: "66666666-6666-4666-8666-666666666666" as never,
      email: "olena@example.org",
    },
    "olena@example.org отримує доступ до кабінету · Олена",
  ],
  [
    "admin_removed, a signed-in admin",
    {
      kind: "admin_removed",
      at: AT,
      moderatorId: ME,
      email: "petro@example.org",
      wasPending: false,
    },
    "Доступ закрито: petro@example.org · ви",
  ],
  [
    "admin_removed, a withdrawn invitation",
    { kind: "admin_removed", at: AT, moderatorId: ME, email: "ivan@example.org", wasPending: true },
    "Запрошення скасовано: ivan@example.org · ви",
  ],
  [
    "contact_changed",
    {
      kind: "contact_changed",
      at: AT,
      actor: byOlena,
      previous: { primary: { kind: "phone", e164: "+380671234567" }, additional: [] },
      next: { primary: { kind: "phone", e164: "+380671234568" }, additional: [] },
    },
    "Змінено контакти · Олена",
  ],
  [
    "freshness_sentence_changed",
    { kind: "freshness_sentence_changed", at: AT, actor: byOlena, previous: null, next: null },
    // his DR1-Q1 text (2026-10-20)
    "Змінено речення на сторінці притулку · Олена",
  ],
  [
    "organisation_kind_changed, the first choice",
    {
      kind: "organisation_kind_changed",
      at: AT,
      actor: byOlena,
      previous: null,
      next: "volunteer_initiative",
    },
    // owner-approved, 2026-12-22
    "Вказано тип: Волонтерська ініціатива · Олена",
  ],
  [
    "organisation_kind_changed, a change",
    {
      kind: "organisation_kind_changed",
      at: AT,
      actor: byOlena,
      previous: "volunteer_initiative",
      next: "charity_fund",
    },
    "Змінено тип: Волонтерська ініціатива → Благодійний фонд · Олена",
  ],
  [
    "description_changed",
    {
      kind: "description_changed",
      at: AT,
      actor: byMe,
      previous: { uk: "Старий", en: null },
      next: { uk: "Новий", en: null },
    },
    "Змінено опис притулку · ви",
  ],
  [
    "logo_changed",
    {
      kind: "logo_changed",
      at: AT,
      actor: byMe,
      previous: null,
      next: { storageKey: "shelters/s/logo/0", width: 160, height: 160 },
    },
    // his final text, 2026-10-27 (pet card PR 3b)
    "Змінено логотип притулку · ви",
  ],
  [
    "donation_proposed",
    { kind: "donation_proposed", at: AT, actor: byOlena, link },
    "Запропоновано посилання на збір: send.monobank.ua · Олена",
  ],
  [
    "donation_proposal_cancelled",
    { kind: "donation_proposal_cancelled", at: AT, actor: byOlena },
    "Пропозицію посилання скасовано · Олена",
  ],
  [
    "donation_decided, approved",
    {
      kind: "donation_decided",
      at: AT,
      moderatorId: ME,
      decision: "approved",
      link,
      previousLive: null,
    },
    "Посилання на збір схвалено · ви",
  ],
  [
    "donation_decided, rejected",
    {
      kind: "donation_decided",
      at: AT,
      moderatorId: ME,
      decision: "rejected",
      link,
      previousLive: null,
    },
    "Посилання на збір відхилено · ви",
  ],
  [
    "donation_removed, with a waiting proposal cleared too",
    {
      kind: "donation_removed",
      at: AT,
      moderatorId: ME,
      previousLive: link,
      clearedPending: true,
      reason: { code: "cannot_confirm", note: "Не відкривається" },
    },
    "Посилання на збір прибрано: send.monobank.ua. Не вдалося підтвердити, куди веде посилання. Не відкривається Пропозицію, що чекала, скасовано разом із посиланням · ви",
  ],
  [
    "donation_removed, nothing else waiting",
    {
      kind: "donation_removed",
      at: AT,
      moderatorId: ME,
      previousLive: link,
      clearedPending: false,
      reason: { code: "shelter_request", note: "Попросили" },
    },
    "Посилання на збір прибрано: send.monobank.ua. Прохання притулку. Попросили · ви",
  ],
  [
    "donation_suspended, moved to pending",
    {
      kind: "donation_suspended",
      at: AT,
      moderatorId: ME,
      previousLive: link,
      outcome: "moved_to_pending",
    },
    "Посилання на збір send.monobank.ua переведено на повторне схвалення: притулок призупинено · ви",
  ],
  [
    "donation_suspended, newer proposal kept",
    {
      kind: "donation_suspended",
      at: AT,
      moderatorId: ME,
      previousLive: link,
      outcome: "pending_kept",
    },
    "Чинне посилання send.monobank.ua більше не показується: притулок призупинено. Новіша пропозиція лишається в очікуванні · ви",
  ],
  [
    "verified_data_changed, legal entity",
    {
      kind: "verified_data_changed",
      at: AT,
      moderatorId: ME,
      change: { field: "legal_entity", previous: legal, next: legal },
    },
    "Змінено юридичні дані · ви",
  ],
  [
    "verified_data_changed, premises address",
    {
      kind: "verified_data_changed",
      at: AT,
      moderatorId: ME,
      change: { field: "exact_address", previous: address, next: address },
    },
    "Змінено адресу приміщення · ви",
  ],
  [
    "verified_data_changed, legal entity added (minimal create)",
    {
      kind: "verified_data_changed",
      at: AT,
      moderatorId: ME,
      change: { field: "legal_entity", previous: null, next: legal },
    },
    "Додано юридичні дані · ви",
  ],
  [
    "verified_data_changed, premises address added (minimal create)",
    {
      kind: "verified_data_changed",
      at: AT,
      moderatorId: ME,
      change: { field: "exact_address", previous: null, next: address },
    },
    "Додано адресу приміщення · ви",
  ],
  [
    "premises_changed, foster homes (owner-approved, 2026-11-24)",
    {
      kind: "premises_changed",
      at: AT,
      moderatorId: ME,
      previous: { kind: "not_recorded" },
      next: { kind: "foster_homes" },
    },
    "Позначено: тварини на перетримках, без приміщення · ви",
  ],
  [
    "premises_changed, an address over foster homes is added",
    {
      kind: "premises_changed",
      at: AT,
      moderatorId: ME,
      previous: { kind: "foster_homes" },
      next: { kind: "address", address },
    },
    "Додано адресу приміщення · ви",
  ],
  [
    "premises_changed, an address over an address is changed",
    {
      kind: "premises_changed",
      at: AT,
      moderatorId: ME,
      previous: { kind: "address", address },
      next: { kind: "address", address },
    },
    "Змінено адресу приміщення · ви",
  ],
  [
    "display_name_changed (R-UI 4), both names",
    {
      kind: "display_name_changed",
      at: AT,
      actor: { kind: "moderator", moderatorId: ME },
      from: "Лапа",
      to: "Притулок «Лапа допомоги»",
    },
    "Назва притулку: «Лапа» → «Притулок «Лапа допомоги»» · ви",
  ],
  [
    "city_changed (§4), the shelter's admin, both cities by name",
    {
      kind: "city_changed",
      at: AT,
      actor: byOlena,
      from: KYIV,
      to: BROVARY,
    },
    "Місто змінено: Київ – Бровари · Олена",
  ],
  [
    "city_changed, a city the page couldn't name reads as its id",
    { kind: "city_changed", at: AT, actor: byMe, from: KYIV, to: GONE_CITY },
    `Місто змінено: Київ – ${GONE_CITY} · ви`,
  ],
  [
    "freshness_reminder_changed, off",
    { kind: "freshness_reminder_changed", at: AT, moderatorId: ME, off: true },
    "Щотижневий лист про непідтверджені картки вимкнено · ви",
  ],
  [
    "freshness_reminder_changed, on",
    { kind: "freshness_reminder_changed", at: AT, moderatorId: OTHER_OPERATOR, off: false },
    "Щотижневий лист про непідтверджені картки увімкнено · адміністратор сайту",
  ],
  [
    "animals_imported",
    { kind: "animals_imported", at: AT, moderatorId: OTHER_OPERATOR, count: 12 },
    "Додано тварин з файлу: 12 · адміністратор сайту",
  ],
  [
    "animal_created",
    { kind: "animal_created", at: AT, actor: byOlena, animalId: ANIMAL, animalName: "Рекс" },
    "Створено картку: Рекс · Олена",
  ],
  [
    "animal_edited, every field",
    {
      kind: "animal_edited",
      at: AT,
      actor: byOlena,
      animalId: ANIMAL,
      animalName: "Рекс",
      fields: [
        "name",
        "species",
        "sex",
        "size",
        "coatLength",
        "colour",
        "age",
        "description",
        "temperament",
        "vaccination",
        "spayNeuter",
        "medicalNotes",
        "photos",
      ],
    },
    "Змінено картку Рекс: Імʼя, Вид, Стать, Розмір, Шерсть, Забарвлення, Вік, Опис, Характер, Комплексне щеплення, Стерилізація, Медичний стан, Фото · Олена",
  ],
  [
    "animal_listing_changed",
    {
      kind: "animal_listing_changed",
      at: AT,
      actor: byOlena,
      animalId: ANIMAL,
      animalName: "Рекс",
      event: { type: "withdraw", reason: { code: "other" } } as never,
      from: "published",
      to: "withdrawn",
    },
    "Рекс: «Опубліковано» → «Знято з показу» · Олена",
  ],
  [
    "animal_deleted",
    { kind: "animal_deleted", at: AT, actor: byOlena, animalId: ANIMAL, animalName: "Рекс" },
    "Видалено чернетку: Рекс · Олена",
  ],
  [
    "evidence_added",
    {
      kind: "evidence_added",
      at: AT,
      moderatorId: ME,
      items: [{ kind: "site_visit" }],
      statusAt: "pending",
    },
    "Додано докази: Відеодзвінок · ви",
  ],
  [
    "early_listing_allowed",
    { kind: "early_listing_allowed", at: AT, moderatorId: ME, period: 1, note: null },
    "Показ карток до завершення перевірки дозволено · ви",
  ],
  [
    "early_listing_revoked",
    { kind: "early_listing_revoked", at: AT, moderatorId: ME },
    "Показ карток до завершення перевірки знято · ви",
  ],
  [
    "early_listing_lapsed",
    { kind: "early_listing_lapsed", at: AT },
    "Строк показу карток до завершення перевірки минув",
  ],
];

describe("historyLineOf: one line per entry, the actor after « · »", () => {
  it.each(TABLE)("%s", (_what, entry, expected) => {
    // Each row is a real entry: the table can't test a shape history never holds.
    expect(ShelterHistoryEntrySchema.safeParse(entry).success).toBe(true);
    const line = historyLineOf(entry, people);
    expect(historyLineText(line)).toBe(expected);
    expect(line.at).toEqual(AT);
  });

  it("covers every history kind and every verification move", () => {
    const kinds = new Set(TABLE.map(([, entry]) => entry.kind));
    expect([...kinds].sort()).toEqual(
      ShelterHistoryEntrySchema.options.map((option) => option.shape.kind.value).sort(),
    );
    const moves = new Set(
      TABLE.flatMap(([, entry]) => (entry.kind === "verification" ? [entry.event.type] : [])),
    );
    expect([...moves].sort()).toEqual([...VERIFICATION_EVENT_TYPES].sort());
  });
});

describe("historyLineOf: who the actor is", () => {
  const contactBy = (actor: Parameters<typeof historyLineOf>[0] & { kind: "contact_changed" }) =>
    historyLineText(historyLineOf(actor, people));
  const contact = { primary: { kind: "phone", e164: "+380671234567" }, additional: [] } as const;
  const changedBy = (
    actor: Extract<ShelterHistoryEntry, { kind: "contact_changed" }>["actor"],
  ): Extract<ShelterHistoryEntry, { kind: "contact_changed" }> => ({
    kind: "contact_changed",
    at: AT,
    actor,
    previous: contact,
    next: contact,
  });

  it("«ви» for the operator reading, the generic label for any other operator id", () => {
    expect(contactBy(changedBy(byMe))).toBe("Змінено контакти · ви");
    expect(contactBy(changedBy({ kind: "moderator", moderatorId: OTHER_OPERATOR }))).toBe(
      "Змінено контакти · адміністратор сайту",
    );
  });

  it("an admin by their current name, and «колишній адміністратор» once they are gone", () => {
    expect(contactBy(changedBy(byOlena))).toBe("Змінено контакти · Олена");
    expect(contactBy(changedBy({ kind: "shelter_admin", shelterAdminId: GONE }))).toBe(
      "Змінено контакти · колишній адміністратор",
    );
  });

  it("an operator line with no note leaves the note off, with no dangling space", () => {
    const line = historyLineOf(
      verification(
        { type: "reject", at: AT, moderatorId: ME, reason: { code: "spam", note: null } },
        "pending",
        "rejected",
      ),
      people,
    );
    expect(historyLineText(line)).toBe("Відхилено: Заявка не схожа на звернення притулку. · ви");
  });

  it("an invitee no longer on the shelter: «Не записано» beside the address, the address alone where there is no address slot", () => {
    expect(
      historyLineText(
        historyLineOf(
          { kind: "admin_invited", at: AT, moderatorId: ME, email: "petro@example.org" },
          people,
        ),
      ),
    ).toBe("Надіслано запрошення: Не записано, petro@example.org · ви");
    expect(
      historyLineText(
        historyLineOf(
          { kind: "admin_invitation_resent", at: AT, moderatorId: ME, email: "petro@example.org" },
          people,
        ),
      ),
    ).toBe("Запрошення надіслано ще раз: petro@example.org · ви");
  });

  it("an erased address reads as «адреса видалена» in every admin line, never the placeholder", () => {
    const erasedPeople: HistoryPeople = {
      ...people,
      // Two erased invitations share the placeholder; neither may take the other's name.
      admins: [...people.admins, { id: GONE, name: "Степан", email: ERASED_ADMIN_EMAIL }],
    };
    const line = (entry: ShelterHistoryEntry) =>
      historyLineText(historyLineOf(entry, erasedPeople));
    const email = ERASED_ADMIN_EMAIL;
    expect(line({ kind: "admin_invited", at: AT, moderatorId: ME, email })).toBe(
      "Надіслано запрошення: адреса видалена · ви",
    );
    expect(line({ kind: "admin_invitation_resent", at: AT, moderatorId: ME, email })).toBe(
      "Запрошення надіслано ще раз: адреса видалена · ви",
    );
    expect(line({ kind: "admin_removed", at: AT, moderatorId: ME, email, wasPending: false })).toBe(
      "Доступ закрито: адреса видалена · ви",
    );
    expect(line({ kind: "admin_removed", at: AT, moderatorId: ME, email, wasPending: true })).toBe(
      "Запрошення скасовано: адреса видалена · ви",
    );
    expect(
      line({
        kind: "admin_joined",
        at: AT,
        shelterAdminId: GONE,
        invitationId: "66666666-6666-4666-8666-666666666666" as never,
        email,
      }),
    ).toBe("Доступ до кабінету відкрито: адреса видалена · Степан");
  });

  it("the removal of a current invitee names them", () => {
    expect(
      historyLineText(
        historyLineOf(
          {
            kind: "admin_removed",
            at: AT,
            moderatorId: ME,
            email: "olena@example.org",
            wasPending: true,
          },
          people,
        ),
      ),
    ).toBe("Запрошення скасовано: Олена · ви");
  });

  it("a verification entry's instant is its event's", () => {
    const later = new Date(AT.getTime() + 60_000);
    expect(
      historyLineOf(
        verification({ type: "approve", at: later, moderatorId: ME }, "under_review", "verified"),
        people,
      ).at,
    ).toEqual(later);
  });
});

describe("historyLineOf: contact changes name no channel kind", () => {
  it("a change that adds WhatsApp and a form reads «Змінено контакти» like any other", () => {
    const phone = { kind: "phone", e164: "+380671234567" } as const;
    const entry: ShelterHistoryEntry = {
      kind: "contact_changed",
      at: AT,
      actor: byOlena,
      previous: { primary: phone, additional: [] },
      next: {
        primary: phone,
        additional: [
          { kind: "whatsapp", e164: "+380671234567" },
          { kind: "form", url: "https://forms.example/anketa" },
        ],
      },
    };
    expect(ShelterHistoryEntrySchema.safeParse(entry).success).toBe(true);
    expect(historyLineText(historyLineOf(entry, people))).toBe("Змінено контакти · Олена");
  });
});
