/**
 * The whole Ukrainian catalogue: the adopter-facing namespaces (`./uk-public`) plus the shelter
 * pages (`forShelters`) and the kabinet, which together are over half of it. Server code and the
 * copy tests import this; a client component on a public page imports `ukPublic` instead, so
 * neither namespace is shipped to a phone that cannot see it.
 */
import { ADMIN_ERASURE_SENTENCE, R4_2_ANALYTICS_SENTENCE, ukPublic } from "./uk-public";

export {
  ADMIN_ERASURE_SENTENCE,
  COPY_PENDING,
  R4_2_ANALYTICS_SENTENCE,
  ukPublic,
} from "./uk-public";

export const uk = {
  ...ukPublic,

  /**
   * «Для притулків» (Phase T) - the first surface in this project written
   * for shelters rather than adopters, and the page an outreach message
   * links to.
   *
   * ⚠ EVERY VALUE BELOW IS A PLACEHOLDER AND MUST NOT SHIP. The Ukrainian is
   * written by the maintainer, from `docs/prytulkam-argument.md`'s structure
   * - *from* it, not translated from the English hints here. Translating
   * sentence-by-sentence is how calques get in, and the copy critique (D3)
   * already found one construction in this catalogue that reads translated.
   *
   * `forSheltersPlaceholdersRemaining()` (packages/i18n) counts what is left
   * and `messages.test.ts` reports it, so the number is visible rather than
   * discovered later. The argument document is the spec for what each key
   * has to establish and - for `whyThatSentence`, the hardest one - what it
   * must not sound like.
   */
  forShelters: {
    title: "Для притулків",
    /**
     * Real copy, not placeholders - promoted from the section names in
     * `docs/prytulkam-argument.md`, which were already phrased as the
     * reader's own questions rather than as labels. That phrasing is the
     * point: «Вартість» / «Контакти» / «Верифікація» would turn a letter
     * into a marketing page, which is the one thing this page is carefully
     * not being.
     *
     * They exist because linear reading is not the only use case. Someone
     * comes back a week later to re-check what was said about money before
     * committing, and without headings they re-read eleven sections or give
     * up.
     *
     * Two were adjusted from the draft's own labels to keep the question
     * form consistent: §5 was «Гроші» and §8 was «Навіщо те речення».
     */
    headings: {
      whatThisIs: "Що це",
      cost: "Скільки це коштує",
      whatHappensToAnimals: "Що буде з вашими тваринами",
      whoContactsWhom: "Хто кому пише",
      money: "Що з грошима",
      verification: "Що означає «перевірений»",
      whatToPrepare: "Що підготувати",
      whyHowOften: "Навіщо розповідати, як ви оновлюєте картки",
      whenAnimalFindsHome: "Коли тварина знайшла дім",
      howToLeave: "Якщо ви захочете піти",
      whoIsBehindThis: "Хто це робить",
      howToStart: "Як почати",
    },
    /** §1 - one sentence. What this is. Nothing else. */
    whatThisIs:
      "{site} – сайт, де тварини з притулків України шукають дім, а кожен ваш підопічний отримує власну сторінку. " +
      "Притулки, які ще проходять перевірку, мають позначку «на перевірці».",
    /** §2 - free now and later. Early, because it is what they are bracing for. */
    cost: "Це безкоштовно, сьогодні і далі. Якщо це колись зміниться, ви дізнаєтеся заздалегідь, а не з рахунку.",
    /**
     * §3 - a page each, shareable, and the ordering rule.
     *
     * The third paragraph is a description of mechanism, not a promise about
     * the future, and that is the point: a promise fails silently, a
     * description fails loudly the moment someone reading the ordering code
     * sees the page contradicting it. See `docs/standing-constraints.md`,
     * "Commitments the «Для притулків» page makes", commitment 1.
     *
     * Swipe deck retired 2026-11-02 (owner-approved text): ordering is date-only, no
     * promotion; the list-vs-deck and seen-set paragraphs are gone with the deck.
     */
    whatHappensToAnimals:
      "Кожна тварина отримує власну сторінку з фотографіями і власною адресою – її можна надіслати " +
      "в Telegram, показати знайомим, залишити під дописом.\n\n" +
      "Порядок у списку – за датою: спочатку ті, чиї картки оновлено найновіше, або ті, хто чекає найдовше (серед карток, оновлених за останні 30 днів). Людина обирає сама. Просування немає.\n\n" +
      "Якщо тварину вже комусь пообіцяли, картка лишається на місці з позначкою: домовленості " +
      "зриваються, і тоді краще, щоб її було видно, ніж щоб вона зникла і повернулася.",
    /** §4 - the trust section. The actor is the system, so «Opika», never «я». */
    whoContactsWhom:
      "Людина, яка хоче взяти тварину, пише вам напряму – на той контакт, який ви вкажете. " +
      "{site} не пише за вас, не пише від вашого імені і не спілкується з нею замість вас.",
    /** §4b - no lead queue. Commitment 2; H2 is where this breaks by accident. */
    noObligation:
      "Ви не дізнаєтеся, що хтось дивився картку, поки ця людина сама вам не напише. Немає списку " +
      "заявок, немає непрочитаних, немає нічого, на що треба відповідати. Якщо вам ніхто не " +
      "написав – значить, справді ніхто не написав, і ви нічого не пропустили.",
    /**
     * §5 - the actor is the registry, not a person. The visibility claim is
     * verified: `AnimalDetailScreen` renders `donationHost()` as visible text
     * beside the label, so it holds on a phone with no hover and no status bar.
     */
    money:
      "Сайт не бере і не переказує грошей: ні комісії, ні оплати, ні збору донатів через сайт. " +
      "Якщо у вас є власна сторінка для донатів – банка в monobank, наприклад – на сторінці тварини " +
      "буде посилання на неї (коли притулок пройшов перевірку), і людина побачить, куди воно веде, ще до того як натисне.",
    /**
     * §6 - ¶2 is R5 (owner, 2026-11-19): it names where the operator looks; a call appears only as an
     * option, matching DEFAULT_VERIFICATION_POLICY (`verification-claim.test.ts`).
     */
    verification:
      "«Перевірений» означає, що вас перевіряла людина. Ось що це означає конкретно.\n\n" +
      "Я дивлюся відкриті джерела: сайт і сторінки притулку, реєстр організацій, відгуки. " +
      "Якщо їх не вистачає, я напишу вам і попрошу щось додати – наприклад, рекомендацію або коротку розмову.\n\n" +
      "Поки перевірка триває, я можу дозволити показ карток до 60 днів – з позначкою «на перевірці». " +
      "Позначку «перевірений» притулок отримує лише після повної перевірки.",
    /**
     * §6b - the owner's text, verbatim (2026-12-23): an initiative is verified on the operator's
     * open-sources check like any form; a reference or a call only when that falls short, matching
     * DEFAULT_VERIFICATION_POLICY (`verification-claim.test.ts`).
     */
    verificationOpenToVolunteers:
      "Незареєстровані ініціативи я теж перевіряю вручну і дистанційно: дивлюся ваші сторінки, як давно й " +
      "регулярно ви показуєте тварин і що про вас пишуть інші. Якщо цього замало, я напишу вам і попрошу " +
      "рекомендацію – від сусіднього притулку чи ветклініки, з якою ви працюєте, – або коротку розмову.",
    /**
     * §7 - practical, answerable in ten seconds. Not a form. Commitment 6.
     * Owner-approved 2026-11-19 (R2): what registration needs, the donation
     * link after the check, and cards published after approval with a contact;
     * the offer to enter a new shelter's first cards is gone.
     */
    whatToPrepare:
      "Для реєстрації потрібні назва, місто й посилання на сайт чи сторінку притулку. Для карток тварин знадобляться:\n\n" +
      "фотографії тварин – справжні файли, а не скріншоти;\n" +
      "кілька речень про кожну: імʼя, приблизний вік, розмір, вдача;\n" +
      "контакт, на який ви справді відповідаєте;\n" +
      "і кілька речень про притулок: хто ви, як працюєте і як часто оновлюєте картки – про це нижче.\n\n" +
      "Посилання на донати можна додати після перевірки притулку, якщо воно у вас є.\n\n" +
      "Фотографії використовуються тільки для сторінок ваших тварин.\n\n" +
      // A1 (row 91, final, Oleksii 2026-10-14): directly before the last
      // paragraph, shipped with the commit that turns production sign-in on.
      "Доступ до кабінету я надсилаю сам – листом на адресу, яку ви мені вкажете.\n\n" +
      "Тварин і профіль притулку ви ведете самі в кабінеті: картки можна додати одразу, а опублікувати – після схвалення, коли в профілі є контакт.",
    /**
     * §8 - the section needing the most care. Says what the date IS, never
     * what the feature isn't: pre-empting the objection is what plants it.
     *
     * B1, his PR 6 text (pr6-copy-uk.md §1.3), live with the switch that
     * opens shelter writes: the date is `listing.confirmedAt`
     * (`last_confirmed_at`), set on publish, by «Ще шукає» / «Ще
     * домовляються» (one animal per tap, no bulk) and by a photo change on a
     * card people can see (RH-B7); a text edit never moves it. Each of those
     * is named here, so the sentence can be read literally. See commitment 7.
     * ¶1's first sentence is his DR1-Q1 text (designer round 1, S6); its tail and
     * ¶2's last sentence name the «Про притулок» text (owner-approved with the
     * shelter description, 2026-11); ¶3 is unchanged.
     */
    whyHowOften:
      "Людина, яка обирає між двома собаками, ніяк не дізнається, про кого з них писали минулого тижня, а про кого – позаторік. Тому на картці видно, коли ви востаннє підтвердили, що тварина ще шукає дім, а в розділі «Про притулок» на сторінці притулку ви самі розповідаєте, як часто це робите.\n\n" +
      "Дату ніхто не вписує вручну: вона оновлюється, коли ви публікуєте картку, натискаєте «Ще шукає» чи «Ще домовляються» або змінюєте фото. Правки в тексті дату не змінюють – так вона показує саме те, що обіцяє. Текст про притулок пишете ви, коли вам зручно, і можете змінити його будь-коли: «оновлюємо щосуботи», «дзвоніть, ми скажемо точно», «влітку рідше».\n\n" +
      "Саме це робить решту карток вартими довіри. Коли видно, що ви підтверджуєте картки щосуботи, ваше «ця тварина ще шукає дім» означає рівно те, що написано.",
    /**
     * §9 - what a shelter does when an animal finds a home. Commitment 6.
     * ¶1 and ¶3 are his PR 6 text (pr6-copy-uk.md §1.2, ¶3's first sentence
     * from his Q2 answer): the shelter marks it itself with K2's «Уже вдома»
     * (published and reserved cards), the card leaves the gallery at once, and the kabinet list keeps it as «Удома». ¶2 says «на
     * сайті» since his Q3 answer, so it can't be read as that kabinet list. ¶3's last three
     * sentences are his «Уже вдома» page text (owner, 2026-11-30).
     */
    whenAnimalFindsHome:
      "Найважливіше, що ви можете зробити, – позначити, що тварина знайшла дім.\n\n" +
      "Тварина, яка вже вдома, але досі на сайті, – це єдине, що робить усі інші картки " +
      "недостовірними: людина дзвонить, чує «її забрали три місяці тому», і далі не вірить жодній " +
      "картці – ні вашій, ні чужій.\n\n" +
      "Кожна опублікована картка в кабінеті має кнопку «Уже вдома». Після неї картка одразу зникає з галереї, а у вашому списку лишається з позначкою «Удома». Фото, імʼя, назва притулку, місто й місяць зʼявляться на сторінці «Уже вдома». Даних родини там немає. Якщо не хочете показувати тварину, зніміть галочку у вікні «Уже вдома» або приховайте її пізніше у списку.",
    /**
     * §9b - how to leave. The largest unspoken objection on the page: the
     * first question anyone asks before handing their data to a stranger with
     * a website, and previously unanswered anywhere in eleven sections.
     */
    howToLeave:
      "І якщо ви колись захочете піти – напишіть, і я приберу все: тварин, фотографії, ваш запис. " +
      "Пояснювати причину не треба – я лише попрошу підтвердити це листом з вашої пошти. " +
      "Ви нічого не підписували і нічого не втрачаєте.",
    /** §10 - one person. `about.intro`'s framing; the smallness is the credential. */
    whoIsBehindThis:
      "{site} робить одна людина – я, поза основною роботою. Немає команди, немає інвестора, немає " +
      "відділу підтримки: коли ви пишете на цю адресу, відповідаю я.",
    /** §11 - one instruction, and what happens next. `{contact}` filled by the page. */
    howToStart:
      "Напишіть на {contact}: хто ви і скільки у вас тварин. Після розмови я створю притулок на сайті " +
      "й надішлю вам доступ до кабінету. Тварин ви додаєте самі. Ті, хто шукає тварину, бачать " +
      "картки, щойно притулок пройде перевірку – або раніше, з позначкою «на перевірці», якщо я " +
      "дозволю показ.",
    /** PW-2: the link to the kabinet's sign-in, `/kabinet/vkhid` (his scope item 1, verbatim). */
    signInLink: "Увійти в кабінет",
  },
  /**
   * Self-registration (2026-11-18). Appendix A of the parallel plan, approved as written by Oleksii
   * (2026-11-18), with his Phase 0 changes: the donation line, the approval email's last line, no
   * «(Appendix B, Q-B1)» annotation. `{telegram}`, `{email}`, `{site}` and `{operator}` come from app
   * config. Shown only while `SELF_REGISTRATION_ENABLED` is on.
   */
  registration: {
    /** A1, the form. */
    title: "Зареєструйте притулок",
    lead: "Займає 3 хвилини. Потім я перевірю ваш притулок – зазвичай до 2 днів.",
    ctaScroll: "Зареєструвати притулок",
    name: {
      label: "Назва притулку чи ініціативи",
      help: "Так вас бачитимуть люди на сайті.",
    },
    city: {
      label: "Місто",
      help: "Для окремих тварин місто можна буде змінити в кабінеті.",
    },
    link: {
      label: "Сайт або сторінка в соцмережі",
      placeholder: "instagram.com/vash_prytulok",
      help: "За цим посиланням я перевірю притулок.",
    },
    contact: {
      label: "Телефон або Telegram для людей · необовʼязково",
      placeholder: "+380… або @imia",
      help: "Сюди писатимуть ті, хто хоче взяти тварину.",
    },
    email: {
      label: "Електронна пошта",
      help: "З ним ви входитимете в кабінет. На сайті не показується.",
    },
    password: {
      label: "Пароль",
      help: "Щонайменше {min} символів.",
    },
    passwordRepeat: { label: "Повторіть пароль" },
    /** `{rules}` links to /prytulkam#pravyla, `{privacy}` to the data section of /pro. */
    consent: "Реєструючись, ви погоджуєтесь із {rules} й {privacy}.",
    consentRules: "правилами",
    consentPrivacy: "політикою конфіденційності",
    submit: "Зареєструвати притулок",
    submitting: "Реєструю…",
    help: "Хочете, щоб я допоміг? Напишіть мені в Telegram {telegram} або на {email}",
    /**
     * A2. The password's long, personal and common refusals reuse `kabinet.password.*`, shared by
     * every password form; a name over the cap reuses the profile editor's.
     */
    errors: {
      required: "Заповніть це поле.",
      /** A step-1 field left empty says what goes in it (owner-approved, 2026-11-19). */
      nameRequired: "Вкажіть назву притулку чи ініціативи.",
      /** «Хто ви» left on «Оберіть» (owner-approved, 2026-12-22). */
      organisationKind: "Оберіть, хто ви.",
      city: "Оберіть місто зі списку.",
      linkRequired: "Додайте посилання на сайт або сторінку в соцмережі.",
      link: "Не схоже на посилання. Наприклад: instagram.com/vash_prytulok",
      contact: "Вкажіть телефон у форматі +380… або Telegram через @.",
      email: "Перевірте email.",
      passwordShort: "Пароль закороткий: щонайменше {min} символів.",
      passwordMismatch: "Паролі не збігаються.",
      summary: "Перевірте кілька полів:",
      rateLimited: "Забагато спроб. Спробуйте за кілька хвилин.",
      /** The limiter's store down, not a limit reached (owner, approved 2026-11-20). */
      unavailable: "Зараз не вдалося зареєструвати притулок. Спробуйте за кілька хвилин.",
      emailTaken: "Цей email уже зареєстровано. Увійдіть або відновіть пароль.",
      generic: "Не вдалося зареєструвати. Спробуйте ще раз або напишіть мені.",
      /** The day's confirmation emails are used up (owner, 2026-11-18); `{email}` from app config. */
      dailyCap:
        "Зараз забагато заявок. Спробуйте, будь ласка, завтра або напишіть мені на {email}.",
    },
    /** On /kabinet/vkhid, linking to /prytulkam#reyestratsiia (§13.1; Phase 0 copy table). */
    signInPrompt: { text: "Ще немає кабінету?", link: "Зареєструйте притулок" },
    /**
     * /prytulkam with the flag on (Phase 0 copy table): A1's sentence in §7 and §11 become these.
     * The flag-off page keeps `forShelters.whatToPrepare` and `forShelters.howToStart` unchanged.
     */
    whatToPrepareAccess:
      "Кабінет ви створюєте самі – формою на цій сторінці. Якщо зручніше, напишіть мені, і я створю його для вас.",
    howToStart:
      "Зареєструйте притулок формою на цій сторінці – це займає 3 хвилини. Потім я перевірю притулок, зазвичай до 2 днів. Якщо зручніше, напишіть на {contact}: хто ви і скільки у вас тварин – і я створю притулок сам.",
    /** A6, the «Правила» section (`#pravyla`). */
    rules: {
      title: "Правила для притулків",
      items: [
        "Публікуйте лише тварин, які справді шукають дім.",
        "Фото й описи – справжні й ваші.",
        "Opika – не для продажу тварин.",
        "Тварина знайшла дім – приберіть картку.",
        "Контакти мають працювати: люди чекають на відповідь.",
        "Дані людей, які вам пишуть, використовуйте лише для прилаштування.",
      ],
      enforcement: "Якщо правила порушуються, я можу призупинити притулок і напишу вам чому.",
    },
    /** A7, appended to the data section of /pro. */
    privacy:
      "Коли притулок реєструється, я отримую назву, місто, email, посилання на сайт чи соцмережу і контакт для людей. Email потрібен для входу й листів і на сайті не показується. Заявки без підтвердженого email я видаляю через 14 днів, відхилені – через 30.",
    /** A5, the reason as the rejection email states it (`{reason}`). */
    rejectionReasons: {
      not_animal_welfare: "Це не притулок чи ініціатива допомоги тваринам",
      duplicate_submission: "Такий притулок уже є на Opika",
      identity_unverifiable: "Не вдалося перевірити за посиланням – напишіть мені",
      other: "Інше: {text}",
    },
    /** The landing pages of the confirmation email's two links (Phase 0 copy table). */
    emailConfirmed: "Email підтверджено. Я перевірю притулок, зазвичай до 2 днів.",
    confirmLinkExpired: "Посилання застаріло. Увійдіть у кабінет і надішліть лист ще раз.",
    notMeDone: "Заявку видалено. Якщо це помилка\u00a0– напишіть мені на {email}.",
    /**
     * Owner, 2026-11-19: above each link's button; `{email}` is the address the token belongs to.
     * A no-break space before each «–» in these cards, so the dash never starts a line.
     */
    confirmEmailPrompt: "Натисніть кнопку, щоб підтвердити адресу {email}.",
    notMePrompt:
      "Якщо ви не реєстрували притулок, натисніть кнопку\u00a0– я видалю заявку, створену з вашою адресою.",
    /** «Це не я» with a dead link (owner, 2026-11-19): no sign-in hint; `{email}` from app config. */
    notMeLinkExpired:
      "Посилання вже не діє. Якщо хтось зареєстрував притулок з вашою адресою\u00a0– напишіть мені на {email}.",
    /** «Це не я» once the operator has approved (owner, 2026-11-18); `{email}` from app config. */
    notMeAfterApproval:
      "Притулок уже схвалено, тому заявку не можна видалити за посиланням. Якщо ви не реєстрували цей притулок, напишіть мені на {email}.",
    /** Beside `errors.emailTaken` (owner, 2026-11-18): plain links into the kabinet. */
    emailTakenSignIn: "Увійти",
    emailTakenReset: "Відновити пароль",
    /** The two-step card (R2, owner-approved 2026-11-19). `recap` takes the step-1 values. */
    steps: { one: "Крок 1 з 2 · Про притулок", two: "Крок 2 з 2 · Ваш акаунт" },
    next: "Далі",
    recap: "{name}, {city}.",
    change: "Змінити",
    back: "← Назад",
    footer: { text: "Уже маєте кабінет?", link: "Увійти" },
    assistance: { text: "Потрібна допомога?", link: "Напишіть мені" },
    /** A2–A4: /prytulkam for someone already signed in. */
    signedIn: {
      admin: "Ви вже увійшли як {email}.",
      toKabinet: "Перейти в кабінет",
      signOut: "Вийти",
      operator: "Ви увійшли як оператор. Реєстрація – для притулків.",
      toApplications: "До заявок",
    },
    /** /prytulkam's hero and the content below it with the flag on. */
    page: {
      lead: "Розмістіть тварин свого притулку чи ініціативи на {site} – люди шукатимуть їх за містом, віком і розміром.",
      leadShort: "Безкоштовно, без реклами й комісій. Реєстрація – 3 хвилини.",
      benefits: [
        "Безкоштовно, без реклами й комісій",
        "Реєстрація – 3 хвилини, тварин додаєте одразу",
        "Я перевіряю притулок, зазвичай до 2 днів",
        "Люди пишуть вам напряму",
      ],
      jump: { verification: "Як я перевіряю притулок", rules: "Правила", questions: "Питання" },
      howItWorks: {
        title: "Як це працює",
        steps: [
          { title: "Реєструєте притулок", body: "Кілька полів і пароль, кабінет одразу." },
          { title: "Додаєте тварин", body: "Фото, вік, характер. Поки я перевіряю – як чернетки." },
          { title: "Люди пишуть вам", body: "Контакти на картці, без посередників." },
        ],
      },
      questions: {
        overline: "Питання притулків",
        title: "Усе, що варто знати",
        groups: {
          moneyContacts: "Гроші й контакти",
          verificationRules: "Перевірка й правила",
          animalCards: "Картки тварин",
          aboutProject: "Про проєкт",
        },
      },
    },
  },
  kabinet: {
    /**
     * Self-registration (2026-11-18): A3 (approved) plus the Phase 0 copy table. `earlyListingDaysLeft`
     * is the 60-day reminder (P0-1) in the operator's approved words (`operator.earlyListing.daysLeft`).
     */
    application: {
      pending:
        "Перевіряю ваш притулок – зазвичай до 2 днів. Поки можете заповнити профіль і додати тварин як чернетки: опублікувати їх можна буде після перевірки.",
      confirmEmail:
        "Підтвердіть email – я надіслав лист на {email}. Без цього я не зможу схвалити притулок.",
      confirmEmailResend: "Надіслати ще раз",
      /**
       * «Змінити пошту» beside the resend (owner-approved, 2026-11-25). The password field reuses
       * `changePassword.currentLabel`; the refusals reuse registration's and the profile editor's.
       */
      changeEmail: {
        action: "Змінити пошту",
        title: "Нова пошта для входу",
        emailLabel: "Електронна пошта",
        hint: "Лист для підтвердження прийде на нову адресу. Входити в кабінет треба буде з неї.",
        submit: "Змінити й надіслати лист",
        done: "Я надіслав лист на {email}.",
        sameEmail: "Це та сама адреса.",
        unavailable: "Зараз не вдалося змінити пошту. Спробуйте за кілька хвилин.",
        failed: "Не вдалося змінити пошту. Спробуйте ще раз або напишіть мені.",
        /** Nested quotes inside «» are „“ (owner, 2026-11-25). */
        sentFailed: "Пошту змінено, але лист не надіслався – натисніть „Надіслати ще раз“.",
      },
      approved: "Притулок схвалено. Тепер можна публікувати тварин.",
      /** The same banner while the shelter has no adopter contact (owner-approved, 2026-11-19). */
      approvedNoContact: "Притулок схвалено. Щоб публікувати тварин, додайте контакт.",
      /** The «Притулок схвалено» banner's close button (owner, 2026-11-18). */
      approvedClose: "Закрити",
      publishBlocked: "Опублікувати можна після перевірки притулку.",
      /** Publishing while the shelter has no adopter contact (owner-approved, 2026-11-19). */
      publishNoContact: "Додайте хоча б один контакт, щоб люди могли вам написати.",
      /** The link beside `publishNoContact`, to the profile's «Контакти» tab (owner-approved, 2026-11-19). */
      publishNoContactLink: "Додати контакт",
      draftCap: "До перевірки можна додати не більше 30 чернеток.",
      donationBlocked: "Посилання на збір можна додати після перевірки притулку.",
      earlyListingDaysLeft: {
        one: "До кінця показу: {count} день",
        few: "До кінця показу: {count} дні",
        many: "До кінця показу: {count} днів",
      },
    },
    /** A3, the animal form's «Де зараз тварина» and the shelter page's cities line. */
    location: {
      title: "Де зараз тварина",
      shelter: "У місті притулку ({city})",
      other: "В іншому місті",
      shelterCities: "Тварини в: {cities}",
    },
    /**
     * The operator's «Заявки» block (operator only; Phase 0 copy table). Days left on an accepted
     * application reuse `operator.earlyListing.daysLeft`.
     */
    applications: {
      title: "Заявки ({count})",
      /** An application that gave no adopter contact: the queue card and the email (owner, 2026-11-19). */
      noContact: "Контакти: не вказано",
      emailConfirmed: "Email підтверджено",
      emailUnconfirmed: "Email не підтверджено",
      duplicate: "Можливий дублікат: {name} ({why})",
      duplicateWhy: {
        same_name_city: "та сама назва й місто",
        same_email: "той самий email",
        same_link: "те саме посилання",
      },
      /** Owner-approved 2026-12-22 (the queue's one-step verify): draft cards and their photos. */
      drafts: "Чернетки: {count} · фото: {photos}",
      waitingLong: "Чекає понад 36 годин",
      /** Owner, 2026-11-18: a card the queue couldn't read; the shelter id follows in small text. */
      cardUnreadable:
        "Цю заявку не вдалося показати. Відкрийте притулок у списку, щоб переглянути її.",
      accept: "Схвалити",
      reject: "Відхилити",
      /**
       * The queue row's one-click verify (owner-approved 2026-12-23, verbatim): one button for a
       * fund, a public organisation or either kind of volunteer, two for «Притулок» or none chosen.
       * `openSourcesChecked` is the check's own note; `openCard` sits by a donation link that waits
       * for a name.
       */
      verify: {
        confirm: "Перевірено – підтвердити",
        asNgo: "Перевірено – ГО чи фонд",
        asFop: "Перевірено – ФОП",
        openSourcesChecked: "Відкриті джерела перевірено",
        /** Beside inert verify buttons when the application has no link (owner, 2026-12-23). */
        noLink: "У заявці немає посилання на сторінку притулку – перевірте в картці.",
        openCard: "Відкрити картку",
      },
      /** The deferred send's toasts and its inline failure (owner, 2026-12-22, verbatim). */
      sent: {
        verified: "Схвалено й підтверджено",
        accepted: "Схвалено",
        donationApproved: "Посилання схвалено",
        undo: "Скасувати",
        failed: "Не вдалося схвалити: {reason}. Спробуйте ще раз.",
      },
      funnel: {
        title: "Реєстрації за 30 днів",
        registered: "Зареєструвалися",
        email_confirmed: "Підтвердили email",
        first_draft: "Додали чернетку",
        approved: "Схвалено",
        first_published: "Опублікували тварину",
      },
    },
    /**
     * A count with its noun, for the slots that carry a time span (`{hours}`, `{minutes}`, `{days}`,
     * `{years}`): the noun is picked by `pluralizeUk`, never typed after a placeholder.
     */
    units: {
      hours: { one: "{count} годину", few: "{count} години", many: "{count} годин" },
      minutes: { one: "{count} хвилину", few: "{count} хвилини", many: "{count} хвилин" },
      days: { one: "{count} день", few: "{count} дні", many: "{count} днів" },
      years: { one: "{count} рік", few: "{count} роки", many: "{count} років" },
    },
    /**
     * «Хто ви» (owner-approved, 2026-12-22): the profile's and the registration form's select, and
     * the kind as the kabinet and the operator read it. `notChosen` while none is chosen.
     */
    organisationKind: {
      label: "Хто ви",
      empty: "Оберіть",
      notChosen: "Не вказано",
      options: {
        shelter: "Притулок",
        charity_fund: "Благодійний фонд",
        public_organisation: "Громадська організація",
        volunteer_initiative: "Волонтерська ініціатива",
        individual_volunteer: "Волонтер (приватна особа)",
      },
    },
    /**
     * The settlement picker (nationwide N4). The owner's approved rows of the Phase 0 copy table
     * (2026-10-29): label «Населений пункт», «Оберіть населений пункт зі списку», «Пошук…».
     */
    cityPicker: {
      placeholder: "Почніть вводити назву…",
      empty: "Нічого не знайдено",
      mustPick: "Оберіть населений пункт зі списку",
      tooShort: "Введіть щонайменше дві літери",
      loading: "Пошук…",
      error: "Список не завантажився.",
      retry: "Спробувати ще раз",
      found: "Знайдено: {count}",
      clear: "Очистити",
      close: "Закрити",
    },
    /**
     * The kit's `DateField` (day, month, year) on every kabinet date: the parts' labels and the two
     * refusals only a typed date can have. Owner-approved 2026-11-12 (the date-field PR); the
     * month names come from `Intl` (`monthNamesOf`), not from here.
     */
    dateField: {
      day: "День",
      month: "Місяць",
      year: "Рік",
      incomplete: "Вкажіть повну дату: день, місяць і рік.",
      noSuchDate: "Такої дати в календарі немає.",
    },
    /**
     * The operator's name when `KABINET_OPERATOR_DISPLAY_NAME` is unset
     * (RS-Q2), nominative, in two forms (`kabinet/operator.ts` picks). Oleksii's
     * R-UI answer 9, verbatim: "Role label «адміністратор сайту» (also replaces
     * the «Оператор реєстру» fallback)." Then round 2, answer 6, verbatim:
     * "Email signature fallback: capitalise it → «— Адміністратор сайту»."
     *
     * `operatorFallbackName` stands alone, so it is capitalised: both emails'
     * «{operator}» signature, the shelter-facing history actor, the
     * operator's header. `operatorFallbackNameInSentence` sits mid-sentence
     * (`profile.lockedNote`'s «встановлює {operator}»), in lower case as he
     * wrote the role, where a capital would read as a proper name.
     */
    operatorFallbackName: "Адміністратор сайту",
    operatorFallbackNameInSentence: "адміністратор сайту",
    /**
     * Every kabinet string below is Oleksii's final Ukrainian (2026-10-14,
     * answering the 91-row copy export for PR #94), applied verbatim. The designer's
     * drafts in `docs/design/KABINET.md` were drafts only. `copy-status.test.ts`
     * pins the load-bearing strings against his text, transcribed.
     */
    shell: {
      /** The muted word next to the logo in the header (K1, N2). */
      label: "Кабінет",
      /** Header link to the public gallery; opens in a new tab so unsaved kabinet work is not lost. */
      toSite: "На сайт",
      /** The account menu's link (was the «Акаунт» tab) and the title of the page it opens. */
      accountAndPassword: "Акаунт і пароль",
      /** The account button's label for an operator session (a shelter session shows the shelter's name). */
      operator: "Оператор",
      /** Hidden text after a link that opens a new tab, for screen readers. */
      newTab: "(відкриється в новій вкладці)",
    },
    /**
     * K1 · sign-in (N1), both states. Since the passwords build (PW-1,
     * `docs/shelter-passwords-copy-uk.md` §A, his Ukrainian, 2026-10-19,
     * verbatim): the password form first, «Надіслати посилання для входу» (the
     * magic link, his scope item 3) second, and «Забули пароль?». `intro` is his
     * replacement for «…Пароля немає: посилання для входу приходить на пошту.»,
     * which the passwords made false; it stays true for the operator, who has no
     * password («або за посиланням»). `wrongCredentials` is the one answer to
     * every failed sign-in (§5): it suggests the link, which honestly covers an
     * admin with no password yet and the operator without hinting at either.
     * `throttled` is his §9 answer 5, the same for every address; «хв.» avoids a
     * plural, and `copy-plural-pins.test.ts` pins it for several values anyway.
     */
    /** The sign-in page's redesign (Update 3, approved 2026-11-19): the subtitle and the help line. */
    signInPage: {
      subtitle: "Для притулків і волонтерів, які вже зареєстровані.",
      assistance: { text: "Не вдається увійти?", link: "Напишіть мені" },
    },
    signIn: {
      pageTitle: "Вхід до кабінету",
      title: "Вхід у кабінет",
      intro:
        "Для притулків і адміністратора сайту. Увійти можна з паролем або за посиланням, що приходить на пошту.",
      emailLabel: "Електронна пошта",
      passwordLabel: "Пароль",
      showPassword: "Показати пароль",
      hidePassword: "Сховати пароль",
      submitPassword: "Увійти",
      useLink: "Надіслати посилання для входу",
      forgot: "Забули пароль?",
      wrongCredentials:
        "Не вдалося увійти. Перевірте адресу й пароль або надішліть собі посилання для входу.",
      /** `{minutes}` is the wait, whole minutes rounded up. */
      throttled: "Забагато спроб входу. Спробуйте ще раз через {minutes} хв.",
      /**
       * G4 (audit 2026-10-22): a request that got no answer at all (the fetch threw),
       * on the sign-in, set-password and reset forms. Never for a refused sign-in,
       * which keeps `wrongCredentials`.
       */
      failed: "Не вдалося звʼязатися із сайтом. Перевірте зʼєднання і спробуйте ще раз.",
      sendFailed: "Не вдалося надіслати посилання. Перевірте зʼєднання і спробуйте ще раз.",
      /**
       * The link request refused by the limiter, over the limit or with its store down (owner,
       * approved 2026-11-20). The same for every address, so it says nothing about who exists.
       */
      notSent: "Зараз не вдалося надіслати лист. Спробуйте за кілька хвилин.",
      /** The password sign-in refused with the limiter's store down (owner, approved 2026-11-20). */
      unavailable: "Зараз не вдалося увійти. Спробуйте за кілька хвилин.",
      sentTitle: "Перевірте пошту",
      /** `{email}` is the address, shown in 500 weight. */
      sentBody:
        "Якщо ця адреса є в списку, на {email} прийде посилання для входу. Воно діє 15 хвилин і відкривається на будь-якому пристрої.",
      spamNote:
        "Листа немає? Перевірте «Спам» і «Промоакції». Надіслати ще раз можна через 60 секунд.",
      resend: "Надіслати ще раз",
      /** `{time}` is the countdown, m:ss. Shown while the 60s resend lockout runs. */
      resendIn: "Надіслати ще раз · {time}",
      otherAddress: "Інша адреса",
    },
    /**
     * The password fields every password form shares (`docs/shelter-passwords-copy-uk.md` §B,
     * his Ukrainian, 2026-10-19, verbatim). PW-1 renders these three on the reset page and in
     * «Змінити пароль»; the invitation's «Створіть пароль» (PW-2) adds its title, intro and
     * button. `hint` is the static rule under the field («Щонайменше {min} символів», owner
     * 2026-11-04); `remaining` (per `Intl.PluralRules("uk")` category) and `enough` are the live
     * line under it, below and at-or-above the minimum.
     */
    setPassword: {
      /** PW-2: the invitation link's page (his scope item 2, verbatim). */
      title: "Створіть пароль",
      /** `{shelter}` is the invitation's shelter; `{email}` its address, masked (o•••@gmail.com). */
      intro: "Пароль для кабінету притулку «{shelter}». Адреса для входу: {email}.",
      newLabel: "Пароль",
      repeatLabel: "Повторіть пароль",
      hint: "Щонайменше {min} символів",
      /** `{n}` characters still missing. */
      remaining: {
        one: "Ще {n} символ",
        few: "Ще {n} символи",
        many: "Ще {n} символів",
      },
      enough: "Достатньо",
      submit: "Зберегти й увійти",
    },
    /**
     * The policy's refusals and the mismatch (§B, his Ukrainian, verbatim), shared by every
     * password form. `personal` is his changed text (2026-10-19, verbatim), naming the part before
     * the @ outright. `{min}` and `{max}` are 10 and 128, filled from the policy's constants.
     */
    password: {
      tooShort: "Пароль закороткий. Мінімум символів: {min}.",
      tooLong: "Пароль задовгий. Максимум символів: {max}.",
      common: "Цей пароль надто легко вгадати. Оберіть інший.",
      personal:
        "Пароль не може містити вашу адресу пошти (навіть частину до @), назву притулку чи назву сайту.",
      mismatch: "Паролі не збігаються.",
      /**
       * A new password (reset link or invitation) refused with the limiter's store down, not a
       * limit reached (owner, approved 2026-11-20).
       */
      changeUnavailable: "Зараз не вдалося змінити пароль. Спробуйте за кілька хвилин.",
    },
    /**
     * «Забули пароль?» (`/kabinet/vkhid/zabuly`, §C, his Ukrainian, verbatim). `sent` is the one
     * answer for every address, the operator's included (his note: «Якщо це адреса…» keeps it
     * true for every address); `{minutes}` is the link's lifetime, 60.
     */
    forgot: {
      title: "Забули пароль?",
      intro: "Вкажіть адресу пошти, з якою ви входите в кабінет.",
      submit: "Надіслати посилання",
      sent: "Якщо це адреса адміністратора кабінету притулку, на неї надіслано посилання для нового пароля. Воно діє {minutes} хв.",
      throttled: "Забагато запитів. Спробуйте ще раз пізніше.",
    },
    /**
     * The new password from a reset link (`/kabinet/vkhid/novyi-parol`, §D, his Ukrainian,
     * verbatim). `invalidLink`'s `{link}` is `invalidLinkText`, a link to «Забули пароль?»; his key
     * `reset.invalidLink.linkText` can't sit beside the string in this nested catalogue, so it is a
     * sibling (the copy sheet's own note), his wording unchanged.
     */
    reset: {
      title: "Новий пароль",
      submit: "Зберегти пароль",
      done: "Пароль змінено, на всіх пристроях виконано вихід. Увійдіть з новим паролем.",
      invalidLink: "Посилання застаріло або вже використане. {link}",
      invalidLinkText: "Отримати нове посилання",
    },
    /**
     * «Змінити пароль» on `/kabinet` (§E, his Ukrainian, verbatim; `title` is his scope item 7).
     * `noPasswordYet` is for an admin who signs in by link and has never set a password (his scope
     * item 9: existing admins use «Забули пароль?»).
     */
    changePassword: {
      title: "Змінити пароль",
      currentLabel: "Поточний пароль",
      newLabel: "Новий пароль",
      submit: "Змінити пароль",
      done: "Пароль змінено. На інших пристроях виконано вихід, тут ви залишаєтеся в кабінеті.",
      wrongCurrent: "Поточний пароль неправильний.",
      noPasswordYet:
        "Пароля ще немає. Створити його можна через «Забули пароль?» на сторінці входу.",
    },
    /**
     * KS-Q1 (Oleksii: "A"): the read-only "your shelter" page at `/kabinet`,
     * K4's sections with every value as a label-value row (N10's pattern).
     */
    profile: {
      /**
       * Притулок (kabinet redesign Phase 2 PR 1, renamed from «Профіль
       * притулку»; owner-approved copy, 2026-10-28): the page moved off
       * `SHELTER_HOME` to its own path, `SHELTER_PROFILE_PATH`, and Головна
       * took the landing slot. `pageTitle` is the `<title>` tag's own
       * template, filled with the shelter's name (his decision, verbatim:
       * "The `<title>` on the shelter-profile page is «Притулок · {shelter}».");
       * `title`/`phoneTitle` are the on-page heading and the nav label, both
       * just «Притулок».
       */
      pageTitle: "Притулок · {shelter}",
      title: "Притулок",
      /** The phone header's short page name. */
      phoneTitle: "Притулок",
      intro:
        "Дані притулку: те, що бачать ті, хто шукає тварину, і те, що встановлено під час перевірки.",
      role: "адміністратор притулку",
      signOut: "Вийти",
      /** Next to the title: the shelter's public page, in a new tab (owner-approved 2026-10-29). */
      viewOnSite: "Сторінка притулку на сайті",
      signOutFailed:
        "Вийти не вдалося – ви досі в кабінеті. Перевірте зʼєднання і спробуйте ще раз.",
      contactsTitle: "Контакти",
      /**
       * CB-B1 (Oleksii, 2026-10-17): no «реєстр» in user-facing copy, since it
       * implies a state service. Applies to this note, `donationNote` and
       * `profileEdit.about.hint`; the other strings are his separate call.
       */
      contactsNote:
        "Ці контакти бачить людина, коли натискає «Дати сімʼю», – і пише вам сама. Листування йде напряму, без посередників.",
      donationTitle: "Збір коштів",
      donationLink: "Посилання на збір",
      donationNote: "Лише https. Через сайт гроші не проходять – це зовнішнє посилання.",
      /**
       * A proposed link the operator hasn't approved yet (N20). Rewritten in the
       * operator's «я» (K4 sheet, answer 8, Oleksii, 2026-10-17).
       */
      donationPending: "Запропоноване посилання чекає, поки я його перевірю.",
      /**
       * G3 (audit 2026-10-22): shown while the shelter is «На перевірці» (pending or under review).
       * A claim about the operator's conduct; reworded in R5 (owner, 2026-11-19).
       */
      pendingNote:
        "Перевірку проводжу я. Якщо мені забракне інформації з відкритих джерел, я напишу вам. Поки її не завершено, ваших тварин бачите лише ви.",
      /**
       * B5 while the dated banner (`earlyListingBanner`) shows (owner, 2026-11-06): `pendingNote`
       * without its visibility sentence, so the label is said once on the page. R5 wording.
       */
      pendingNoteLead:
        "Перевірку проводжу я. Якщо мені забракне інформації з відкритих джерел, я напишу вам.",
      /** N13, owner-approved 2026-11-04: the shelter may see the end date, the public never does. `{date}` is a Kyiv day. */
      earlyListingBanner: "Ваші картки показуються з позначкою «на перевірці» до {date}.",
      /** Owner-approved 2026-11-10 (gap 6): the period ran out, review still open. `{date}` is a Kyiv day. */
      earlyListingEnded: "Показ ваших карток з позначкою «на перевірці» завершився {date}.",
      lockedTitle: "Встановлено під час перевірки",
      /** `{operator}` is the operator's display name (RS-Q2). */
      lockedNote:
        "Ці дані встановлює {operator} під час перевірки притулку. Тут вони лише для перегляду.",
      legalName: "Юридична особа",
      edrpou: "Код ЄДРПОУ",
      /** An unregistered initiative has a contact person, not a legal name. No mock frame. */
      contactPerson: "Контактна особа",
      registrationStatus: "Статус реєстрації",
      /** `{status}` is the chip's label, `{date}` the date it took effect. */
      statusSince: "{status} · з {date}",
      address: "Адреса приміщення",
      /** The value next to «Адреса приміщення» for an initiative in foster homes (owner-approved, 2026-11-24). */
      premisesFosterHomes: "Немає: тварини на перетримках",
      /**
       * Row 57, Oleksii's replacement (2026-10-14), applied once adopters
       * receive the city only before a reveal (EM-Q10, answer (a)). True of
       * the pages and of the data: no pre-reveal response carries the
       * district or coordinates (`pre-reveal-location.test.ts`, twice).
       */
      addressNote: "Ті, хто шукає тварину, не бачать точної адреси – лише місто.",
    },
    /** N12's verification chip labels, as KABINET.md drafts them. */
    profileStatus: {
      /** Self-registration: the shelter is told «на перевірці», like pending (the banner says the rest). */
      application: "На перевірці",
      pending: "На перевірці",
      under_review: "На перевірці",
      verified: "Перевірено",
      rejected: "Відхилено",
      paused: "На паузі",
      suspended: "Призупинено",
    },
    /**
     * The operator's own two stage names (owner, 2026-11-06): the operator tells «Очікує перевірки»
     * from «На розгляді»; shelter and public surfaces say «На перевірці» for both (`profileStatus`).
     */
    operatorStatus: {
      application: "Заявка",
      pending: "Очікує перевірки",
      under_review: "На розгляді",
    },
    /** Contact channel row labels on the profile. */
    profileChannel: {
      phone: "Телефон",
      telegram: "Telegram",
      viber: "Viber",
      email: "Електронна пошта",
      website: "Сайт",
      instagram: "Instagram",
      facebook: "Facebook",
      whatsapp: "WhatsApp",
      form: "Анкета",
    },
    /**
     * Shown for any value the record doesn't hold. The standing constraints
     * fix this wording for an unknown field («Не записано», "never as 'no'"),
     * so it is not pending.
     */
    profileNotRecorded: "Не записано",
    /** Verified data expected but not given yet (minimal create; owner-approved 2026-11-10). */
    notFilledYet: "Ще не заповнено",
    /**
     * K4 · editing the shelter profile (`docs/k4-copy-sheet.md`). Oleksii's
     * final Ukrainian (`k4-copy-uk.md`, 2026-10-17) with his later fixes
     * (2026-10-17, "K4 copy fixes": `actions.liveOnSave` split per section,
     * `state.saved`, `pause.noteHint`, `voice.emptyMeans`/`previewEmpty`),
     * applied verbatim, with U+02BC as the apostrophe in every one of them
     * (K4-B4, answer 3, verbatim: "ʼ (U+02BC) in all my strings, incl.
     * contacts.atLeastOne «звʼязку». User input keeps accepting ' and [U+2019]
     * (token normalisation unchanged)."), his second apostrophe written as
     * [U+2019] because this file may not contain that character
     * (`apostrophes.test.ts`). Older catalogue strings keep U+0027. `errors.phoneRequired` is not here:
     * his answer 3 needs no required phone.
     *
     * **Literal braces.** `{імʼя}` and `{дата}` below are text the shelter
     * types, not slots. Slots are filled by `fillTemplate` (`../template.ts`),
     * whose slot names are ASCII letters only (`{time}`, `{max}`, `{token}`…),
     * so a Cyrillic name in braces can never match one, and a filled value is
     * never scanned again (a `{token}` value of «{max}» stays as typed).
     */
    /** The Притулок page's sub-tabs (owner-approved 2026-10-29); «Контакти» and «Збір коштів» are `profile.contactsTitle` and `profile.donationTitle`. */
    profileTabs: {
      label: "Розділи притулку",
      profile: "Профіль",
      verification: "Перевірка",
      profileNote: "Те, що бачать на сторінці притулку.",
      /** The confirmation's link to the public page, in a new tab. */
      view: "Переглянути",
    },
    profileEdit: {
      /** The shelter's name and city (§4). `{email}` is the operator's address (owner, 2026-11-18). */
      identity: {
        /**
         * The city lock, by status since 2026-12-23 (owner-approved, verbatim), followed by the
         * operator's contact link; it replaces the address and foster-homes sentences.
         */
        cityLocked: "Місто підтверджено під час перевірки. Щоб змінити його, напишіть мені.",
      },
      saveBar: {
        unsaved: "Є незбережені зміни",
        cancel: "Скасувати",
        /** The quiet status line when nothing is waiting to be saved. */
        allSaved: "Усі зміни збережено",
        /** `{n}` fields still need fixing; one form per `Intl.PluralRules("uk")` category. */
        checkFields: {
          one: "Перевірте {n} поле",
          few: "Перевірте {n} поля",
          many: "Перевірте {n} полів",
        },
        /** Jumps to the first field that needs fixing. */
        show: "Показати",
        /** The pill's short status; the retry button is `state.retry`. */
        failed: "Не вдалося зберегти",
      },
      actions: {
        save: "Зберегти",
        cancel: "Скасувати зміни",
        /** Per section (answer 1). */
        liveOnSave: {
          /**
           * True since K4-B4, answer 1: reveal views and «Мої запити» carry the
           * shelter's current contacts while it is visible (`shelterContact`,
           * `source: "current"`, K4-B5, chosen in
           * `apps/web/src/api/handlers/reveal.ts`), so a person who asked
           * before the change gets the new ones too.
           */
          contacts: "Нові контакти побачать одразу після збереження – коли натиснуть «Дати сімʼю».",
          about: "Текст зʼявиться на сторінці притулку одразу після збереження.",
        },
        unsavedLeave: "Зміни не збережено. Все одно вийти?",
      },
      state: {
        saving: "Збереження…",
        saved: "Збережено.",
        /** `{time}` is HH:mm, Kyiv. */
        savedAt: "Збережено о {time}",
        failed:
          "Не збереглося – на картках нічого не змінилося. Перевірте зʼєднання і спробуйте ще раз.",
        retry: "Спробувати ще раз",
      },
      errors: {
        conflict:
          "Профіль змінили після того, як ви його відкрили. Ваші зміни не збережено. Ось поточна версія – внесіть зміни ще раз.",
        conflictReload: "Показати поточну версію",
        illegalTransitionPause:
          "Зараз не вийде поставити прийом звернень на паузу: статус притулку змінився. Оновіть сторінку.",
        illegalTransitionResume:
          "Звідси прийом звернень зараз не відновити: статус притулку змінився. Напишіть мені.",
        phoneFormat: "Вкажіть український номер: +380 і ще 9 цифр, наприклад +380 67 123 45 67.",
        telegramFormat:
          "Імʼя користувача в Telegram: 5–32 латинські літери, цифри або підкреслення. @ можна не писати.",
        viberFormat: "Вкажіть український номер: +380 і ще 9 цифр, наприклад +380 67 123 45 67.",
        emailFormat: "Схоже, це не адреса пошти.",
        httpsOnly: "Лише посилання, що починаються з https://.",
        notAUrl: "Це не схоже на посилання.",
        instagramFormat:
          "Нікнейм в Instagram: до 30 латинських літер, цифр, крапок або підкреслень. Можна вставити посилання на профіль.",
        facebookFormat:
          "Потрібне посилання на сторінку в Facebook, наприклад https://www.facebook.com/…",
        donationUserinfo:
          "У посиланні не має бути імені чи пароля перед адресою сайту (як у https://імʼя@сайт). Скопіюйте адресу з рядка браузера.",
        donationIdn:
          "Адреси з кириличними літерами (і такі, що починаються з «xn--») не приймаються. Вкажіть сторінку збору на сервісі з латинською адресою, наприклад monobank.",
        /** A LiqPay checkout session (`checkout_session`); owner-approved 2026-11-12. */
        donationCheckoutSession:
          "Це одноразова сторінка оплати, вона перестане працювати. Додайте постійне посилання: сторінку збору на вашому сайті або банку в monobank.",
        /** An IP host or an explicit port (`ip_host`, `port`); owner-approved 2026-11-24 (option B). */
        donationIpHost: "Вкажіть звичайне посилання з назвою сайту – без IP-адреси й номера порту.",
        /** Owner-approved 2026-11 with the shelter description. `{max}` is 1,500 (`integer.format`). */
        aboutTooLong: "Текст довший за {max} символів. Скоротіть його, щоб зберегти.",
      },
      contacts: {
        otherLabel: "Інший спосіб звʼязку",
        otherKind: "Тип",
        phonePlaceholder: "+380 …",
        telegramPlaceholder: "@username",
        formPlaceholder: "https://…",
        formHint:
          "Посилання на анкету, яку ви просите заповнити перед знайомством. У контактах вона буде першою.",
        removeOther: "Прибрати",
        /** Answer 3. */
        addOther: "Додати ще один спосіб звʼязку",
        /** Answer 3: no required phone, at least one channel. */
        atLeastOne: "Залиште хоча б один спосіб звʼязку.",
        /** `{max}` from the domain's `MAX_OTHER_CONTACTS`, so the number cannot drift. */
        tooMany: "Можна залишити до {max} інших способів звʼязку. Приберіть зайві, щоб зберегти.",
      },
      /** The shelter's text. Its counter is `animalForm.description.counter`/`counterOver`. */
      about: {
        hint: "Розкажіть, хто ви і як працюєте. Варто додати, як часто ви оновлюєте картки.",
      },
      donation: {
        optional: "· необовʼязково",
        previewLabel: "Так це побачать люди:",
        /** Shown instead of `previewLabel` while nobody can see the link yet: not verified or paused. */
        previewLabelUnverified: "Так це побачать люди, коли притулок пройде перевірку:",
        previewHost: "{host} ↗",
        propose: "Надіслати на перевірку",
        proposeNote:
          "Нове посилання зʼявиться, щойно я його перевірю, якщо притулок уже пройшов перевірку. До того люди бачать поточне, якщо воно є.",
        /** Answer 8. */
        pendingTitle: "Чекає на перевірку",
        pendingHost: "Запропоновано: {host}",
        pendingSince: "Надіслано {date}",
        cancelProposal: "Скасувати пропозицію",
        proposed: "Надіслано. Я перевірю посилання.",
        cancelled: "Пропозицію скасовано. Поточне посилання лишається.",
        replaceNote: "Якщо надіслати інше посилання, воно замінить те, що чекає на перевірку.",
        failed: "Не надіслано. Перевірте зʼєднання і спробуйте ще раз.",
        /** Answer 12: shown while the newest donation line is the operator declining. */
        declined:
          "Останнє запропоноване посилання не підтверджено. Якщо незрозуміло чому – напишіть мені.",
        /** `{code}` the reason's label, `{note}` the operator's text verbatim. */
        removed:
          "Посилання на збір більше не показується: {code}. {note} Надішліть нове – я його перевірю.",
        suspendedNote:
          "Поки притулок призупинено, посилання на збір не показується. Після відновлення я перевірю його ще раз.",
        reinstatedPending: "Посилання {host} чекає, поки я знову його схвалю.",
      },
      pause: {
        button: "Призупинити прийом звернень",
        resumeButton: "Відновити прийом звернень",
        /** `{date}` the pause's date, `{reason}` the code's label only, never the note (fix 5). */
        pausedLine: "Прийом звернень на паузі з {date} · {reason}",
        dialogTitle: "Призупинити прийом звернень?",
        dialogBody:
          "Поки прийом звернень на паузі, ваших тварин немає в галереї та пошуку. Сторінки тварин і притулку відкриваються за прямим посиланням – там видно, що прийом звернень на паузі.",
        reasonLabel: "Причина",
        reasonPlaceholder: "Оберіть причину",
        reason: {
          seasonal_closure: "Сезонна перерва",
          relocation: "Переїзд",
          capacity_reached: "Немає вільних місць",
          staff_shortage: "Бракує волонтерів",
          other: "Інше",
        },
        noteLabel: "Коментар",
        /**
         * Fix 2. True since K4-B4, answer 2: the note shows under the paused
         * line, labelled «Коментар», on the shelter's kabinet page, which only
         * its admins and the operator's support view reach; no public view
         * carries it.
         */
        noteHint:
          "Коментар бачите ви, інші адміністратори притулку і я. Людям, які шукають тварину, він не показується.",
        confirm: "Призупинити прийом звернень",
        cancel: "Скасувати",
        close: "Закрити",
        paused: "Прийом звернень на паузі.",
        resumed: "Прийом звернень відновлено. Ваших тварин знову видно.",
      },
      /**
       * Pet card PR 3b §C. His final Ukrainian (2026-10-27): `add`,
       * `rejected` and `failed` are his own text, replacing the builder's
       * draft; every other key is approved as the builder wrote it. The
       * compression-stage refusals (HEIC, unreadable, too large) reuse
       * `kabinet.animalForm.photoErrors`'s own three, since they describe the
       * same device-side step for the same reason; only the upload-stage
       * outcomes below are new, written for a logo rather than a photo.
       */
      logo: {
        title: "Логотип притулку",
        /** Shown when there's no logo yet; `change` (below) takes over once one is set. */
        add: "Додати логотип",
        change: "Змінити логотип",
        remove: "Прибрати логотип",
        uploading: "Завантаження…",
        updated: "Логотип оновлено.",
        removed: "Логотип прибрано.",
        removeFailed: "Не вдалося прибрати логотип. Перевірте зʼєднання і спробуйте ще раз.",
        rejected: "Цей файл не підходить для логотипа. Спробуйте інше зображення.",
        rateLimited: "Забагато спроб за короткий час. Спробуйте трохи пізніше.",
        uploadsUnavailable: "На цій версії сайту логотип завантажити не можна.",
        failed: "Логотип не завантажився. Перевірте зʼєднання і спробуйте ще раз.",
      },
    },
    /**
     * The five listing states as K3's header chip and K2's rows name them
     * (N3). Oleksii's final Ukrainian (k3-copy-uk.md §2; answer 15, verbatim:
     * "Yes, all five below.").
     */
    listingStatus: {
      draft: "Чернетка",
      published: "Опубліковано",
      reserved: "Домовляються",
      adopted: "Удома",
      withdrawn: "Знято з показу",
    },
    /**
     * K3 · the animal form (`docs/k3-copy-sheet.md`): Oleksii's final
     * Ukrainian (`k3-copy-uk.md`, 2026-10-17), verbatim, U+02BC as the
     * apostrophe. His rules for it, verbatim: "Pronoun-free wording
     * everywhere. No sex-keyed variants."; "«ті, хто шукає тварину» (or
     * «люди» where shorter). Never «адоптери»."; "the site is the subject
     * («сайт»), or impersonal / passive forms". Keys his answers reuse from
     * elsewhere (sex «Не записано», «Комплексне щеплення», «Спробувати ще
     * раз», «Зберегти») are read from their own homes, not copied here.
     */
    animalForm: {
      pageTitleNew: "Нова тварина",
      pageTitleEdit: "{name}",
      titleNew: "Нова тварина",
      backToList: "← Тварини",
      header: {
        createdNotPublished: "Створено {when} · ще не в галереї",
      },
      /**
       * The form's section names (kabinet redesign Phase 2 PR 3). Owner-approved
       * 2026-10-28/29 ("copy approved: «Основне», «Про тварину», «Здоровʼя»,
       * «Публікація»"). The photos section keeps `photos.title`.
       */
      sections: {
        basics: "Основне",
        about: "Про тварину",
        health: "Здоровʼя",
        publication: "Публікація",
        tabsLabel: "Розділи картки",
        /** Accessible names of the ✓ and ! on a tab: derived from the publish rules, never a second list. */
        badgeComplete: "усе потрібне заповнено",
        badgeIncomplete: "потрібно доповнити",
      },
      who: {
        title: "Хто це",
        nameLabel: "Імʼя",
        nameHint: "Як тварину кличуть у притулку. Лише імʼя – пояснення краще написати в описі.",
        namePlaceholder: "Наприклад, Ластівка",
        speciesLabel: "Вид",
        sexLabel: "Стать",
        sexMale: "Хлопчик",
        sexFemale: "Дівчинка",
        sizeLabel: "Розмір",
        sizeNote: "Ваги немає навмисно: розмір на око точніший, ніж торішня цифра.",
        sizeHintUpTo: "до {max} кг",
        sizeHintRange: "{min}–{max} кг",
        sizeHintFrom: "від {min} кг",
      },
      /** DR1 (S3), his text (2026-10-20). Optional, and clearable back to «Не записано». */
      coat: {
        label: "Шерсть",
        short: "Коротка",
        long: "Довга",
        unknown: "Не записано",
      },
      /**
       * Pet card redesign. These four, `temperament`'s four below and the
       * three history labels are his approved copy. Oleksii, 2026-10-26, in
       * the coordinating session, verbatim: "Kabinet strings: approved
       * as-is. All 13, exactly as in your table, are now owner-approved final
       * copy." His 13 also held the medical note's label and hint, which
       * wait for PR 5 with the note's field (inbox PC1-D1). The first commit
       * of these strings (eb929c6) already called them owner-approved, before
       * he had answered: that claim was wrong when it was written, and his
       * answer above is the approval it lacked.
       *
       * `unknown` is `coat.unknown`'s own words, written out again: the two
       * fields' «not given» must read the same.
       */
      colour: {
        title: "Забарвлення",
        unknown: "Не записано",
        other: "Інше",
        customPlaceholder: "Своїми словами",
      },
      age: {
        title: "Вік",
        modeLabel: "Що відомо про вік",
        modeBirthDate: "Відома дата народження",
        modeBucket: "Відомий вік на певну дату",
        modeBirthDateShort: "Дата народження",
        modeBucketShort: "Вік на дату",
        modeNote:
          "Обидва способи рівноцінні. Сайт зберігає саме те, що ви вказали, і далі рахує вік сам.",
        birthDateLabel: "Дата народження",
        bucketLabel: "Вік на ту дату",
        bucketRangeUnder: "до {max}",
        bucketRange: "{min}–{max}",
        bucketRangeFrom: "{min}+",
        asOfLabel: "Станом на",
        /** True with D3 (Oleksii: "keep the chosen «Станом на» date"): the server stores it. */
        asOfHint: "Коли ви це оцінили. Зазвичай – день, коли тварина потрапила до притулку.",
        /** `{label}` is the card's own word (`ageWordFor`, the form's sex); his answer 9: quoted as it is. */
        adopterSees: "Ті, хто шукає тварину, побачать: «{label}».",
        uncertain:
          "Вік указано станом на {when}. Тепер на картці – «{label}». Якщо тварина вже старша, оновіть вік.",
      },
      description: {
        title: "Опис",
        prompt: "Що б ви сказали людині біля вольєра.",
        label: "Про тварину",
        hint: "Простий текст, без форматування.",
        /** «символів» is the form for 1,500 (pinned in `copy-plural-pins.test.ts`). */
        counter: "{count} з {max} символів",
        counterOver: "Зайвих символів: {over}",
      },
      /** Pet card redesign; his approval is quoted at `colour` above. The chips' words are `temperament.*`. */
      temperament: {
        title: "Характер",
        hint: "Можна обрати кілька. Необовʼязково.",
        other: "Інше",
        customPlaceholder: "Своїми словами",
      },
      health: {
        title: "Медичний стан",
        confirm: "Зроблено",
        unknownNote:
          "«Не записано» – чесна відповідь. Ті, хто шукає тварину, так і побачать «Не записано», а не «ні».",
        registryReadOnly: "Підтверджено державним реєстром тварин. Тут цей рядок змінити не можна.",
      },
      /**
       * Pet card PR 5. His own words, given directly (2026-10-27): "Two
       * strings are already approved: «Що ще варто знати про здоровʼя» and
       * «Необовʼязково. Ті, хто шукає тварину, побачать цей текст у розділі
       * «Медичний стан».»" `title` doubles as both the card's `<h2>` and the
       * field's own `label`, the same pattern `description` above uses for
       * its `title`/`label` pair - here they're identical text rather than
       * two different ones, which is fine, nothing requires them to differ.
       * The structured facts (vaccination, spay/neuter) stay in `health`
       * above and move to the public page's chip row (A3); this is the
       * shelter's own free-text note, distinct from both.
       */
      medicalNotes: {
        title: "Що ще варто знати про здоровʼя",
        hint: "Необовʼязково. Ті, хто шукає тварину, побачать цей текст у розділі «Медичний стан».",
        /** Owner-approved 2026-11-06: the notes are public, so no personal data in them. */
        publicNote:
          "Нотатки видно всім на сторінці тварини, тож не пишіть тут імен і контактів людей.",
      },
      photos: {
        title: "Фото",
        counter: "{n} з {max}",
        /** Owner-given 2026-11-12 (the photo tile pill): one hint for every input, above the grid. */
        orderHint: "Утримуйте й перетягніть фото, щоб змінити порядок. Перше фото – обкладинка.",
        /** Screen-reader only, on every pill button (owner-approved 2026-11-12); a move says `dragDrop`. */
        keyboardHint: "Щоб посунути фото на одне місце, натисніть Alt і стрілку вліво або вправо.",
        infoLabel: "Про фото",
        infoText:
          "Підійде будь-яке фото з телефона чи компʼютера. Великі знімки стискаються ще до відправлення, тож мобільного трафіку піде менше. Місце зйомки та інші приховані дані з фото прибираються автоматично.",
        addTile: "Додати фото",
        addLeft: "Ще {left}",
        addDrop: "можна перетягнути файли сюди",
        dragPickUp: "Фото {n} підняте. Позиція {pos} з {total}.",
        dragMove: "Позиція {pos} з {total}.",
        /** After a drag or an Alt+arrow move (owner-given 2026-11-12): no number that a move just changed. */
        dragDrop: "Фото тепер на позиції {pos} з {total}.",
        dragCancel: "Переміщення скасовано.",
        preparing: "Фото готується…",
        uploading: "Фото завантажується…",
        uploadingProgress: "Завантаження · {percent} · {sent} з {total} МБ",
        /** Owner-given 2026-11-16: from the last byte sent until the server answers. */
        processing: "Фото обробляється…",
        done: "Готово",
        /** The first photo's order chip (owner-given 2026-11-12); the others show the number alone. */
        coverChip: "{n} · Обкладинка",
        failed: "Не завантажилось",
        dismissFailed: "Прибрати",
        /** The accessible name for `dismissFailed`, his answer: «Прибрати фото, яке не завантажилось». */
        dismissFailedName: "Прибрати фото, яке не завантажилось",
        tileLabel: "Фото {n} з {total}",
        /** The tile pill's «×» (owner-given 2026-11-12); its crop button is named by `cropTitle`. */
        removeLabel: "Прибрати фото {n}",
        /** In place of the add tile at the cap (owner-given 2026-11-12). */
        limitNote: "Досягнуто ліміту: {max} фото. Приберіть одне, щоб додати нове.",
        /**
         * Also `PHOTOS_REQUIRED_WHILE_VISIBLE`'s message (his answer: "same
         * key/text"). Only while the shelter's cards are shown (verified, not
         * paused); otherwise `lastPhotoKeptNotShown`.
         */
        lastPhotoKept: "Цю картку бачать люди, тож одне фото має лишитися.",
        /**
         * In place of `lastPhotoKept` while the shelter's cards are on no
         * public surface (paused, suspended or not verified,
         * `FEED_VISIBLE_VERIFICATION_STATUSES`), where «бачать люди» would be
         * false. One line for every hidden cause: «поки її ще не бачать»
         * claims nothing about verification. The rule holds either way: the
         * server keeps the last photo of any published or reserved card
         * (P-Q8). His final text (round 2b, answer 3).
         */
        lastPhotoKeptNotShown:
          "Картка опублікована, тож одне фото має лишитися – навіть поки її ще не бачать.",
        added: "Фото додано.",
        /** The undo toast after «×» (owner-given 2026-11-12); its action is `likes.undo`. */
        removed: "Фото прибрано",
        reordered: "Порядок змінено.",
        conflict: "Фото змінилися в іншому вікні. Тут – поточний набір, спробуйте ще раз.",
        removedStillReachable:
          "Фото зникло з картки. Сам файл не видаляється одразу – якщо його треба прибрати зовсім, напишіть мені.",
        /** True with RH-B7 (D4 option (i)). Shown for a published or reserved card only. */
        dateNote:
          "Кожна зміна у фото оновлює дату на картці, і вона знову зʼявляється серед найсвіжіших.",
        /** The crop frame, owner-approved 2026-11-12 (crop-frame shape §10, as proposed). */
        cropTitle: "Обрізати фото {n}",
        cropHint: "Пересуньте й наблизьте фото, щоб тварина була в рамці.",
        cropAreaLabel: "Рамка кадру. Стрілки зсувають фото.",
        zoomIn: "Наблизити",
        zoomOut: "Віддалити",
        cropPreview: "Так фото виглядатиме на картці",
        cropThumbPreview: "Мініатюра",
        cropSave: "Зберегти кадр",
        cropped: "Кадр збережено.",
        cropLegacyNote:
          "Це фото додане до появи обрізання, тож його можна лише наблизити. Щоб вибрати інший кадр, додайте фото ще раз.",
        cropLoadFailed: "Не вдалося відкрити фото. Спробуйте ще раз.",
        /** Owner-approved 2026-11-12: shown only once a frame is stored. */
        cropReset: "Повернути автоматичний кадр",
      },
      photoErrors: {
        /** His gap-9 wording, verbatim: a HEIC (or other format) the device can't convert. */
        unsupportedFormat: "Збережіть фото як JPEG або PNG",
        unreadable: "Цей файл не вдалося відкрити як фото.",
        /** Owner-approved 2026-11-27: the device wouldn't hand the picked file over (iOS temp copy gone). */
        notReadable:
          "Не вдалося прочитати цей файл. Виберіть його ще раз або зробіть знімок екрана.",
        tooLarge: "Навіть після зменшення це фото завелике. Спробуйте інше.",
        rejected: "Сайт не може використати цей файл як фото.",
        limitReached: "У цієї тварини вже {max} фото.",
        rateLimited: "Забагато фото за короткий час. Спробуйте трохи пізніше.",
        uploadsUnavailable: "На цій версії сайту фото завантажити не можна.",
      },
      draft: {
        savedAt: "Чернетку збережено о {time}",
        /** F-B2, his, verbatim; backed by `incomplete-draft-invisible.test.ts`. */
        notVisible: "Ті, хто шукає тварину, цю чернетку не бачать.",
        notSavedYet: "Щоб зберегти чернетку, потрібні імʼя та вид.",
        saveFailed: "Чернетку не збережено. Перевірте зʼєднання – усе, що ви ввели, лишається тут.",
      },
      listed: {
        /** A listed card's save button, only while it has unsaved edits (redesign §5, owner 2026-11-19). */
        saveChanges: "Зберегти зміни",
        liveOnSave: "Зміни зʼявляться на картці одразу після збереження.",
        notShownNow: "Цю картку зараз ніхто не бачить.",
        /**
         * His final text (k3-copy-uk.md §10). It waited under
         * `testShelterOnly` by his own note ("If K2's confirmation buttons
         * aren't shipped yet when PR 4 merges, this line waits under
         * testShelterOnly until PR 5.") and is true since K2 (PR 5): an edit
         * never moves `confirmedAt`; «Ще шукає» / «Ще домовляються» in the
         * list and a photo change (RH-B7) do. Published and reserved cards only.
         */
        dateUnchanged:
          "Правки тексту не змінюють дату «Оновлено». Її змінює ваше підтвердження в списку тварин і будь-яка зміна фото.",
      },
      publish: {
        button: "Опублікувати",
        missing: "Щоб опублікувати, ще потрібно: {list}.",
        /** Beside a required field's label while it is empty (after a middle dot). */
        requiredTag: "потрібно для публікації",
        missingTitle: "Щоб опублікувати, ще потрібно:",
        /** `{field}` is the field's own label, `{tab}` the tab that holds it; the whole item is the link. */
        missingItem: "{field} ({tab})",
        allSet: "Усе потрібне заповнено. Можна публікувати.",
        gap: {
          // Sex-filter feature, reversing D2: the same word as `filters.sex`
          // («Стать»), lowercase, in this list's own register (every other
          // entry here is a bare lowercase noun).
          sex: "стать",
          size: "розмір",
          age: "вік",
          description: "опис",
          photo: "фото",
        },
        /**
         * Shown only while the shelter is publicly visible (verified, not
         * paused): a paused or unverified shelter's cards are on no public
         * surface, and «Тепер картку бачать…» would be false. Which line
         * replaces it depends on why (`publishedAnnouncementOf` in the
         * form's `labels.ts`).
         */
        done: "Опубліковано. Тепер картку бачать ті, хто шукає тварину.",
        /**
         * In place of `done` while the shelter has not passed verification
         * (pending, under review, or rejected and free to resubmit), the one
         * state where «щойно притулок пройде перевірку» is true. Never for a
         * paused or suspended shelter, which has passed: that one gets
         * `listingStatus.published` and `listed.notShownNow`, composed
         * (K3-T15). His final text (round 2b, answer 3).
         */
        publishedNotShown:
          "Опубліковано. Ті, хто шукає тварину, побачать картку, щойно притулок пройде перевірку.",
        /** B6, owner-approved 2026-11-04: while the operator has allowed showing cards before verification. */
        publishedListed:
          "Опубліковано. Картку видно всім з позначкою «на перевірці», поки притулок проходить перевірку.",
        viewPublic: "Відкрити сторінку тварини",
        stateChanged:
          "Картка змінилася в іншому вікні. Оновіть сторінку, щоб побачити поточну версію.",
      },
      errors: {
        conflict:
          "Хтось змінив цю картку після того, як ви її відкрили. Ваші останні зміни не збережено. Ось поточна версія – внесіть їх ще раз.",
        registryConfirmed: "Це підтверджено державним реєстром тварин, тут змінити не можна.",
        requiredOnceListed: "Картку вже публікували, тож опис не може бути порожнім.",
        notFound: "Цієї тварини немає у вашому списку: картку видалено або посилання неправильне.",
        loadFailed: "Картка не завантажилась. Перевірте зʼєднання і спробуйте ще раз.",
      },
      validation: {
        nameRequired: "Щоб зберегти чернетку, потрібне імʼя.",
        speciesRequired: "Виберіть, собака це чи кіт, щоб зберегти чернетку.",
        nameBrace: "В імені не може бути фігурних дужок.",
        /** «символів» is the form for 60 (pinned). */
        nameTooLong: "Імʼя довше за {max} символів.",
        /** «символів» is the form for 1,500 (pinned). */
        descriptionTooLong: "Опис довший за {max} символів.",
        /**
         * Pet card PR 5, builder's own draft - not his words, mirroring
         * `descriptionTooLong` exactly (same cap, `MEDICAL_NOTES_MAX_CHARACTERS
         * === ANIMAL_DESCRIPTION_MAX_CHARACTERS`), flagged in the PR for his
         * confirm-or-replace rather than held as `[COPY PENDING]` - a pending
         * `kabinet.*` string would turn production sign-in off entirely
         * (`copy-status.test.ts`'s gate), which a cosmetic validation message
         * doesn't warrant risking.
         */
        medicalNotesTooLong: "Текст про здоровʼя довший за {max} символів.",
        birthDateFuture: "Дата народження не може бути в майбутньому.",
        asOfFuture: "Дата «Станом на» не може бути в майбутньому.",
        /** «років» is the form for 30, `AGE_DATE_MAX_YEARS_BACK` (his note: "pin the plural for 30"). */
        dateTooOld: "Ця дата надто давня – понад {years} тому.",
      },
    },
    /** The kabinet as an app on a phone, and the row that offers it (owner-approved 2026-12-28). */
    install: {
      /** Under the icon: a phone cuts anything past about 12 characters. */
      appName: "Кабінет",
      /** The full name, through `titled()`. */
      appTitle: "Кабінет притулку",
      title: "Кабінет на екрані телефона",
      body: "Додайте іконку – і кабінет відкриватиметься одним дотиком.",
      action: "Додати іконку",
      notNow: "Не зараз",
      close: "Закрити",
      /** Firefox, Edge and the rest: the menus differ, so no exact button (owner, 2026-12-28). */
      menuHint:
        "Відкрийте меню браузера й виберіть «На Початковий екран», «Додати на головний екран» або схожий пункт.",
      /** Instagram, Facebook and Telegram's own browsers, in place of the title; no button. */
      openInBrowser: "Щоб додати іконку, відкрийте цю сторінку в браузері",
      /** iOS; the names in «» are iOS's own (Apple's Ukrainian iPhone guide). */
      iosSteps: {
        /** The share icon stands between the two parts. */
        share: {
          before: "Натисніть «Поширити»",
          after: ". Якщо її не видно, спершу натисніть «…».",
        },
        /** Chrome shows the icon without a caption; `icon` is what VoiceOver reads on it there. */
        chromeShare: {
          before: "Натисніть",
          icon: "Надіслати…",
          after: "біля адресного рядка.",
        },
        choose: "Прокрутіть список і виберіть «На Початковий екран».",
        add: "Натисніть «Додати».",
      },
    },
    /**
     * K2 · the animal list at `/kabinet/tvaryny` (`docs/k2-copy-sheet.md`):
     * Oleksii's final Ukrainian (`k2-copy-uk.md`, 2026-10-18), verbatim, U+02BC
     * as the apostrophe. His rules there, verbatim: "No «ми», no «адоптери», no
     * «реєстр», pronoun-free for the animal." Keys his answers reuse from
     * elsewhere (the draft line `animalForm.draft.notVisible`, a row publish's
     * `animalForm.publish.*`, the suspended and rejected lines
     * `verificationDecision.*Effect`, the dialog fields `profileEdit.pause.*`)
     * are read from their own homes, not copied here.
     *
     * - `captionCards` / `stale.countCards` are the three forms his `{cards}`
     *   takes (nominative for the header, accusative for the weekly email),
     *   picked by `pluralizeUk`.
     * - The card grid (owner-approved 2026-11-12): `statusMenu.*`, `more.*` and
     *   `stale.line.*`, whole phrases per plural form so the verb agrees.
     * - `stale.caption` and `empty.body` say people see the cards, so they show
     *   only while the shelter is verified (his answer 5); otherwise one line
     *   says why (`paused.hidden`, `notVisible.pending`, or R-UI's lines).
     * - `withdrawReason.adopted_elsewhere` is a label only: the dialog offers
     *   the other four codes (`KABINET_WITHDRAWAL_CODES`, his answer 10).
     * - The card's freshness actions (owner, 2026-11-13): `actions.editNamed` names
     *   the pencil, `confirm.doneNamed` is the confirm toast, named so a run of them
     *   says which animal each is about.
     */
    animalList: {
      pageTitle: "Тварини",
      title: "Тварини",
      /** Above the cards, for the shelter's own admins (owner's text, 2026-11-18). */
      confirmHint:
        "Підтверджуйте раз на кілька тижнів, що тварина ще шукає дім: люди бачать, коли картку оновили востаннє.",
      captionCards: {
        one: "{count} картка",
        few: "{count} картки",
        many: "{count} карток",
      },
      add: "Додати тварину",
      addShort: "Додати",
      sexNotStated: "стать не вказана",
      filter: {
        label: "Показати",
        all: "Усі",
        draft: "Чернетки",
        published: "Опубліковано",
        reserved: "Домовляються",
        adopted: "Удома",
        withdrawn: "Знято з показу",
        withCount: "{label} · {count}",
      },
      row: {
        adoptedSince: "Удома з {date}",
        /** An adopted card's «Уже вдома» switch (owner, 2026-11-30): where it stands, then the button. */
        showcaseOn: "На сторінці «Уже вдома»",
        showcaseOff: "Не показується на «Уже вдома»",
        showcaseShow: "Показати на «Уже вдома»",
        showcaseHide: "Приховати з «Уже вдома»",
        showcaseShowNamed: "Показати на «Уже вдома»: {name}",
        showcaseHideNamed: "Приховати з «Уже вдома»: {name}",
        withdrawnOn: "Знято з показу {date} · {reason}",
        more: "Ще",
      },
      /** The ordering note moved behind a «?» button; this is that button's accessible name. */
      orderInfoLabel: "Як впорядковано список",
      actions: {
        edit: "Редагувати",
        editNamed: "Редагувати картку: {name}",
        restore: "Повернути в чернетки",
        deleteDraft: "Видалити чернетку",
      },
      /**
       * The status chip as a menu button. `label` is its accessible name (the visible status, then
       * what it does); the items «…» open a dialog first. Release and reserve read as the status
       * they lead to (`listingStatus.*`). `{name}` is the animal's name as stored, never inflected.
       */
      statusMenu: {
        label: "Статус: {status}. Змінити статус {name}",
        adopt: "Уже вдома…",
        withdraw: "Зняти з показу…",
      },
      /** The card's ⋯: the public page and its link, or a draft's delete. */
      more: {
        label: "Інші дії: {name}",
        openOnSite: "Відкрити на сайті",
        copyLink: "Копіювати посилання",
      },
      confirm: {
        stillLooking: "Ще шукає",
        stillArranging: "Ще домовляються",
        doneNamed: "{name}: підтверджено сьогодні.",
        undone: "Скасовано: на картці знову попередня дата.",
        undoExpired:
          "Скасувати вже не можна: час минув або картку змінено. На картці – сьогоднішня дата.",
        failed:
          "Не підтверджено: дата на картці не змінилася. Перевірте зʼєднання і спробуйте ще раз.",
      },
      adoptDialog: {
        title: "{name} уже вдома?",
        body: "Картка зникне з пошуку, і повернути її туди буде не можна.",
        confirm: "Так, удома",
        showcaseLabel: "Показати на сторінці «Уже вдома»",
        showcaseHint:
          "На сторінці будуть фото, імʼя, назва притулку, місто й місяць, коли тварина поїхала додому. Сторінка самої тварини ще 90 днів показуватиме, що вона вдома. Даних родини там немає. Приховати можна будь-коли.",
      },
      withdrawDialog: {
        title: "Зняти з показу: {name}?",
        body: "Ті, хто шукає тварину, більше не бачитимуть картку, а її сторінка повідомлятиме, що тварини там уже немає. У вашому списку картка лишиться, її можна повернути в чернетки. Якщо опублікувати її знову, дата й час очікування почнуться з того дня.",
        adoptedHint: "Якщо тварина знайшла дім, позначте краще «Уже вдома».",
        confirm: "Зняти з показу",
      },
      withdrawReason: {
        adopted_elsewhere: "дім знайдено іншим шляхом",
        transferred: "переведено до іншого притулку",
        deceased: "тварини не стало",
        listing_error: "додано помилково",
        other: "інша причина",
      },
      moved: {
        reserved: "{name}: почали домовлятися.",
        released: "{name}: знову шукає дім.",
        adopted: "{name}: уже вдома.",
        withdrawn: "{name}: знято з показу.",
        restored: "{name}: повернуто в чернетки.",
        showcaseShown: "{name}: показано на «Уже вдома».",
        showcaseHidden: "{name}: приховано з «Уже вдома».",
      },
      deleteDialog: {
        title: "Видалити чернетку «{name}»?",
        body: "Вона назавжди зникне з вашого списку.",
        photosStay:
          "Файли фото не видаляються одразу – якщо їх треба прибрати зовсім, напишіть мені.",
        confirm: "Видалити",
      },
      deleted: "Чернетку «{name}» видалено.",
      stale: {
        line: {
          one: "{count} картка давно не оновлювалась",
          few: "{count} картки давно не оновлювались",
          many: "{count} карток давно не оновлювались",
        },
        countCards: {
          one: "{count} картку",
          few: "{count} картки",
          many: "{count} карток",
        },
        caption:
          "Ті, хто шукає тварину, бачать на них давню дату. Якщо нічого не змінилося, достатньо натиснути «Ще шукає» чи «Ще домовляються».",
        showAll: "Показати всі",
      },
      paused: {
        hidden:
          "Поки прийом звернень на паузі, ваших тварин немає в галереї та пошуку. Сторінки тварин і притулку відкриваються за прямим посиланням – там видно, що прийом звернень на паузі.",
      },
      notVisible: {
        pending: "Опубліковані картки зʼявляться в галереї, щойно притулок пройде перевірку.",
      },
      orderNote:
        "У галереї картки впорядковані за датою: відвідувач сам обирає, спочатку найсвіжіші чи ті, хто чекає найдовше (серед карток, оновлених за останні 30 днів). Змінити порядок або підняти картку тут не можна.",
      empty: {
        title: "Тут поки немає тварин.",
        body: "Додайте першу. Ті, хто шукає тварину, побачать картку після публікації.",
        add: "Додати першу тварину",
        caption: "Щоб зберегти чернетку, потрібні імʼя та вид – решту можна дописати пізніше.",
      },
      loading: "Завантаження",
      loadMore: "Показати ще",
      filterEmpty: "У цій групі поки немає карток.",
      loadFailed: "Список не завантажився. Перевірте зʼєднання і спробуйте ще раз.",
      errors: {
        rateLimited: "Забагато дій за короткий час. Зачекайте хвилину й спробуйте ще раз.",
        actionFailed: "Не вдалося. Перевірте зʼєднання і спробуйте ще раз.",
      },
    },
    /**
     * The kabinet's section nav (N2, kabinet redesign Phase 2 PR 1):
     * «Тварини» · «Притулок» (`profile.title`, renamed from
     * «Профіль притулку»). Owner-approved copy, 2026-10-28.
     */
    nav: {
      label: "Розділи кабінету",
      animals: "Тварини",
    },
    /**
     * `WAS_PUBLISHED`, the one answer for both causes (K-Q9). His Q2: the first
     * clause kept, «лише зняти з показу» dropped. Nothing in it may vary with
     * whether anyone swiped or asked about the animal (commitment #2).
     */
    deleteDraft: {
      refused: {
        wasPublished:
          "Цю картку вже публікували, тож видалити її не можна. Вона лишається у вашому списку як чернетка, і ті, хто шукає тварину, її не бачать.",
      },
    },
    /** S5 · support mode (N16): the operator's read-only view of this page. */
    support: {
      /**
       * Renamed per Oleksii's answer 3 (2026-10-14), in place of changing the
       * /prytulkam A3 sentence. EM-Q2 (Oleksii, 2026-10-14, verbatim: "the
       * banner addresses the operator; no name hard-coded"): the banner is on
       * the operator's own screen, so it speaks to them. Final as his draft
       * stood (2026-10-14). `{shelter}` is the shelter's name, filled by
       * `SupportBanner`.
       */
      title:
        "Ви переглядаєте кабінет притулку «{shelter}» – лише перегляд, змінити нічого не можна.",
      /**
       * Row 70, final (2026-10-14). It deliberately leaves out `{shelter}`: the
       * title already names the shelter and says read-only. Oleksii's note,
       * verbatim: "70: deliberately short. Row 69 already names the shelter
       * and says read-only; no person's name."
       */
      body: "Так кабінет бачить адміністратор притулку.",
      exit: "Вийти з режиму перегляду",
      exitFailed: "Не вдалося вийти з режиму перегляду. Спробуйте ще раз.",
      viewingAs: "як адміністратор притулку",
      signOutDisabled: "Вихід вимкнено",
    },
    /**
     * The two kabinet emails (`docs/h2-invite-copy-sheet.md` E1/E2), Oleksii's
     * final Ukrainian (2026-10-14). The invite email is a personal note in his
     * «я» voice (IN-E14), signed `{operator}` on its last line (`notYou`):
     * the display name, nominative, from the same config as the history
     * actor. The sign-in email took the same personal shape on 2026-10-14
     * (his delivery test 2: the invite reached Gmail's Primary tab, the short
     * impersonal sign-in email Promotions): «Добрий день.» opens it and the
     * same `{operator}` signs its `notYou`. The plural nouns in `signIn.expiry` («хвилин», 15) and
     * `invite.expiry` («години», 72) are typed for those exact values;
     * `copy-plural-pins.test.ts` fails if a TTL changes under them. `action`
     * is the link's label in the HTML part: a label, never the URL itself
     * (IN-E8: link text naming one domain over an href naming another is a
     * phishing signal). Values in `{braces}` are filled by the builder.
     * `invite.what` is his PR 6 text (pr6-copy-uk.md §1.4): what a shelter
     * changes itself once its writes are open, and what still goes through
     * him. `invite.intro`'s «у реєстрі» is #123's to change (CB-B2), not
     * PR 6's.
     */
    email: {
      /**
       * Self-registration emails (A4, approved; `applicationApproved.pending` is his R5 text, 2026-11-19).
       * Subjects are filled with applicant text, so the sender strips CR, LF and control characters.
       */
      applicationConfirm: {
        subject: "Підтвердіть email для {site}",
        body: "Вітаю. Ви зареєстрували притулок «{name}» на {site}. Підтвердіть email, щоб я міг перевірити й схвалити притулок:",
        action: "Підтвердити email",
        notYou: "Якщо це були не ви, натисніть «Це не я», і я видалю заявку.",
        notYouAction: "Це не я",
        signature: "{operator}, {site}",
      },
      applicationApproved: {
        subject: "Притулок «{name}» схвалено",
        body: "Я перевірив ваш притулок – усе гаразд. Тепер можна публікувати тварин:",
        action: "Відкрити кабінет",
        pending:
          "Поки біля назви притулку стоїть позначка «На перевірці». Якщо для повної перевірки мені забракне інформації з відкритих джерел, я напишу вам.",
      },
      applicationRejected: {
        subject: "Заявка притулку «{name}»",
        body: "Дякую за заявку. Зараз я не можу її схвалити. Причина: {reason}.",
        contact:
          "Якщо це помилка або хочете щось уточнити, напишіть мені на {email} або в Telegram {telegram}.",
        retention: "Дані заявки я видалю через 30 днів.",
      },
      /** Operator only, plain. */
      operatorNewApplication: {
        subject: "Нова заявка: {name}, {city}",
        action: "Відкрити заявки",
      },
      /**
       * Operator only: the day's confirmation emails reached the cap (owner's wording, approved
       * 2026-11-18). `{count}` is the cap; the button opens S1, the operator's «Заявки».
       */
      registrationCapHit: {
        subject: "Ліміт листів реєстрації на сьогодні вичерпано",
        body: "Сьогодні надіслано {count} листів реєстрації та повторного підтвердження – це ліміт на добу. До кінця доби нові реєстрації бачать повідомлення «Зараз забагато заявок». Перевір «Заявки» на ознаки зловживання: багато заявок з однаковими назвами, посиланнями чи доменами пошти.",
        action: "Відкрити «Заявки»",
      },
      /** Operator only: the day's notification mails reached 80% of their cap. Approved with #551. */
      notificationCapWarning: {
        subject: "Листи-сповіщення: використано 80% добового ліміту",
        body: "Сьогодні вже надіслано {count} із {cap} листів-сповіщень (події в кабінетах, нагадування, повторні спроби). Після {cap} нові сповіщення до кінця доби не надсилаються. Якщо це не схоже на звичайний день, перевір, чи не зациклилась якась розсилка.",
      },
      signIn: {
        subject: "Посилання для входу до кабінету притулку",
        intro: "Добрий день. На цю адресу запитали посилання для входу до кабінету притулку.",
        action: "Відкрити сторінку входу",
        expiry: "Посилання спрацює один раз і діє {minutes}.",
        notYou:
          "Якщо ви цього не запитували, просто проігноруйте лист: без посилання нічого не відбудеться.\n{operator}",
      },
      invite: {
        subject: "Ваш доступ до кабінету притулку",
        intro:
          "Добрий день. Відкриваю для цієї адреси доступ до кабінету притулку «{shelter}» на сайті {site}.",
        /**
         * Q-C (Oleksii, 2026-10-19): the invite's second sentence depends on the
         * shelter's verification status at send time. `what` for a verified or
         * paused shelter; `whatBeforeVerification` for pending, under review,
         * suspended and rejected (PC-T10), which includes the first invite, sent
         * at create. The rest of the paragraph is
         * the same in both.
         */
        what: "У кабінеті ви бачите дані притулку – і те, що бачать люди, і дані з перевірки. Контакти, текст «Про притулок» і картки тварин ви змінюєте самі, і зміни зʼявляються одразу після збереження. Посилання на збір запрацює, щойно я його перевірю. Щоб змінити дані з перевірки, напишіть мені.",
        whatBeforeVerification:
          "У кабінеті ви бачите дані притулку – і те, що бачать люди, і дані з перевірки. Контакти, текст «Про притулок» і картки тварин ви змінюєте самі. Ті, хто шукає тварину, побачать їх, щойно притулок пройде перевірку або я дозволю показ із позначкою «на перевірці». Посилання на збір зʼявиться, коли я його перевірю і притулок пройде перевірку. Щоб змінити дані з перевірки, напишіть мені.",
        action: "Створити пароль",
        expiry: "Запрошення діє {hours}. Якщо не встигнете – я надішлю нове.",
        /**
         * PW-2 (Oleksii, 2026-10-20, Q2, verbatim): the link sets a password, so whoever holds it
         * can; the paragraph says so, and not to forward it. Signed `{operator}` as before.
         */
        notYou:
          "Якщо ви не чекали цього листа, просто проігноруйте його і нікому не пересилайте: це посилання один раз дає змогу створити пароль для цієї адреси, поки запрошення діє.\n{operator}",
      },
      /**
       * F1, the reset link (`docs/shelter-passwords-copy-uk.md`, his Ukrainian, 2026-10-19,
       * verbatim), sent only to a shelter admin's address. `{minutes}` is the link's lifetime,
       * 60; «хв.» needs no plural. `action` is the link's label in the HTML part (IN-E8). Signed
       * `{operator}` like the other emails.
       */
      reset: {
        subject: "Новий пароль до кабінету притулку",
        intro: "Надійшов запит на новий пароль до кабінету притулку для цієї адреси.",
        action: "Створити новий пароль",
        expiry: "Посилання спрацює один раз і діє {minutes} хв.",
        notYou:
          "Якщо запит надіслали не ви, просто не зважайте на цей лист: пароль залишиться тим самим.\n{operator}",
      },
      /**
       * To the old address after the login address changed (owner-approved, 2026-11-25): the new one
       * masked. Then `passwordChanged.notYou`, reused.
       */
      loginEmailChanged: {
        subject: "Кабінет притулку: пошту для входу змінено",
        preheader: "Адресу для входу змінено",
        body: "Адресу для входу в кабінет «{shelterName}» змінено на {maskedEmail}.",
      },
      /**
       * F2, the notice after a reset and after a change (his §9 answer 4, verbatim: "Yes:
       * «пароль змінено» after a change too."), his Ukrainian, verbatim. No link. `{contact}` is
       * the Reply-To address (`EMAIL_REPLY_TO`), filled from config.
       */
      passwordChanged: {
        subject: "Кабінет притулку: пароль змінено",
        body: "Пароль до кабінету притулку для цієї адреси щойно змінено. На інших пристроях виконано вихід.",
        notYou: "Якщо це не ви – напишіть мені: {contact}\n{operator}",
      },
      /**
       * Notification emails (items 4 and 5, owner-approved copy table, 2026-11-10). The operator's
       * (O1, O2, O3, O4) have no greeting and no signature: he reads them about his own queue.
       * The shelter's four (S1-S4) open «Добрий день.» and are signed `{operator}`. `{shelter}` is
       * the display name, `{host}` the donation link's host, `{date}` a Kyiv date.
       * `reportReceived` and `reportKinds` wait for the reports handler (O3 is not wired yet).
       */
      reviewRequested: {
        subject: "Повторна перевірка: {shelter}",
        body: "Притулок {shelter} просить перевірити його ще раз.",
        action: "Відкрити притулок",
      },
      donationProposed: {
        subject: "Нове посилання на збір: {shelter}",
        body: "Притулок {shelter} запропонував посилання на збір: {host}. Воно чекає на перевірку.",
        action: "Перевірити посилання",
      },
      reportReceived: {
        subject: "Повідомлення про картку: {animal}",
        body: "Про картку «{animal}» притулку {shelter} повідомили: {kind}.",
        action: "Відкрити притулок",
      },
      reportKinds: {
        outdated: "інформація застаріла",
        photo: "проблема з фото",
        scam: "схоже на шахрайство",
        wrongInfo: "помилка в картці",
        other: "інше",
      },
      earlyListingEnding: {
        subject: "Показ до перевірки закінчується: {shelter}",
        body: "Показ карток притулку {shelter} до завершення перевірки закінчиться {date}. Після цього картки побачать, лише коли притулок пройде перевірку.",
        extendable: "Подовжити показ можна ще один раз.",
        action: "Відкрити притулок",
      },
      approved: {
        subject: "Притулок пройшов перевірку",
        body: "Добрий день. Притулок «{shelter}» пройшов перевірку. Тепер опубліковані картки видно всім, хто шукає тварину.",
        action: "Відкрити кабінет",
        help: "Якщо щось незрозуміло – просто дайте відповідь на цей лист.\n{operator}",
      },
      earlyListingAllowed: {
        subject: "Картки притулку вже видно",
        body: "Добрий день. Картки притулку «{shelter}» тепер видно всім, хто шукає тварину, з позначкою «на перевірці». Показ діє до {date}, а перевірка тим часом триває.",
        action: "Відкрити список тварин",
        help: "Якщо щось незрозуміло – просто дайте відповідь на цей лист.\n{operator}",
      },
      donationApproved: {
        subject: "Посилання на збір перевірено",
        body: "Добрий день. Посилання на збір {host} перевірено.",
        shownNow: "Люди бачать його на сторінці притулку.",
        notYet: "Люди побачать його, щойно притулок пройде перевірку.",
        action: "Відкрити сторінку притулку",
        help: "Якщо щось незрозуміло – просто дайте відповідь на цей лист.\n{operator}",
      },
      /**
       * F1, the weekly «непідтверджені картки» mail (items 4 and 5, owner-approved copy table,
       * 2026-11-10; the last sentence's «дайте відповідь» follows #483). `{cards}` is
       * `animalList.stale.countCards`, `{days}` a `units.days` phrase.
       */
      freshnessReminder: {
        subject: {
          one: "{count} картка чекає на підтвердження",
          few: "{count} картки чекають на підтвердження",
          many: "{count} карток чекають на підтвердження",
        },
        body: "Добрий день. {cards} притулку «{shelter}» ви не підтверджували щонайменше {days}. Ті, хто шукає тварину, бачать на картці, коли її востаннє підтверджували. Якщо нічого не змінилося, достатньо натиснути «Ще шукає» чи «Ще домовляються», а якщо тварина вже вдома – «Уже вдома».",
        action: "Відкрити список тварин",
        frequency: "Такий лист приходить щопонеділка, поки є непідтверджені картки.",
        /** The owner's wording (2026-11-11): only the operator can switch the mail off, so the mail says how to ask. */
        stop: "Щоб не отримувати ці листи, дайте відповідь на цей лист.\n{operator}",
      },
      donationRejected: {
        subject: "Посилання на збір не підтверджено",
        body: "Добрий день. Запропоноване посилання на збір {host} не підтверджено. Поточне посилання, якщо воно є, лишається без змін.",
        action: "Відкрити сторінку притулку",
        help: "Якщо незрозуміло чому – просто дайте відповідь на цей лист.\n{operator}",
      },
    },
    /**
     * Under the sign-in card's «check your email» (IN-E7's resolution): the
     * same card for every address, so the fallback names a person to write
     * to instead of saying which addresses failed. `{contact}` is filled by
     * the page from config, never typed here. Rendered on the K1 card in this
     * PR (IN-T9).
     */
    signInCard: {
      notArrived: "Якщо лист не прийшов за кілька хвилин, напишіть мені на {contact}.",
    },
    /**
     * The invitation link's page (`/kabinet/vkhid?zaproshennia=<token>`) when the link can't be
     * used: unknown, expired, used or withdrawn all read the same (PW-2 Q1). His strings from
     * `docs/h2-invite-copy-sheet.md` L; the form itself is `setPassword` (PW-2). `pageTitle` is the
     * page's `<title>` in every state. The magic-link landing's own strings (`ready`, `send`,
     * `sent`, `title`, `alreadyAccepted`, `rateLimited`) went with it (his copy sheet, B:
     * "removed when PW-2 ships").
     */
    inviteLanding: {
      pageTitle: "Запрошення до кабінету",
      /** Heading of the one page every link that can't be used gets (PW-2 Q1). */
      unusableTitle: "Цим запрошенням не можна скористатися",
      /**
       * His 2026-10-21 revision (PW-2 review, Q2 (b)): one text for every broken link, whether
       * the password was already set with it or not (`docs/h2-invite-copy-sheet.md` L).
       */
      expired:
        "Посилання вже не діє. Якщо пароль уже створено – увійдіть. Якщо ні – напишіть мені, і я надішлю нове запрошення.",
      signIn: "Перейти до входу",
    },
    /**
     * What the operator's side shows after an invite (IN-E13). The sending
     * address is `{sender}`, filled from config (the From address), never
     * typed here: the name is not final. Oleksii's final text (2026-10-14) is
     * a reminder to the operator, impersonal, with no gendered past.
     */
    registry: {
      inviteSent: {
        tellPersonally:
          "Повідомте притулок особисто: запрошення надіслано з {sender}. Якщо листа не видно – хай перевірить вкладку «Промоакції».",
      },
    },
    /**
     * The page an emailed sign-in link opens (IN-Q11): one button, and only
     * its POST signs in, so a mail scanner opening the link burns nothing.
     * Keys and English sense: `docs/h2-invite-copy-sheet.md` P.
     */
    confirm: {
      title: "Вхід до кабінету притулку",
      intro: "Натисніть кнопку, щоб завершити вхід.",
      submit: "Увійти",
      invalid: "Це посилання вже використане або втратило силу.",
      requestNew: "Отримати нове посилання",
      /**
       * IN-Q12: signed in, but the invitation's accept failed. Shown on the
       * «Увійти» response and on `/kabinet`; the person stays signed in.
       */
      joinFailed:
        "Доступ до притулку ще не додано. Натисніть «Спробувати ще раз». Якщо не вийде, сайт спробує знову, коли ви наступного разу ввійдете.",
      /**
       * The failure answer's heading, on the «Увійти» response and on
       * `/kabinet`'s `JoinFailedCard` (IN-T12 item 7, Oleksii 2026-10-14:
       * "reuse K1's card (approved), with its own heading key"). Final as his
       * draft stood (2026-10-14).
       */
      joinFailedTitle: "Ви увійшли, але приєднати вас до притулку не вдалося",
      joinRetry: "Спробувати ще раз",
      /**
       * The over-limit card (IN-T15, Oleksii: "the over-limit card ships
       * before production sign-in is turned on"): «Увійти» refused by the
       * kabinet's per-IP limit (300 a minute, `hooks.before`) before Better
       * Auth read the token, so the link is still good and the card offers
       * the same button again. Oleksii's text, 2026-10-15 (inbox WI-Q3), with
       * «Увійти» in «» since CB-Q1 (2026-10-17),
       * shipped after both of its claims were checked: the per-IP window is
       * 60 s, so «хвилину» holds, and a refused press never reaches the
       * token, so «Посилання ще дійсне» holds until the 15-minute expiry
       * (`auth.test.ts`, "a press refused at t goes through … 60 s later").
       * A longer window would make «хвилину» false: then it reads «трохи».
       */
      rateLimited:
        "Забагато спроб входу за короткий час. Посилання ще дійсне – зачекайте хвилину й знову натисніть «Увійти».",
    },
    /**
     * History lines (IN-Q14). Only `admin_joined` has a key so far; no
     * history renderer exists yet. Ukrainian past tense is gendered, so the
     * line avoids «приєднався/приєдналася» (final, 2026-10-14). Keys:
     * `docs/h2-invite-copy-sheet.md` H.
     */
    history: {
      adminJoined: "{email} отримує доступ до кабінету",
      /** The address was erased (GDPR), so it cannot be the subject of the sentence. */
      adminJoinedErased: "Доступ до кабінету відкрито: адреса видалена",
      /** `premises_changed` to foster homes, operator and shelter views (owner-approved, 2026-11-24). */
      premisesFosterHomes: "Позначено: тварини на перетримках, без приміщення",
      /** Operator and shelter views alike; no address and no reason (owner-approved, 2026-11-25). */
      loginEmailChanged: "Змінено пошту для входу",
    },
    /**
     * R-UI · the operator's own screens (`docs/r-ui-copy-sheet.md`, keys and
     * English sense; `docs/r-ui-plan.md`, the screens). Every string is
     * Oleksii's final Ukrainian (`rui-copy-uk.md`, 2026-10-17), applied
     * verbatim for all three R-UI PRs at once, U+02BC as the apostrophe. His
     * answer 1, verbatim: "Copy gate: no exemption. Copy for all three PRs is
     * final in D:\opika-worktrees\rui-copy-uk.md." These screens address the
     * operator as «ви»; history lines are impersonal, the actor shown apart
     * («{line} · {actor}»).
     *
     * Two strings were checked against the code at his request ("verify
     * blocked.unknown.provider_suppresses and create.descriptionHint against
     * code; if my wording is wrong, use the true wording and log it"), found
     * untrue as drafted, and replaced by his round-2 answer 5; each says why
     * at its key. Reused, no key here:
     * `profile.donationTitle`, `profile.addressNote`, `profile.legalName`,
     * `profile.edrpou`, `profile.contactPerson`, `profileEdit.state.retry`.
     */
    operator: {
      /** The kind's read-only label on the application card and S4 (owner, 2026-12-22). */
      organisationKind: "Тип організації",
      shell: {
        role: "адміністратор сайту",
        nav: {
          shelters: "Притулки",
          newShelter: "Новий притулок",
        },
        pageTitle: {
          list: "Притулки",
          create: "Новий притулок",
          shelter: "{name}",
        },
      },
      list: {
        title: "Притулки",
        total: "Усього: {count}",
        create: "Новий притулок",
        createShort: "Новий",
        search: "Пошук за назвою",
        orderNote: "Спочатку ті, що чекають на ваше рішення.",
        filterAll: "Усі · {count}",
        filterStatus: "{status} · {count}",
        admins: "Адміністраторів: {count}",
        adminsInvited: "Запрошено: {count}",
        noAdmins: "Немає ні адміністраторів, ні запрошень",
        donationPending: "Посилання на збір чекає на рішення",
        open: "Відкрити",
        empty: "Притулків ще немає. Перший можна додати через «Новий притулок».",
        noMatch: "Нічого не знайдено. Змініть пошук або фільтр.",
        loadMore: "Показати ще",
        loadFailed: "Список не завантажився.",
      },
      shelter: {
        back: "← Притулки",
        meta: "{city} · {admins}",
        /** `{date}`, the day the current status began (Kyiv), not a day count: no plural, no drift. */
        timeInState: "з {date}",
        legalNote:
          "Ці поля притулок бачить лише для читання. Зміна юридичної особи чи ЄДРПОУ не змінює статус автоматично – рішення за вами.",
        descriptionTitle: "Про притулок",
        /** Opens the edit form of «Юридичні дані» or «Адреса приміщення» (owner, 2026-11-10). */
        edit: "Змінити",
        /** The same form, on a block that is still empty. */
        add: "Додати",
      },
      donation: {
        live: "Чинне посилання",
        none: "Посилання немає",
        proposed: "Притулок запропонував {host} {date}. Чекає на ваше рішення.",
        approve: "Схвалити",
        /** Beside «Схвалити»: the account holder is no longer verification evidence (owner, 2026-11-10). */
        approveHint: "Перевірте, що власник рахунку збігається з організацією",
        /** The same hint for an unregistered initiative, which has no organisation (owner, 2026-11-11). */
        approveHintInitiative: "Перевірте, що власник рахунку – контактна особа ініціативи",
        /** «Схвалити» waits for a recorded legal name, here and in the queue (owner-approved, 2026-12-23). */
        legalNameMissing: "Спершу запишіть юридичну назву в картці притулку.",
        /** The same for an initiative, whose holder is its contact person (owner-approved, 2026-12-23). */
        contactPersonMissing: "Спершу запишіть контактну особу в картці притулку.",
        reject: "Відхилити",
        approved: "Посилання схвалено.",
        rejected: "Посилання відхилено.",
        conflict: "Пропозиція змінилася, поки сторінка була відкрита. Тут – поточна.",
        remove: "Прибрати посилання…",
        removed: "Посилання прибрано.",
        removeConflict: "Посилання змінилося, поки сторінка була відкрита. Тут – поточне.",
        /** A pending link that came from a suspension, not from the shelter. */
        afterSuspension: "Було чинним до призупинення. Схваліть одним кліком після відновлення.",
        /** Instead of «Схвалити», for a proposal a new one could not be (`DonationUrlProblem`). */
        cannotApprove: {
          userinfo: "Схвалити не можна: у посиланні є імʼя чи пароль перед адресою сайту.",
          idn: "Схвалити не можна: в адресі сайту є кириличні літери або «xn--».",
          checkout_session:
            "Схвалити не можна: це одноразова сторінка оплати LiqPay, вона перестане працювати.",
          /** The shelter's approved sentence (option B, 2026-11-24); no operator variant was asked. */
          ip_host: "Вкажіть звичайне посилання з назвою сайту – без IP-адреси й номера порту.",
          port: "Вкажіть звичайне посилання з назвою сайту – без IP-адреси й номера порту.",
        },
        removeDialog: {
          title: "Прибрати посилання на збір «{shelter}»?",
          body: "Посилання одразу зникне зі сторінок. Притулок побачить причину у своєму кабінеті й зможе запропонувати нове. Пропозиція, що чекає, теж зникне.",
          shelterSeesNote: "Цей текст побачить притулок.",
          confirm: "Прибрати",
        },
      },
      admins: {
        title: "Адміністратори",
        joined: "Має доступ",
        invitedUntil: "Запрошено · посилання діє до {date}",
        invitedExpired: "Запрошено · посилання вже не діє",
        none: "Адміністраторів немає",
        remove: "Прибрати",
        removeConfirm: {
          title: "Закрити доступ для {name}?",
          body: "Користувач більше не зможе входити в кабінет. Доступ закриється одразу, усі сеанси завершаться.",
        },
        inviteAnother: "Запросити ще одного",
        /** The invite button while the shelter has no admin and no invitation (N7). */
        inviteFirst: "Запросити адміністратора",
        resend: "Надіслати ще раз",
        gone: "Цей доступ уже закрито.",
      },
      evidence: {
        title: "Докази для перевірки",
        empty: "Доказів поки немає.",
        kind: {
          edrpou_registration: "Реєстрація · ЄДРПОУ",
          bank_account_holder: "Власник банківського рахунку",
          reference_contact: "Рекомендація",
          site_visit: "Відеодзвінок",
          /** Owner-approved 2026-11-19, as is every open-sources string below. */
          open_sources_review: "Відкриті джерела",
          public_link: "Сайт або сторінка в соцмережі",
          /** Owner-approved 2026-11-24, as is every `ongoingWork` string below. */
          ongoing_work_record: "Документи постійної роботи",
          supporting_document: "Документ",
        },
        ongoingWork: {
          documentKind: {
            vet_receipt: "Чек ветклініки",
            food_purchase: "Купівля корму",
            transport: "Перевезення",
            other: "Інше",
          },
          month: "Місяць",
          /** A clinic or a shop, never a person. */
          issuer: "Хто видав: клініка, магазин",
          notes: "Нотатки",
          hint: "Щонайменше два документи з різних місяців. Самі документи на сайті не зберігаються – лише місяць і хто видав.",
          monthsError: "Потрібні документи щонайменше з двох різних місяців.",
        },
        added: "додано {date}",
        field: {
          registeredName: "Назва в ЄДР",
          holderName: "Власник рахунку",
          who: "Хто",
          channel: "Як звʼязатися",
          relationship: "Ким доводиться притулку",
          visitedOn: "Дата дзвінка",
          notes: "Нотатка",
          label: "Підпис",
          registeredAddress: "Адреса в ЄДР",
          pages: "Переглянуті сторінки",
          reviews: "Відгуки",
          reviewsOptional: "Відгуки · необовʼязково",
          checkedOn: "Дата перевірки",
        },
        relationship: {
          veterinary_clinic: "Ветклініка",
          local_authority: "Місцева влада",
          partner_organisation: "Партнерська організація",
          other: "Інше",
        },
        noDocument: "Документ не додано – для цього типу доказу це дозволено.",
        gaps: "Для схвалення бракує: {kind} – {provided} з {minimum}.",
        gapItem: "{kind} – {provided} з {minimum}",
        missingData: {
          /** Owner-approved 2026-11-24: «Юридичні дані» meant "no form picked yet". */
          legal_entity: "Для схвалення оберіть форму: організація чи ініціатива.",
          exact_address: "Для схвалення бракує адреси приміщення.",
          premises:
            "Для схвалення вкажіть адресу приміщення або позначте, що тварини на перетримках.",
        },
        add: "+ Додати доказ",
        remove: "Прибрати",
        typePicker: "Тип доказу",
        siteVisitDateHint: "Дата дзвінка не може бути в майбутньому.",
        checkedOnHint: "Дата перевірки не може бути в майбутньому.",
        /** «10» is `OPEN_SOURCES_MAX_PAGES` (`copy-plural-pins.test.ts`). */
        pagesHint: "Одне посилання в рядку, з https://. Щонайбільше 10.",
        reviewsHint: "Де читали відгуки і що в них.",
        openSourcesNotesHint:
          "Що перевірили і що збіглося з ЄДР: назва, адреса, як давно ведуться сторінки.",
        videoCallNotesHint:
          "Що показали під час дзвінка: приміщення, тварин, людей. Якщо дзвінок був телефонний – додайте, яке відео надіслали.",
        addTitle: "Додати докази",
        addIntro:
          "Нові докази додаються до наявних. Статус не змінюється. В історії цей запис бачите лише ви: сам притулок його не бачить.",
        addNeeded: "Додайте хоча б один доказ.",
        addSubmit: "Додати",
        addDone: "Докази додано.",
        addNothingNew: "Ці докази вже є.",
        notEditable: "Докази можна додати, лише поки рішення не ухвалено.",
        limit: "У заявці може бути щонайбільше 30 доказів, за раз – до 10.",
      },
      blocked: {
        title: "Адреси, на які поштовий сервіс не доставляє листи",
        none: "Перевірено: жодна адреса цього притулку не заблокована.",
        line: "{email} – {reason}",
        incomplete: "Список заблокованих адрес вдалося отримати лише частково.",
        unknown: {
          provider_error: "Поштовий сервіс відповів помилкою.",
          timed_out: "Поштовий сервіс не відповів вчасно.",
          unsupported_provider: "Цей поштовий сервіс не дає перевірити блокування.",
          /**
           * His round-2 replacement (answer 5), verbatim. His first draft
           * («Поштовий сервіс не показує список заблокованих адрес.») said the
           * provider shows no list. What the code means (`email-provider.ts`,
           * `BlockedStatus`): Resend keeps its own suppression list, and this
           * site doesn't read it (follow-up EM-F1). This wording says exactly
           * that.
           */
          provider_suppresses:
            "Поштовий сервіс має власний список заблокованих адрес; сайт його не перевіряє.",
        },
        asOf: "Станом на {time}",
        manualUnblock: "Розблокувати адресу можна лише в кабінеті поштового сервісу, не тут.",
      },
      history: {
        title: "Історія",
        note: "Зміни статусу, даних, адміністраторів, збору коштів і тварин. Підтвердження «Ще шукає» і «Ще домовляються» тут не записуються.",
        empty: "Записів ще немає.",
        more: "Показати ще",
        actor: {
          you: "ви",
          formerAdmin: "колишній адміністратор",
          operator: "адміністратор сайту",
        },
        shelter_created: "Притулок створено",
        shelter_registered: "Притулок зареєстровано",
        /** The shelter's own city change (owner-approved, 2026-11-18); city names, nominative. */
        city_changed: "Місто змінено: {from} – {to}",
        /** Operator only (owner, 2026-11-18): «Це не я» clicked after approval. */
        notMeAfterApproval:
          "Після схвалення в листі натиснули «Це не я». Можливо, адресу вказали без відома власника.",
        shelter_created_script: "Притулок додано з файлу",
        verification: {
          start_review: "Взято на розгляд",
          accept_application: "Заявку схвалено",
          approve: "Схвалено → «Перевірено»",
          reject: "Відхилено: {code}. {note}",
          suspend: "Призупинено: {code}. {note}",
          reinstate: "Відновлено → «{status}»",
          resubmit: "Повернуто на перевірку",
          pause: "Прийом звернень призупинено",
          /** `{reason}` the pause reason label; `other` keeps the plain line. */
          pause_reason: "Прийом звернень призупинено: {reason}",
          resume: "Паузу знято",
        },
        admin_invited: "Надіслано запрошення: {name}, {email}",
        admin_invited_erased: "Надіслано запрошення: адреса видалена",
        addressErased: "адреса видалена",
        admin_invitation_resent: "Запрошення надіслано ще раз: {name}",
        admin_removed: "Доступ закрито: {name}",
        admin_removed_pending: "Запрошення скасовано: {name}",
        contact_changed: "Змінено контакти",
        freshness_sentence_changed: "Змінено речення на сторінці притулку",
        description_changed: "Змінено опис притулку",
        /** Owner-approved, 2026-12-22: the first choice, and a change (U+2192). */
        organisation_kind_set: "Вказано тип: {kind}",
        organisation_kind_changed: "Змінено тип: {from} → {to}",
        /**
         * Pet card PR 3b. Shipped as the builder's own draft (not
         * `[COPY PENDING]` - no `kabinet.*` string may be, since PR 6:
         * `copy-status.test.ts`), same pattern as the other `*_changed`
         * lines above it. Flagged for Oleksii's confirm-or-replace.
         */
        logo_changed: "Змінено логотип притулку",
        donation_proposed: "Запропоновано посилання на збір: {host}",
        donation_proposal_cancelled: "Пропозицію посилання скасовано",
        donation_approved: "Посилання на збір схвалено",
        donation_rejected: "Посилання на збір відхилено",
        /** `{host}` the link that went; `{code}` the reason's label; `{note}` the operator's text. */
        donation_removed: "Посилання на збір прибрано: {host}. {code}. {note}",
        donation_removed_pending: "Пропозицію, що чекала, скасовано разом із посиланням",
        donation_suspended_to_pending:
          "Посилання на збір {host} переведено на повторне схвалення: притулок призупинено",
        donation_suspended_recorded:
          "Чинне посилання {host} більше не показується: притулок призупинено. Новіша пропозиція лишається в очікуванні",
        verified_data_changed: {
          legal_entity: "Змінено юридичні дані",
          exact_address: "Змінено адресу приміщення",
        },
        /** The first value, where the shelter was created without it. */
        verified_data_added: {
          legal_entity: "Додано юридичні дані",
          exact_address: "Додано адресу приміщення",
        },
        animals_imported: "Додано тварин з файлу: {count}",
        animal_created: "Створено картку: {name}",
        animal_edited: "Змінено картку {name}: {fields}",
        animal_listing_changed: "{name}: «{from}» → «{to}»",
        animal_deleted: "Видалено чернетку: {name}",
        evidence_added: "Додано докази: {kinds}",
        early_listing_allowed: "Показ карток до завершення перевірки дозволено",
        early_listing_revoked: "Показ карток до завершення перевірки знято",
        early_listing_lapsed: "Строк показу карток до завершення перевірки минув",
        freshness_reminder_off: "Щотижневий лист про непідтверджені картки вимкнено",
        freshness_reminder_on: "Щотижневий лист про непідтверджені картки увімкнено",
      },
      create: {
        title: "Новий притулок",
        intro:
          "Тут ви вносите все про притулок: назву, адресу, юридичні дані й докази. Перший адміністратор отримає запрошення на пошту.",
        name: "Назва притулку",
        /**
         * His sentence, narrowed. R-UI 4 lets the operator rename a shelter
         * on S4, which made his second sentence («Після створення назву поки
         * змінити не можна - перевірте написання.») false; his answer 8,
         * verbatim: "Update create.nameHint when it ships." The false sentence
         * is deleted and nothing is added (a deletion needs no new copy); a
         * fuller hint, if he wants one, is his to write.
         */
        nameHint: "Як притулок називає себе.",
        description: "Про притулок · необовʼязково",
        /**
         * Owner-approved 2026-11 with the shelter description: the text shows on the
         * shelter page, so «показується» is true; the operator's own editor reuses it.
         */
        descriptionHint:
          "Цей текст показується на сторінці притулку. Не пишіть тут нічого приватного.",
        city: "Населений пункт",
        address: {
          line1: "Вулиця, будинок",
          line2: "Корпус, приміщення · необовʼязково",
          postalCode: "Індекс · необовʼязково",
        },
        legalTitle: "Юридичні дані",
        /** Under «Юридичні дані» and the address block: both are optional at create. */
        laterHint: "Можна заповнити пізніше. Без цього притулок не схвалити.",
        legalKind: {
          registered_ngo: "Громадська організація чи фонд",
          sole_proprietor: "ФОП",
          unregistered_initiative: "Ініціатива без реєстрації",
        },
        registeredAt: "Дата реєстрації",
        firstAdminTitle: "Перший адміністратор",
        firstAdminHint:
          "Отримає запрошення на пошту: за посиланням створить пароль і увійде. Інших адміністраторів можна запросити зі сторінки притулку.",
        adminName: "Імʼя",
        submit: "Створити й надіслати запрошення",
        submitShort: "Створити",
        cancel: "Скасувати",
        whatHappens: {
          title: "Що буде далі",
          step1: "Притулок зʼявиться у списку зі статусом «Очікує перевірки».",
          /** «72 години» is typed for INVITATION_TTL_MS; `copy-plural-pins.test.ts` pins it. */
          step2:
            "{name} отримає запрошення: посилання, щоб створити пароль, діє 72 години. Його можна надіслати ще раз.",
          step3:
            "Тварин притулку не буде в галереї, доки ви не схвалите перевірку або не дозволите показ до її завершення.",
        },
        created: "Притулок створено.",
        createdNoInvite:
          "Притулок створено, але без адміністратора. Запросіть його зі сторінки притулку.",
        inviteValidUntil: "Посилання діє до {date}, {time}.",
        resend: "Надіслати ще раз",
        openShelter: "Відкрити притулок",
        errors: {
          addressHasARole: {
            shelter_admin: "Ця адреса вже має доступ до іншого притулку.",
            operator: "Це адреса адміністратора сайту. Для притулку потрібна інша.",
            invited_elsewhere: "На цю адресу вже надіслано чинне запрошення до іншого притулку.",
          },
          siteVisitInFuture: "Дата дзвінка не може бути в майбутньому.",
          /** Owner-approved 2026-11-19 (open sources). */
          openSourcesCheckInFuture: "Дата перевірки не може бути в майбутньому.",
          pagesInvalid: "Кожен рядок – посилання, що починається з https://.",
          /** «10» is `OPEN_SOURCES_MAX_PAGES` (`copy-plural-pins.test.ts`). */
          pagesTooMany: "Щонайбільше 10 сторінок.",
          /** Owner-approved 2026-11-12 (the date-field PR). */
          registeredAtFuture: "Дата реєстрації не може бути в майбутньому.",
          unknownCity: "Такого населеного пункту немає у списку.",
          lostAnswer:
            "Відповідь не надійшла. Притулок міг створитися – перевірте список, перш ніж пробувати знову.",
          failed: "Не вдалося створити притулок. Спробуйте ще раз.",
          required: "Це поле потрібне.",
          /**
           * RUI4-F2 (his answer, 2026-10-18, verbatim: "Error copy: «Назва довша
           * за {max} символів.» (plural pin for 100)"). The display name, on S2
           * and on S4's rename; `{max}` is `SHELTER_DISPLAY_NAME_MAX_CHARACTERS`,
           * and «символів» is the form for 100 (`copy-plural-pins.test.ts`).
           */
          nameTooLong: "Назва довша за {max} символів.",
          edrpouFormat: "Код ЄДРПОУ – 8 цифр.",
        },
      },
      email: {
        sent: "Запрошення надіслано на {email}.",
        sentUnchecked: "Запрошення надіслано. Перевірити, чи адреса не заблокована, не вдалося.",
        blocked: {
          unsubscribed: "Запрошення не надіслано: людина з цієї адреси відписалася від листів.",
          hard_bounce: "Запрошення не надіслано: адреса не існує або не приймає пошту.",
          spam_complaint:
            "Запрошення не надіслано: на попередній лист з цієї адреси поскаржилися як на спам.",
          admin_blocked: "Запрошення не надіслано: адресу заблоковано вручну в поштовому сервісі.",
        },
        failed: {
          provider_error:
            "Запрошення не надіслано: поштовий сервіс відповів помилкою. Спробуйте надіслати ще раз.",
          copy_pending: "Запрошення не надіслано: текст листа ще не готовий.",
        },
      },
      /** S4's premises choice (owner-approved, 2026-11-24; option 3 is his wording). */
      premises: {
        title: "Де живуть тварини",
        address: "Є приміщення",
        fosterHomes: "Тварини на перетримках, без приміщення",
        /** D5: leaving the initiative form while in foster homes. */
        needsAddress:
          "Спершу додайте адресу приміщення: у зареєстрованої організації вона обовʼязкова.",
      },
      verification: {
        decisionTitle: "Рішення",
        /** His note: true once Q7's shelter-side view (`verificationDecision`) ships, in R-UI 3. */
        decisionCaption: "Притулок побачить рішення і пояснення дослівно у своєму кабінеті.",
        startReview: "Взяти на розгляд",
        approve: "Схвалити → «Перевірено»",
        approveShort: "Схвалити",
        approveNote:
          "Після схвалення тварини притулку одразу зʼявляються в галереї. Для відхилення потрібне пояснення.",
        approveBlocked: "Схвалити поки не можна – бракує:",
        /** What the blocked list names (owner-approved, 2026-11-24); an organisation's address reuses `profile.address`. */
        gap: {
          legalForm: "Форма: організація чи ініціатива",
          premises: "Приміщення або перетримки",
          /** Owner-approved 2026-11-24 (ongoing-work row 8): the initiative's any-of line. */
          referenceOrOngoingWork: "Рекомендація або документи постійної роботи за два різні місяці",
        },
        reject: "Відхилити…",
        suspend: "Призупинити…",
        reinstate: "Відновити → «{status}»",
        resubmit: "Повернути на перевірку",
        suspended: {
          title: "Притулок призупинено",
          reasonLabel: "Пояснення, яке бачить притулок",
          priorLabel: "До призупинення статус був",
          priorPausedSince: "з {date} притулок сам поставив паузу",
          reinstateExplainPaused:
            "Кнопка «Відновити» поверне притулок на паузу, а не в «Перевірено». Тварини лишаться прихованими, доки притулок сам не зніме паузу.",
          reinstateExplainVerified:
            "Кнопка «Відновити» поверне статус «Перевірено», і тварини знову зʼявляться в галереї. Посилання на збір сайт сам не поверне: схваліть його окремо.",
        },
        noConfirm: "Підтвердження не потрібне: ця дія нічого не приховує.",
        rejected: {
          title: "Відхилено",
          reason: "{code}. {note}",
        },
      },
      reasonDialog: {
        rejectTitle: "Відхилити «{shelter}»?",
        suspendTitle: "Призупинити «{shelter}»?",
        rejectBody:
          "Притулок побачить це пояснення дослівно у своєму кабінеті. Його тварин не буде в галереї.",
        suspendBody:
          "Тварини притулку одразу зникнуть із галереї. Притулок побачить це пояснення у своєму кабінеті. Відновити можна будь-коли. Посилання на збір теж перестане показуватися; після відновлення його треба схвалити знову.",
        codeLabel: "Причина",
        reasonLabel: "Пояснення",
        reasonHint: "Обовʼязково. Пишіть так, щоб людина знала, що робити далі.",
        confirmReject: "Відхилити",
        confirmSuspend: "Призупинити",
      },
      codes: {
        rejection: {
          insufficient_evidence: "Недостатньо доказів",
          identity_unverifiable: "Не вдалося підтвердити, хто стоїть за притулком",
          duplicate_submission: "Повторна заявка",
          out_of_service_area: "Поза територією, де працює сайт",
          spam: "Заявка не схожа на звернення притулку",
          not_animal_welfare: "Це не притулок чи ініціатива допомоги тваринам",
          other: "Інше",
        },
        suspension: {
          unresponsive: "Немає звʼязку з притулком",
          complaint_upheld: "Перевірена скарга",
          listing_quality: "Дані в картках потребують виправлення",
          // Retired: no longer offered, old records show the same neutral text.
          suspected_fraud: "Не вдалося підтвердити дані притулку",
          cannot_confirm_details: "Не вдалося підтвердити дані притулку",
          other: "Інше",
        },
        donationRemoval: {
          wrong_destination: "Посилання веде не туди",
          not_shelters_own: "Це не власна сторінка притулку",
          cannot_confirm: "Не вдалося підтвердити, куди веде посилання",
          shelter_request: "Прохання притулку",
          other: "Інше",
        },
      },
      /**
       * Listing before verification, operator side (owner-approved copy table, 2026-11-04: N7–N12).
       * `daysLeft` takes `{count}`, through `pluralizeUk`.
       */
      earlyListing: {
        /** The panel's heading (owner-approved 2026-11-06). */
        title: "Показ до завершення перевірки",
        allow: "Дозволити показ до завершення перевірки",
        revoke: "Зняти дозвіл",
        confirm:
          "Картки притулку побачать усі, з позначкою «на перевірці». Дозвіл діє до 60 днів, зняти його можна будь-коли.",
        daysLeft: {
          one: "До кінця показу: {count} день",
          few: "До кінця показу: {count} дні",
          many: "До кінця показу: {count} днів",
        },
        expired: "Показ завершився {date}",
        /** Owner-approved 2026-11-10 (gap 6): under `expired` when one period is left. */
        oneMoreLeft: "Можна дозволити ще один, останній період – з поясненням.",
        extendNote: "Чому подовжуєте показ",
        limitReached: "Показ до перевірки вже дозволяли двічі.",
        /** Owner-approved 2026-11-24 (open sources and, D1, an ongoing-work record count). */
        evidenceMinimum:
          "Щоб дозволити показ, потрібне хоча б одне: відкриті джерела, відеодзвінок, рекомендація або документи постійної роботи.",
      },
      /** The weekly «непідтверджені картки» email's switch on S4 (approved by the owner, 2026-11-11). */
      reminder: {
        title: "Лист про непідтверджені картки",
        on: "Щопонеділка адміністратори притулку отримують лист про картки, яких не підтверджували щонайменше {days}.",
        off: "Лист вимкнено {date}: притулок його не отримує.",
        turnOff: "Вимкнути лист",
        turnOn: "Увімкнути лист",
      },
      errors: {
        illegalTransition: "З поточного статусу так не можна. Сторінку оновлено.",
        conflictReload: "Дані змінилися, поки сторінка була відкрита. Сторінку оновлено.",
        failed: "Не вдалося. Спробуйте ще раз.",
        lostAnswer: "Відповідь не надійшла. Сторінка перевіряє, чи дію виконано.",
      },
      support: {
        enter: "Переглянути як притулок · лише читання",
      },
      /** «Видалити притулок» (owner, 2026-11-20: the approved copy table). */
      deleteShelter: {
        button: "Видалити притулок",
        title: "Видалити притулок назавжди?",
        /**
         * Above the body, from the live counts. The owner's ICU forms, one per
         * `Intl.PluralRules("uk")` category; his `other` form only arises for a fraction.
         */
        counts: "{animals} тварин, з них опубліковано {published}; {admins}.",
        countsAnimals: { one: "{count} картка", few: "{count} картки", many: "{count} карток" },
        countsAdmins: {
          one: "{count} адміністратор",
          few: "{count} адміністратори",
          many: "{count} адміністраторів",
        },
        body: "Буде видалено притулок «{name}»: кабінет, картки тварин, фото, історію змін і облікові записи адміністраторів, які не мають доступу до інших притулків. Скасувати це неможливо.",
        confirmLabel: "Щоб підтвердити, введіть назву притулку",
        confirm: "Видалити назавжди",
        done: "Притулок «{name}» видалено.",
      },
    },
    /**
     * R-UI 3 · the shelter's side of a rejection or suspension (RU-Q7, his
     * answer 7, verbatim: "Yes: a minimal shelter-side view in R-UI 3 showing
     * the code and my note verbatim (keys in rui-copy-uk.md §3.4)."), his
     * final Ukrainian. The note follows `noteLabel` verbatim, as a quote,
     * then `signature`.
     */
    verificationDecision: {
      rejectedTitle: "Перевірку не пройдено",
      suspendedTitle: "Притулок тимчасово призупинено",
      reason: "Причина: {code}.",
      /**
       * His round-2 answer 2, verbatim: "Reason view on the shelter side:
       * «Пояснення:», then my note verbatim, then a signature line «— {operator}»
       * (nominative, as in the emails). No new env var." It replaces his §3.4
       * «Пояснення від {operator}:», whose «від» needed a genitive name that
       * isn't configured (RS-Q2 holds the nominative only).
       */
      noteLabel: "Пояснення:",
      /**
       * The line under the note (round-2 answer 2, above). `{operator}` is the
       * name standing alone, as both emails sign: `standaloneOperatorName`, the
       * configured name, else «Адміністратор сайту».
       */
      signature: "{operator}",
      contact: "Якщо маєте питання, напишіть мені.",
      suspendedEffect:
        "Поки притулок призупинено, його тварин немає в галереї, а посилання на збір не показується.",
      rejectedEffect: "Тварин притулку не буде в галереї, доки перевірку не пройдено.",
    },
    /**
     * The words `operator.history.animal_listing_changed` («{name}: «{from}» →
     * «{to}»») and `animal_edited` («Змінено картку {name}: {fields}») fill in.
     * His R-UI file gives those lines but not the words, so these are his own
     * K3 words, verbatim from his K3 answers (`k3-copy-uk.md`, 2026-10-17):
     * `kabinet.listingStatus.*` for a listing's state, and the K3 form's field
     * labels (`who.nameLabel`, `who.speciesLabel`, `who.sexLabel`,
     * `who.sizeLabel`, `age.title`, `description.title`, `photos.title`). The
     * two medical fields reuse `medical.vaccination` and `medical.spayNeuter`,
     * which his K3 answer 6 makes the form's own labels too. Held here, not
     * under the K3 keys, because PR 4 adds those keys itself; once both have
     * merged, one copy of each word is enough (follow-up).
     */
    animalHistoryLabels: {
      listing: {
        draft: "Чернетка",
        published: "Опубліковано",
        reserved: "Домовляються",
        adopted: "Удома",
        withdrawn: "Знято з показу",
      },
      field: {
        name: "Імʼя",
        species: "Вид",
        sex: "Стать",
        size: "Розмір",
        age: "Вік",
        description: "Опис",
        photos: "Фото",
        /** DR1 (S3), his text (2026-10-20). */
        coatLength: "Шерсть",
        /** Pet card redesign; his approval is quoted at `animalForm.colour`. */
        temperament: "Характер",
        colour: "Забарвлення",
        /**
         * Here though the note's form field waits for PR 5 (inbox PC1-D1): a
         * history line only names the field, which is true whenever the note
         * is written, and `shelter.animals.update` already takes it.
         */
        medicalNotes: "Медичний стан",
        location: "Де зараз тварина",
      },
    },
  },
  /**
   * The privacy policy, `/polityka-konfidentsiinosti` (owner-approved 2026-11-20, D1–D8 and the
   * processors). Slots: `{site}` the brand, `{email}` `OPERATOR_CONTACT.email` as a mailto link.
   * The kabinet, photo, saved-list and Sentry paragraphs were /pro's `about.data`, moved here
   * word for word when /pro#dani shrank to `about.dataSummary`.
   */
  privacy: {
    title: "Політика конфіденційності",
    /** `{date}`: `PRIVACY_POLICY_UPDATED`, formatted by `Intl` («28 грудня 2026 р.»). */
    updated: "Оновлено {date}.",
    intro:
      "{site} робить одна людина – я, Олексій Колотенко. Я вирішую, які дані збирає сайт і навіщо, тож відповідаю за них саме я. Тут простими словами: що сайт знає про вас, навіщо, скільки це зберігається, хто це бачить і як це видалити. Питання й запити – на {email}.",
    short: {
      heading: "Коротко",
      body: "Я не продаю дані, не показую реклами й не стежу за вами на інших сайтах. Людині, яка шукає тварину, не потрібен обліковий запис: сайт не знає її імені, пошти чи телефону. Про притулки я зберігаю те, що потрібно для перевірки й роботи кабінету.",
    },
    visitors: {
      heading: "Якщо ви шукаєте тварину",
      cookie: R4_2_ANALYTICS_SENTENCE,
      /** `{revealDays}`: `REVEAL_RETENTION_DAYS` (90, owner's D2), the clean-up cron's window. */
      reveals:
        "Коли ви відкриваєте контакти притулку, сайт записує, які саме, – за випадковим ідентифікатором із кукі, без імені й контактів. Разом із записом зберігаються контакти й адреса притулку на той момент: якщо надійде скарга, буде видно, що саме вам показали. Так сайт також не рахує той самий притулок двічі в денному ліміті. Ці записи видаляються через {revealDays} днів.",
      /** DR1-Q4, his sentence (S8, the saved page). */
      saved:
        "Список збережених тварин зберігається лише в цьому браузері. Щоб показати його актуальним, сайт запитує дані про цих тварин без кукі й не зберігає, яких саме.",
      limits:
        "Щоб захистити сайт від зловживань, він рахує запити з кожної IP-адреси. Сама адреса при цьому не зберігається – лише її незворотний цифровий відбиток, який зникає сам, щонайдовше за 2 доби.",
      /** `about.analytics` (also on /pro), the install count (owner, 2026-12-28), then Vercel Analytics (verified 2026-11-20). */
      stats: `${ukPublic.about.analytics} Також рахую, скільки разів кабінет притулку встановили як застосунок, – без даних про те, хто це зробив. Для цього я використовую Vercel Analytics, який не ставить кукі.`,
      /** H5, his sentence (2026-11-01); what the code sends is pinned by `apps/web/src/observability`. */
      errors:
        "Якщо на сайті стається збій, до сервісу відстеження помилок Sentry (сервери в ЄС) надсилається лише технічний опис: тип помилки, місце в коді, адреса сторінки без параметрів, браузер і система. Контакти, пошта, номери телефонів, вміст форм і кукі туди не потрапляють, а IP-адреси не зберігаються. Якщо фото не вдалося обробити – ще тип файлу, його розмір і розміри в пікселях. Саме фото, його назву й дані про місце зйомки я не отримую.",
    },
    /** The section's first paragraph is `registration.privacy`, the form's own (A7). */
    registration: {
      heading: "Якщо ви реєструєте притулок",
      more: "Пароль зберігається лише як незворотний хеш. Підтверджену заявку я зберігаю, доки не ухвалю рішення. Якщо в листі ви натиснете «Це не я», ще не схвалену заявку буде видалено одразу; якщо її вже схвалено, я отримаю повідомлення й розберуся.",
    },
    kabinet: {
      heading: "Якщо у вас є кабінет притулку",
      access:
        "Для притулків із доступом до кабінету сайт зберігає імʼя та адресу пошти адміністратора. На цю адресу надходять запрошення, посилання для входу чи нового пароля, повідомлення про зміну пароля, про рішення щодо перевірки й посилання на збір, а також щотижневе нагадування про непідтверджені картки. Для адміністраторів кабінетів притулків зберігається лише незворотний хеш пароля, а не сам пароль. IP-адреси не зберігаються. Вхід у кабінет притулку діє 30 днів від останнього відвідування і не довше 90 днів, після чого треба увійти знову. Адреси, введені у формі входу, і записи про входи, що втратили силу, видаляються протягом доби.",
      erasure: ADMIN_ERASURE_SENTENCE,
      /** His Q6 and Q1 (2026-10-18): history records actions, never adopter data. */
      history:
        "Кожна зміна в кабінеті записується в історію притулку: коли її зроблено і хто – адміністратор притулку чи я. Натискання «Ще шукає» чи «Ще домовляються» в історію не потрапляють – їх видно з дати на картці. Для профілю зберігаються попереднє й нове значення, для карток тварин – лише те, які поля змінено. Про людей, які шукають тварину, в історії нічого немає. Історія видаляється разом із записом притулку.",
      mailLog:
        "Щоб кожен лист надходив лише раз, сайт 90 днів зберігає журнал надісланих листів: який лист, до якого притулку і чи його доставлено. Ні адреси, ні тексту листа в журналі немає.",
      /** Owner-approved 2026-11-20: the email logo, and what Vercel logs when it loads. */
      mailLogo:
        "У листах від {site} є лише одне зображення з сайту – логотип, однаковий для всіх і без жодних міток. Коли поштова програма його показує, хостинг Vercel, як і для будь-якого запиту, записує в технічний журнал IP-адресу й час. Я не використовую це, щоб дізнатися, хто відкрив лист.",
      verification:
        "Для перевірки притулку я зберігаю те, що ви надали: посилання, реквізити, контакт людини, яка може підтвердити роботу притулку, або місяць і назву закладу з документів вашої роботи (самі документи не зберігаються). Публічно це не показується.",
    },
    public: {
      heading: "Що бачать інші",
      body: "Публічно сайт показує назву притулку, опис, місто, логотип, картки тварин із фото та позначку перевірки. Контакти притулку людина бачить, лише натиснувши «Дати сімʼю». Точна адреса притулку й пошта адміністраторів публічно не показуються ніколи. Я, як оператор, бачу все, що внесено в кабінет, і дані для перевірки.",
    },
    /** His Q7 and the crop-frame approvals (2026-11-12); `photo-source-cleanup.test.ts`. */
    photos:
      "Фото, завантажені в кабінеті, зберігаються без даних про місце зйомки, за адресами, які неможливо вгадати. Щоб фото можна було обрізати заново, зберігається також його необрізана копія – без метаданих, зокрема без місця зйомки. Вона видаляється разом із фото. Фото, прибране з картки, більше не показується, а його файли видаляються автоматично приблизно за тиждень.",
    /** One entry per processor, in this order (final, 2026-11-20; D4 verified in the dashboards). */
    processors: {
      heading: "Хто ще обробляє дані",
      intro:
        "Сайт працює на сервісах інших компаній. Вони обробляють дані лише для того, щоб сайт працював, і лише так, як я їх налаштував:",
      vercel:
        "Vercel – хостинг сайту (сервери у Франкфурті); як будь-який хостинг, бачить IP-адресу запиту у своїх технічних журналах.",
      neon: "Neon – база даних (Франкфурт).",
      cloudflare:
        "Cloudflare – зберігання фото (переважно в Європі) й пересилання пошти на {email}.",
      resend:
        "Resend – надсилання листів (сервери в Ірландії; журнали надсилання можуть зберігатися у США).",
      upstash: "Upstash – лічильники для захисту від зловживань (Франкфурт).",
      /** The owner accepted Sentry's DPA on 2026-11-20. */
      sentry: "Sentry – відстеження помилок (ЄС).",
      transfers:
        "Більшість даних зберігається в ЄС. Cloudflare зберігає фото переважно в Європі, а пошту пересилає через свою глобальну мережу. Усі ці компанії – зі США: для них діють стандартні договірні умови ЄС або сертифікація за програмою Data Privacy Framework між ЄС і США.",
    },
    basis: {
      heading: "На якій підставі",
      body: "Дані заявки й кабінету потрібні, щоб надати послугу, про яку просить притулок. Захист від зловживань, історія змін, журнал листів, записи про відкриті контакти й відстеження помилок – мій законний інтерес: без них сайт не може працювати безпечно й чесно. Окремої згоди я не прошу, бо не збираю нічого понад потрібне для роботи сайту.",
    },
    rights: {
      heading: "Ваші права і як видалити дані",
      body: "Ви можете дізнатися, які дані про вас є, виправити їх, отримати копію, заперечити проти обробки або попросити все видалити. Напишіть на {email} з адреси, повʼязаної з кабінетом чи заявкою, – я відповім зазвичай протягом тижня, щонайдовше – протягом місяця. Притулок може попросити видалити свій запис повністю: разом із ним зникають кабінет, картки, фото й історія.",
      visitors:
        "Якщо ви шукаєте тварину, найпростіше – очистити кукі й дані сайту в браузері. Записи на сервері я не можу повʼязати з вами, бо не знаю вашого імені чи пошти, тож вони видаляться самі в строки, наведені вище.",
      /** The owner's wording. */
      complaint:
        "Якщо вважаєте, що я порушую ваші права, можете поскаржитися до органу захисту персональних даних у вашій країні – в Україні це Уповноважений Верховної Ради України з прав людини.",
    },
    changes:
      "Якщо я суттєво зміню цю сторінку, напишу про це притулкам на пошту кабінету. Дата останнього оновлення – вгорі сторінки.",
  },
  /**
   * The branded email layout's own lines (`apps/web/src/kabinet/emails`), the owner's approved rows
   * 1-3 of the kit's copy table (2026-11-20). The fallback line is followed by the raw URL as text.
   */
  emailLayout: {
    fallbackLink: "Кнопка не працює? Скопіюйте посилання:",
    reason: {
      registrant: "Лист надіслано, бо цю адресу вказали під час реєстрації притулку.",
      shelterAdmin: "Лист надіслано, бо цю адресу додано до кабінету притулку.",
    },
  },
  /** The city landing page `/tvaryny/misto/{slug}` (SEO handoff B3; approved by the owner 2026-11-18, verbatim). */
  cityPage: {
    heading: "Шукають дім: {city}",
    /** The block under the grid that names the city's organisations (owner, 2026-12-22, verbatim). */
    organisationsHeading: "Організації в цьому місті",
    /**
     * That block's sentence, from the page's own animals (owner, 2026-12-21; trimmed 2026-12-22).
     * `{city}`: the nominative name; `{site}`: the brand; `{animalWord}`: `filters.animalWord`;
     * `{organisationWord}`: below; `{organisations}`: every organisation's name, linked.
     */
    organisations:
      "{city}: на {site} {count} {animalWord} від {organisationCount} {organisationWord} – {organisations}.",
    /** Genitive after «від»: «від 1 організації», «від 2 організацій», «від 21 організації». */
    organisationWord: { one: "організації", few: "організацій", many: "організацій" },
    /**
     * A city × species page, `/tvaryny/misto/{city}/vyd/{species}` (owner, 2026-12-21, verbatim).
     * `{species}` is the capitalised nominative phrase: «Коти шукають дім: Київ».
     */
    speciesHeading: "{species} шукають дім: {city}",
    /**
     * A known city with no listed animal: 200, noindex (owner, 2026-12-21, verbatim). `{region}` is
     * the oblast's filter label («Київська»); the gallery link reuses `detail.notFound.action`.
     */
    empty: {
      line: "Зараз тут немає тварин, які шукають дім.",
      regionLink: "Тварини області: {region}",
    },
  },
  /** The species landing pages, `/tvaryny/vyd/{slug}` (owner, 2026-11-27, verbatim). */
  speciesPage: {
    /** `{species}` is the capitalised nominative phrase: «Собаки шукають дім». */
    heading: "{species} шукають дім",
  },
  /**
   * Page titles and meta descriptions (SEO handoff B1, B2; approved by the owner 2026-11-18,
   * verbatim). `{site}` is the brand from `brand.ts`; `{city}` is the nominative name, never declined.
   */
  seo: {
    /** A title that ends with the brand; a long dynamic one drops this suffix first. */
    titleWithSite: "{title} – {site}",
    /** A paged list's title: the page number goes before the site name. */
    pageSuffix: "{title} – сторінка {page}",
    nouns: {
      puppy: "цуценя",
      dog: "собака",
      kitten: "кошеня",
      tomcat: "кіт",
      femaleCat: "кішка",
    },
    speciesPhrase: {
      lower: { dogs: "собаки", cats: "коти", dogsAndCats: "собаки й коти" },
      capitalised: { dogs: "Собаки", cats: "Коти", dogsAndCats: "Собаки й коти" },
      /** After «Взяти», for the city title. */
      accusative: { dogs: "собаку", cats: "кота", dogsAndCats: "собаку чи кота" },
    },
    gallery: {
      /** Before `titleWithSite`. */
      title: "Взяти собаку чи кота з притулку",
      description:
        "{site} – сайт, де собаки й коти з притулків і від волонтерів України шукають дім. Оберіть місто, вік і розмір та напишіть притулку напряму.",
    },
    animal: {
      /** Before `titleWithSite`. */
      title: "{name} – {noun} шукає дім, {city}",
      /** Card fields only, never the story. `{facts}`: noun, then the recorded sex, age, size. */
      description: "{name} – {facts}. Шукає дім – {city}. {shelter}.",
      /** When the animal's city doesn't resolve (owner, 2026-11-18). Before `titleWithSite`. */
      titleNoCity: "{name} – {noun} шукає дім",
      descriptionNoCity: "{name} – {facts}. Шукає дім. {shelter}.",
      /** Alt of the animal page's photos after the first (owner, 2026-11-27); `{n}` is the 1-based place. */
      photoAlt: "{name} – фото {n}",
    },
    shelter: {
      /** Before `titleWithSite`. */
      title: "{shelter} – тварини шукають дім, {city}",
      description:
        "{shelter}, {city}: {species}, які шукають дім. Контакти – на картці кожної тварини.",
    },
    forShelters: {
      title: "Розмістити тварин притулку безкоштовно – {site}",
      description:
        "Розмістіть тварин свого притулку чи ініціативи на {site} безкоштовно, без реклами й комісій.",
      /** While self-registration is on. */
      descriptionSelfRegistration:
        "Розмістіть тварин свого притулку чи ініціативи на {site} безкоштовно, без реклами й комісій. Реєстрація – 3 хвилини.",
    },
    city: {
      /** Before `titleWithSite`; `{species}` is the accusative phrase. */
      title: "Взяти {species} з притулку – {city}",
      /** `{species}` is the capitalised nominative phrase. */
      description:
        "{species} в добрі руки з притулків і від волонтерів – {city}. Напишіть напряму, контакти – на картці.",
    },
    /** A species landing page (owner, 2026-11-27, verbatim). */
    species: {
      /** Before `titleWithSite`; `{species}` is the accusative phrase. */
      title: "Взяти {species} з притулку",
      /** `{species}` is the capitalised nominative phrase. */
      description:
        "{species} з притулків і від волонтерів України шукають дім. Оберіть місто й вік та напишіть притулку напряму.",
    },
    about: {
      title: "Про {site} – сайт, де тварини з притулків шукають дім",
      description:
        "{site} робить одна людина, у вільний від роботи час: без реклами, без інвесторів, безкоштовно для притулків.",
    },
    /** The privacy policy: its title is `privacy.title` through `titled()`. */
    privacy: {
      /** `privacy.short.body`'s first and third sentences, verbatim (145 characters). */
      description:
        "Я не продаю дані, не показую реклами й не стежу за вами на інших сайтах. Про притулки я зберігаю те, що потрібно для перевірки й роботи кабінету.",
    },
  },
} as const;
