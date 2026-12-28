/**
 * English UI strings - mirrors uk.ts key-for-key.
 *
 * Machine-translated in the design's established voice (plain, warm, never
 * alarming), not a native-speaker pass. Eleven keys use the literal English
 * the design canvas gives directly (`Opika - Keeper's Voice.dc.html`,
 * "КОПІЯ · UK / EN"): freshness.attribution,
 * medical.unknown/registryConfirmed, reveal.title,
 * reserved.badge/action. Everything else is new
 * content in that register, not literally specified anywhere - flag any
 * mistranslation rather than trusting it silently; this hasn't had a
 * native-speaker read yet, and the app renders Ukrainian only (next-intl is not
 * adopted, 2026-11-13), so nothing here is user-visible in production today.
 */
import { COPY_PENDING } from "./uk";

export const en = {
  // --- 01 First run - was a band above the gallery grid, removed in
  // Phase D (see uk.ts's own comment); promise survives as og:description ---
  firstRun: {
    promise:
      "Animals from verified shelters across Ukraine. Browse the list and see who's looking for a home.",
  },

  demo: {
    bannerNotice: "The site doesn't hold any real shelters yet – every card here is a demo.",
  },

  // --- Screen 02 · Feed ---
  feed: {
    filtersLabel: "Filter",
    backToList: "← Back to the list",
    adoptPill: "Adopt",
    galleryTitle: "Catalogue",
    listEnd: "That is every animal for these filters.",
  },

  // --- Screen 03 · Filters ---
  filters: {
    title: "Filters",
    city: "City",
    species: "Species",
    speciesDogs: "Dogs",
    speciesCats: "Cats",
    speciesAny: "All",
    size: "Size",
    sizeSmall: "Small",
    sizeMedium: "Medium",
    sizeLarge: "Large",
    age: "Age",
    ageBaby: "Baby",
    ageYoung: "Young",
    ageAdult: "Adult",
    ageSenior: "Senior",
    coatShort: "Short-haired",
    coatLong: "Long-haired",
    sex: "Sex",
    sexMale: "Boy",
    sexFemale: "Girl",
    sexUnknown: "Not recorded",
    /** Template: "{count} {animalWord} match. Organisations in this city – {organisationCount}." */
    resultCount: "{count} {animalWord} match. Organisations in this city – {organisationCount}.",
    /** Template: "{count} {animalWord} match, across {organisationCount} {organisationWord}." - used when no city is selected, see uk.ts's note. */
    resultCountAnyCity:
      "{count} {animalWord} match, across {organisationCount} {organisationWord}.",
    reset: "Reset",
    /** Template: "Show {count}" */
    showCount: "Show {count}",
    findCityField: "Search for a city",
    findRegionField: "Search for an oblast",
    clearSelection: "Clear",
    selectedCount: "Selected: {count}",
    groupHasAnimals: "Has animals",
    groupNoAnimals: "No animals yet",
    cityNoMatchHint: "Only cities that currently have animals are listed here.",
    showAnimals: "Show {count} {animalWord}",
    done: "Done",
    showResults: "Show results",
    anyValue: "All",
    back: "Back",
    removeFilter: "Remove filter {name}",
    close: "Close",
    activeCount: "Active filters: {count}",
    /** Template: "Found {count} {animalWord} across {organisationCount} {organisationWord}" */
    resultCountRail: "Found {count} {animalWord} across {organisationCount} {organisationWord}",
    animalWord: { one: "animal", few: "animals", many: "animals" },
    /** English has no case system, so this is `animalWord` again - it exists for key-shape parity with uk.ts, where the rail's "Знайдено" governs a different form than the sheet's "Підходить". */
    animalWordAccusative: { one: "animal", few: "animals", many: "animals" },
    organisationWordLocative: { one: "organisation", few: "organisations", many: "organisations" },
    sortLabel: "Sort",
    sortFreshest: "Freshest cards first",
    sortLongestWaiting: "Longest waiting",
    sortFreshestShort: "New",
    sortLongestWaitingShort: "Waiting",
    allCities: "All cities",
    region: "Region",
    allRegions: "All regions",
    showAllOptions: "Show all ({count})",
    findCity: "Find a city",
    cityFound: "Found: {count}",
    cityNoMatch: "Nothing found",
    railFooter:
      "There's no \"only fresh cards\" filter. An animal nobody's written about in a while is still waiting.",
    clearDimension: "Clear {dimension}",
    /** Template: "{option}, {count} {animalWord}" - an option pill's accessible name. */
    optionCount: "{option}, {count} {animalWord}",
  },

  // --- Saved animals (designer round 1, S7/S8) ---
  likes: {
    save: "Save",
    saved: "Saved",
    added: "{name}: added to saved",
    removed: "{name}: removed from saved",
    full: "The list is full – it can hold at most {max} animals. To add a new one, remove one first.",
    title: "Saved animals",
    deviceOnly:
      "The list is kept only in this browser: it won't be there on another device or browser.",
    empty: "Nothing here yet. Save animals from the gallery to come back to them later.",
    emptyLink: "To the gallery",
    unavailable: "{name} is no longer shown on the site.",
    paused: {
      shelter:
        "{name} is not shown in the gallery right now: the shelter is temporarily not taking requests.",
      initiative:
        "{name} is not shown in the gallery right now: the initiative is temporarily not taking requests.",
    },
    openPausedPage: "Open the page",
    removeFromSaved: "Remove from saved",
    removedToast: "Removed from saved",
    undo: "Undo",
    storageBlocked: "This browser won't let the site keep your list.",
    loading: "Loading the list…",
  },

  // --- Freshness ---
  freshness: {
    /** Rendered by Intl.RelativeTimeFormat('en'), not this string. */
    updatedAgo: "Updated {days}",
  },

  // --- Medical ---
  medical: {
    heading: "Medical",
    unknown: "Not recorded",
    inProgress: "In progress",
    registryConfirmed: "Confirmed by the national pet registry",
    shelterDeclared: { shelter: "The shelter's data", initiative: "The initiative's data" },
    statusDone: "Done",
    statusUnknown: "Unknown",
    sourceShelter: {
      shelter: "According to the shelter",
      initiative: "According to the initiative",
    },
    rabies: "Rabies",
    vaccination: "Core vaccination",
    spayNeuter: "Spay/neuter",
    registry: "According to the national pet registry",
  },

  // --- Location ---
  location: {
    lineFostered: "{place} · in foster care",
    lineAtShelter: "{place}",
  },

  // --- A paused shelter's pages ---
  pause: {
    notice: {
      shelter: "The shelter is temporarily not taking new requests",
      initiative: "The initiative is temporarily not taking new requests",
    },
    reasonLine: "Reason: {reason}",
    reason: {
      seasonal_closure: "Seasonal break",
      relocation: "Relocation",
      capacity_reached: "No free places",
      staff_shortage: "Short of volunteers",
    },
    shelterNotListed: {
      shelter: "This shelter's animals are not shown in the gallery right now.",
      initiative: "This initiative's animals are not shown in the gallery right now.",
    },
  },

  // --- Shelter page (designer round 1, S6) ---
  shelterPage: {
    aboutHeading: { shelter: "About the shelter", initiative: "About the initiative" },
    animalsHeading: "Looking for a home: {count}",
    noAnimals: "No animals here are looking for a home right now.",
    sinceYear: "on the site since {year}",
    countLine: "Found {count} {animalWord}",
  },

  // --- Detail screen (04) ---
  detail: {
    /** Template: "Manually verified · on the site since {year}" - `{year}` is the year the shelter's record was created. */
    shelterVerifiedYears: {
      shelter: "Manually verified · on {site} since {year}",
      initiative: "Manually verified · on {site} since {year}",
    },
    donateShelter: { shelter: "Support the shelter", initiative: "Support the initiative" },
    shelterRowLink: {
      shelter: "The shelter's page: «{name}»",
      initiative: "The initiative's page: «{name}»",
    },
    speciesDog: "Dog",
    speciesCat: "Cat",
    /** English has no sex-specific noun the way `speciesWordFor` needs for Ukrainian - both reuse the plain word. */
    speciesDogMale: "Dog",
    speciesCatFemale: "Cat",
    notFound: {
      eyebrow: "NOT FOUND",
      title: "This listing is gone.",
      body: "The animal is no longer on the site or the link is out of date. This isn't an error – the listing is simply no longer here.",
      action: "All animals",
    },
    cityLink: "Animals – {city}",
    homeFound: {
      title: "{name} is home",
      body: "This animal has found a family. Others are still waiting for a home.",
    },
    rateLimited: "Too many requests. Please try again later.",
    photoGalleryLabel: "Photo gallery",
    photoNext: "Next photo",
    photoPrev: "Previous photo",
    photoCounter: "Photo {n} of {total}",
    photoRowPrev: "Previous photos",
    photoRowNext: "Next photos",
    photoRowCounter: "{first}–{last} of {total}",
    prev: "Previous",
    next: "Next",
    giveHome: "Give a home",
    share: "Share",
    shareCopied: "Link copied.",
    aboutMeHeading: "About me",
    myStoryHeading: "My story",
    medicalHeading: "Medical",
    chipLinkName: "{value}: show similar {species}",
    chipSpeciesCat: "cats",
    chipSpeciesDog: "dogs",
  },

  // --- The gallery's animal overlay ---
  preview: {
    close: "Close",
  },

  // --- Contact reveal (05) ---
  reveal: {
    title: { shelter: "How to reach the shelter", initiative: "How to reach the initiative" },
    subtitle: {
      shelter:
        "They won't know you asked until you write to them yourself. Nothing is sent automatically.",
      initiative:
        "They won't know you asked until you write to them yourself. Nothing is sent automatically.",
    },
    /** Template: "Contact details saved as they are today · {date}" */
    contactsFootnote: "Contact details saved as they are today · {date}",
    meetingPlace: "you'll agree on a place when you message",
    reflectionHeading: "Before you write – three things",
    reflection1: "This is years together, not a weekend.",
    reflection2: "Food, the vet, transport – monthly costs.",
    reflection3: "Everyone you live with agrees.",
    writeTelegram: "Message on Telegram",
    call: "Call",
    writeEmail: "Send an email",
    writeViber: "Message on Viber",
    writeWhatsapp: "Message on WhatsApp",
    openWebsite: "Open the website",
    openInstagram: "Open Instagram",
    openFacebook: "Open Facebook",
    openForm: "Fill in the application form",
    copy: "Copy",
    copied: "Copied.",
    copyPhoneLabel: "Copy the phone number",
    copyTelegramLabel: "Copy the Telegram username",
    copyViberLabel: "Copy the Viber number",
    copyEmailLabel: "Copy the email address",
    copyInstagramLabel: "Copy the Instagram username",
    copyWhatsappLabel: "Copy WhatsApp number",
    backToFeed: "Back to the gallery",
    firstMessage: {
      heading: "You could start with this message:",
      male: "Hello. I'm writing about the card “{name}” on {site}: {url}. Is he still looking for a home?",
      female:
        "Hello. I'm writing about the card “{name}” on {site}: {url}. Is she still looking for a home?",
      unknown:
        "Hello. I'm writing about the card “{name}” on {site}: {url}. Is this animal still looking for a home?",
      copy: "Copy the message",
    },
  },

  // --- My reveals (06) ---
  myReveals: {
    title: "My enquiries",
    deviceOnly: "Saved on this device only. The site doesn't know who you are.",
    /** Template: "The shelter says: {name} has found a home." */
    resolved: "The shelter says: {name} has found a home.",
  },

  // --- Error states (08) ---
  errors: {
    shelterPaused: {
      title: {
        shelter: "The shelter is temporarily not taking new requests",
        initiative: "The initiative is temporarily not taking new requests",
      },
    },
    offline: {
      eyebrow: "OFFLINE",
      title: "No internet connection right now.",
      action: "Try again",
    },
    loadFailed: {
      eyebrow: "DIDN'T LOAD",
      title: "Something went wrong on our end.",
      body: {
        shelter: "This isn't your fault, and it isn't the shelter's.",
        initiative: "This isn't your fault, and it isn't the initiative's.",
      },
      action: "Refresh",
    },
    /** Mirrors uk.ts's rateLimited key-for-key - machine-translated like the rest of this file, not a native pass; see this file's own top comment. */
    rateLimited: {
      title: "You've revealed the contacts of many shelters today.",
      body: "The next ones will become available within a day.",
    },
    photoMissing: {
      placeholder: {
        shelter: "No photo yet – the shelter hasn't sent one",
        initiative: "No photo yet – the initiative hasn't sent one",
      },
    },
  },

  sameShelter: {
    heading: "More animals from this shelter",
  },

  // --- Reserved badge ---
  underReview: {
    card: "Under review",
    shelter: { shelter: "Shelter under review", initiative: "Initiative under review" },
    revealNotice: {
      shelter: "This shelter is still being reviewed. Don't send money in advance.",
      initiative: "This initiative is still being reviewed. Don't send money in advance.",
    },
    sharePreview: {
      shelter: "An animal from a shelter that is still being reviewed.",
      initiative: "An animal from an initiative that is still being reviewed.",
    },
  },

  reserved: {
    badge: "Already in conversation",
    badgeShort: "In talks",
    action: "Ask to be second in line",
  },

  // --- Resolved card variant - see the uk key's own note ---
  resolved: {
    sentence: "The shelter says: {name} is already home.",
  },

  // --- Documents ---
  documents: {
    chipPresent: "Microchipped",
    rabiesPresent: "Rabies vaccinated",
  },

  // --- Animal card meta line ---
  // See the note on the uk key: English adjectives don't inflect for
  // gender, so the mismatch that motivates that note doesn't reproduce
  // here - this set exists only for key-shape parity with uk.ts.
  cardMeta: {
    ageBaby: "baby",
    ageYoung: "young",
    ageAdult: "adult",
    ageSenior: "senior",
    ageBabyFemale: "baby",
    ageYoungFemale: "young",
    ageAdultFemale: "adult",
    ageSeniorFemale: "senior",
    sizeSmall: "small",
    sizeMedium: "medium",
    sizeLarge: "large",
    atShelter: "{place}",
    fosteredHousing: "in foster care, {place}",
    sexMale: "boy",
    sexFemale: "girl",
    ageUnderOneYear: "under 1 year",
    ageYearsBetween: {
      one: "{from}–{count} years",
      few: "{from}–{count} years",
      many: "{from}–{count} years",
    },
    ageYearsAtLeast: "{from}+ years",
  },

  // --- The pet card's temperament (English drafts; see the uk keys) ---
  // English adjectives don't inflect, so the three forms only differ where
  // the verb does.
  temperament: {
    playful: { masculine: "Playful", feminine: "Playful", plural: "Playful" },
    calm: { masculine: "Calm", feminine: "Calm", plural: "Calm" },
    affectionate: { masculine: "Affectionate", feminine: "Affectionate", plural: "Affectionate" },
    energetic: { masculine: "Energetic", feminine: "Energetic", plural: "Energetic" },
    independent: { masculine: "Independent", feminine: "Independent", plural: "Independent" },
    shy: { masculine: "Shy", feminine: "Shy", plural: "Shy" },
    good_with_kids: {
      masculine: "Gets on with children",
      feminine: "Gets on with children",
      plural: "Get on with children",
    },
    good_with_cats: {
      masculine: "Gets on with cats",
      feminine: "Gets on with cats",
      plural: "Get on with cats",
    },
    good_with_dogs: {
      masculine: "Gets on with dogs",
      feminine: "Gets on with dogs",
      plural: "Get on with dogs",
    },
  },

  // --- The pet card's coat colour (English drafts) ---
  coatColour: {
    names: {
      black: "Black",
      white: "White",
      grey: "Grey",
      ginger: "Ginger",
      brown: "Brown",
      cream: "Cream",
      black_white: "Black and white",
      tricolour: "Tricolour",
      tabby: "Tabby",
      spotted: "Spotted",
    },
    chip: "{label} coat",
  },

  // --- Pagination footer (E3) ---
  pagination: {
    navLabel: "Pages",
    prev: "← Back",
    next: "Next →",
    pageLabel: "Page {page}",
    current: "current",
    ofTotal: "of {total}",
    skipLink: "Skip to pages",
  },

  // --- Gallery no-match (B4) - see the uk key's own note ---
  place: {
    prefixCity: "city",
    prefixSelyshche: "urban-type settlement",
    prefixVillage: "village",
    withRegion: "{place}, {region}",
    withDistrictAndRegion: "{place}, {district}, {region}",
    districtShort: "{name} district",
    hromadaShort: "{name} community",
  },

  emptyRegistry: {
    heading: "There are no animals here yet.",
    line: "Shelters are only starting to add listings. Please check back a little later.",
  },

  noMatch: {
    heading: "Nobody matches these filters right now.",
    reassurance: "This isn't a search error.",
    freshOnlyHeading: "Nobody here right now.",
    freshOnlyLine:
      "“Waiting” shows only cards updated in the last 30 days. Switch to “New” to see everyone.",
    removeDimension: "Remove “{dimension}” ({animalWord})",
    showAllCities: "Show every city ({animalWord})",
    showAllRegions: "Show every region ({animalWord})",
    regionEmpty: "No animals in the chosen regions yet.",
    neighbourRegion: "Neighbouring region: {region} ({animalWord})",
    additionalAnimals: "+{count} {animalWord}",
    suggestionExplainer:
      "Each suggestion names how many animals it would add. An empty screen never says " +
      '"try something else" without a number.',
  },

  // --- Gallery error - see the uk key's own note ---
  galleryError: {
    eyebrow: "DIDN'T LOAD",
    title: "The page couldn't be loaded.",
    body: "This isn't your fault or the shelter's. Your filters are saved.",
    action: "Try again",
    showAll: "Show all animals",
  },

  // --- Site-wide header links (Phase T) - see the uk key's own note ---
  nav: {
    animals: "Animals",
    savedWithCount: "Saved, {count}",
    about: "About",
    forShelters: "For shelters",
    saved: "Saved",
    kabinet: "Dashboard",
    kabinetEntry: "Shelter dashboard",
    menu: "Menu",
    skipToContent: "Skip to content",
  },

  siteNotFound: {
    eyebrow: "Not found",
    title: "There is no such page.",
    body: "The link may be out of date, or there is a typo in the address.",
    action: "To the home page",
  },
  cityLinks: {
    heading: "Cities",
  },

  // --- About page - see the uk key's own note ---
  about: {
    title: "About this project",
    intro:
      "{site} is a site where animals from shelters across Ukraine look for a home. One person builds it, in their free time and independently: there is no team and no investor. It is not a state or city service.",
    independent: "{site} is run by one person, independently. It is not a state or city service.",
    free: "The site is free for shelters, with no paid tiers. If that ever changes, every shelter will know well in advance, not after the fact.",
    money:
      '{site} never touches money: no payment processing, no commission, no donations collected through the platform. The "Support the shelter" button links to the shelter\'s own page on another service (for example, monobank) – the site only shows the link; the money goes directly, and you can see exactly where. The button exists only for verified shelters.',
    analytics:
      "The site collects basic visit statistics – how many people visit and how fast the pages load – with no advertising.",
    dataSummary:
      "In short: I don't sell data and show no ads. Someone looking for an animal needs no account – the site sets one cookie, only when you open a shelter's contacts. Shelters give as much data as verification and the dashboard need; a shelter's exact address and its administrators' emails are never shown publicly.",
    dataLink: "All the details are in the {link}.",
    dataLinkLabel: "privacy policy",
    /** Template: "Get in touch: {contact}" */
    contact: "Get in touch: {contact}",
    sources: {
      heading: "Data sources",
      intro:
        "The list of settlements is taken from the codifier of administrative-territorial units and territories of territorial communities (Ministry of Development).",
      datasetLink: "Dataset on data.gov.ua",
      edition: "Edition of 7 July 2026 (order No. 1321).",
      licenceLink: "Creative Commons Attribution licence",
      changes:
        "Changes: Latin transliteration, search keys and page addresses added, apostrophes made uniform, city districts not included.",
    },
  },

  /**
   * «Для притулків» (Phase T) - see the uk key's own note.
   *
   * ⚠ Pending in BOTH locales, deliberately. The Ukrainian is written first,
   * from `docs/prytulkam-argument.md`; the English is written from the
   * finished Ukrainian at the native-speaker pass, not the other way round.
   * Filling this side in first would make it the de-facto source and
   * reintroduce exactly the translated-from-English register D3 flagged.
   */
  forShelters: {
    title: "For shelters",
    /** Real copy in both locales - see the uk key's own note. */
    headings: {
      whatThisIs: "What this is",
      cost: "What it costs",
      whatHappensToAnimals: "What happens to your animals",
      whoContactsWhom: "Who contacts whom",
      money: "About money",
      verification: "What «verified» means",
      whatToPrepare: "What to prepare",
      whyHowOften: "Why say how often you update your cards",
      whenAnimalFindsHome: "When an animal finds a home",
      howToLeave: "If you want to leave",
      whoIsBehindThis: "Who is behind this",
      howToStart: "How to start",
    },
    whatThisIs: `${COPY_PENDING} 1. What this is – one sentence.`,
    cost: `${COPY_PENDING} 2. What it costs – nothing, now and later.`,
    whatHappensToAnimals: `${COPY_PENDING} 3. What happens to their animals.`,
    whoContactsWhom: `${COPY_PENDING} 4. Who contacts whom.`,
    noObligation: `${COPY_PENDING} 4b. No lead queue, nothing to answer.`,
    money: `${COPY_PENDING} 5. Money – never touched.`,
    verification: `${COPY_PENDING} 6. What "verified" means.`,
    verificationOpenToVolunteers:
      "I verify unregistered initiatives by hand and remotely too: I look at your pages, how long and how " +
      "regularly you have been showing animals, and what others write about you. If that is not enough, I " +
      "will write to you and ask for a reference – from a neighbouring shelter or a vet clinic you work " +
      "with – or a short conversation.",
    whatToPrepare: `${COPY_PENDING} 7. What to prepare.`,
    whyHowOften: `${COPY_PENDING} 8. Why say how often you update your cards.`,
    whenAnimalFindsHome: `${COPY_PENDING} 9. When an animal finds a home.`,
    howToLeave: `${COPY_PENDING} 9b. How to leave – write, and everything is removed; no reason needed, only a confirming email.`,
    whoIsBehindThis: `${COPY_PENDING} 10. Who is behind this.`,
    howToStart: `${COPY_PENDING} 11. How to start – write to {contact}.`,
    signInLink: `Sign in to the dashboard`,
  },
  registration: {
    title: "Register your shelter",
    lead: "It takes 3 minutes. Then I check your shelter, usually within 2 days.",
    ctaScroll: "Register a shelter",
    name: {
      label: "Name of the shelter or initiative",
      help: "This is how people will see you on the site.",
    },
    city: {
      label: "City",
      help: "You can change the city for individual animals in the dashboard.",
    },
    link: {
      label: "Website or social media page",
      placeholder: "instagram.com/your_shelter",
      help: "I check the shelter through this link.",
    },
    contact: {
      label: "Phone or Telegram for people · optional",
      placeholder: "+380… or @name",
      help: "People who want to adopt will write here.",
    },
    email: {
      label: "Email",
      help: "You will sign in to the dashboard with it. Not shown on the site.",
    },
    password: {
      label: "Password",
      help: "At least {min} characters.",
    },
    passwordRepeat: { label: "Repeat the password" },
    consent: "By registering you accept the {rules} and the {privacy}.",
    consentRules: "rules",
    consentPrivacy: "privacy policy",
    submit: "Register a shelter",
    submitting: "Registering…",
    help: "Want me to help? Write to me on Telegram {telegram} or at {email}",
    errors: {
      required: "Fill in this field.",
      nameRequired: "Enter the name of the shelter or initiative.",
      organisationKind: "Choose who you are.",
      city: "Choose a city from the list.",
      linkRequired: "Add a link to a website or a social media page.",
      link: "That doesn't look like a link. For example: instagram.com/your_shelter",
      contact: "Enter a phone as +380… or a Telegram name with @.",
      email: "Check the email.",
      passwordShort: "The password is too short: at least {min} characters.",
      passwordMismatch: "The passwords don't match.",
      summary: "Check these fields:",
      rateLimited: "Too many attempts. Try again in a few minutes.",
      unavailable: "The shelter could not be registered just now. Try again in a few minutes.",
      emailTaken: "This email is already registered. Sign in or reset the password.",
      generic: "Registration failed. Try again or write to me.",
      dailyCap:
        "Too many applications right now. Please try again tomorrow or write to me at {email}.",
    },
    signInPrompt: { text: "No dashboard yet?", link: "Register a shelter" },
    whatToPrepareAccess:
      "You create the dashboard yourself, with the form on this page. If you prefer, write to me and I'll create it for you.",
    howToStart:
      "Register the shelter with the form on this page – it takes 3 minutes. Then I check the shelter, usually within 2 days. If you prefer, write to {contact}: who you are and how many animals you have – and I'll create the shelter myself.",
    rules: {
      title: "Rules for shelters",
      items: [
        "Publish only animals that really are looking for a home.",
        "Photos and descriptions are real and your own.",
        "Opika is not for selling animals.",
        "An animal found a home – remove its card.",
        "Contacts must work: people are waiting for an answer.",
        "Use the details of people who write to you only for the adoption.",
      ],
      enforcement: "If the rules are broken, I may suspend the shelter, and I'll write to you why.",
    },
    privacy:
      "When a shelter registers, I receive its name, city, email, website or social media link and the contact for people. The email is for signing in and messages and is never shown on the site. Applications without a confirmed email are deleted after 14 days, rejected ones after 30.",
    rejectionReasons: {
      not_animal_welfare: "This isn't a shelter or an animal-welfare initiative",
      duplicate_submission: "This shelter is already on Opika",
      identity_unverifiable: "I couldn't check it through the link – write to me",
      other: "Other: {text}",
    },
    emailConfirmed: "Email confirmed. I'll check the shelter, usually within 2 days.",
    confirmLinkExpired: "The link has expired. Sign in to the dashboard and send the email again.",
    notMeDone: "The application is deleted. If this is a mistake, write to me at {email}.",
    confirmEmailPrompt: "Press the button to confirm the address {email}.",
    notMePrompt:
      "If you didn't register a shelter, press the button\u00a0– I'll delete the application created with your address.",
    notMeLinkExpired:
      "The link no longer works. If someone registered a shelter with your address\u00a0– write to me at {email}.",
    notMeAfterApproval:
      "The shelter is already approved, so the application can't be deleted from the link. If you didn't register this shelter, write to me at {email}.",
    emailTakenSignIn: "Sign in",
    emailTakenReset: "Reset password",
    steps: { one: "Step 1 of 2 · About the shelter", two: "Step 2 of 2 · Your account" },
    next: "Next",
    recap: "{name}, {city}.",
    change: "Change",
    back: "← Back",
    footer: { text: "Already have a dashboard?", link: "Sign in" },
    assistance: { text: "Need help?", link: "Write to me" },
    signedIn: {
      admin: "You are already signed in as {email}.",
      toKabinet: "Go to the dashboard",
      signOut: "Sign out",
      operator: "You are signed in as the operator. Registration is for shelters.",
      toApplications: "To applications",
    },
    page: {
      lead: "List your shelter's or initiative's animals on {site} – people will find them by city, age and size.",
      leadShort: "Free, no ads or fees. Registration takes 3 minutes.",
      benefits: [
        "Free, no ads or fees",
        "Registration takes 3 minutes, you add animals right away",
        "I check the shelter, usually within 2 days",
        "People write to you directly",
      ],
      jump: { verification: "How I check a shelter", rules: "Rules", questions: "Questions" },
      howItWorks: {
        title: "How it works",
        steps: [
          {
            title: "You register the shelter",
            body: "A few fields and a password, the dashboard right away.",
          },
          {
            title: "You add animals",
            body: "Photos, age, temperament. While I check – as drafts.",
          },
          { title: "People write to you", body: "Contacts on the card, no middlemen." },
        ],
      },
      questions: {
        overline: "Shelters' questions",
        title: "Everything worth knowing",
        groups: {
          moneyContacts: "Money and contacts",
          verificationRules: "Checks and rules",
          animalCards: "Animal cards",
          aboutProject: "About the project",
        },
      },
    },
  },
  kabinet: {
    application: {
      pending:
        "I'm checking your shelter, usually within 2 days. Meanwhile you can fill in the profile and add animals as drafts: they can be published after the check.",
      confirmEmail:
        "Confirm your email – I sent a message to {email}. Without it I can't approve the shelter.",
      confirmEmailResend: "Send again",
      changeEmail: {
        action: "Change email",
        title: "New sign-in email",
        emailLabel: "Email",
        hint: "The confirmation email goes to the new address. You will sign in with it from now on.",
        submit: "Change and send the email",
        done: "I sent an email to {email}.",
        sameEmail: "That's the same address.",
        unavailable: "Couldn't change the email right now. Try again in a few minutes.",
        failed: "Couldn't change the email. Try again or write to me.",
        sentFailed: "The email address changed, but the email didn't go out – press “Send again”.",
      },
      approved: "The shelter is approved. You can publish animals now.",
      approvedNoContact: "The shelter is approved. To publish animals, add a contact.",
      approvedClose: "Close",
      publishBlocked: "You can publish after the shelter is checked.",
      publishNoContact: "Add at least one contact so people can reach you.",
      publishNoContactLink: "Add contact",
      draftCap: "Before the check you can add at most 30 drafts.",
      donationBlocked: "You can add a fundraising link after the shelter is checked.",
      earlyListingDaysLeft: {
        one: "Until the showing ends: {count} day",
        few: "Until the showing ends: {count} days",
        many: "Until the showing ends: {count} days",
      },
    },
    location: {
      title: "Where the animal is now",
      shelter: "In the shelter's city ({city})",
      other: "In another city",
      shelterCities: "Animals in: {cities}",
    },
    applications: {
      title: "Applications ({count})",
      noContact: "Contacts: not provided",
      emailConfirmed: "Email confirmed",
      emailUnconfirmed: "Email not confirmed",
      duplicate: "Possible duplicate: {name} ({why})",
      duplicateWhy: {
        same_name_city: "same name and city",
        same_email: "same email",
        same_link: "same link",
      },
      drafts: "Drafts: {count} · photos: {photos}",
      waitingLong: "Waiting over 36 hours",
      cardUnreadable: "This application couldn't be shown. Open the shelter in the list to see it.",
      accept: "Approve",
      reject: "Reject",
      verify: {
        confirm: "Checked – verify",
        asNgo: "Checked – NGO or fund",
        asFop: "Checked – sole proprietor",
        openSourcesChecked: "Open sources checked",
        noLink: "The application has no link to the shelter's page – check it on the card.",
        openCard: "Open the card",
      },
      sent: {
        verified: "Approved and verified",
        accepted: "Approved",
        donationApproved: "Link approved",
        undo: "Undo",
        failed: "Couldn't approve: {reason}. Try again.",
      },
      funnel: {
        title: "Registrations in 30 days",
        registered: "Registered",
        email_confirmed: "Confirmed email",
        first_draft: "Added a draft",
        approved: "Approved",
        first_published: "Published an animal",
      },
    },
    units: {
      hours: { one: "{count} hour", few: "{count} hours", many: "{count} hours" },
      minutes: { one: "{count} minute", few: "{count} minutes", many: "{count} minutes" },
      days: { one: "{count} day", few: "{count} days", many: "{count} days" },
      years: { one: "{count} year", few: "{count} years", many: "{count} years" },
    },
    operatorStatus: {
      application: "Application",
      pending: "Waiting",
      under_review: "Under review",
    },
    organisationKind: {
      label: "Who you are",
      empty: "Choose",
      notChosen: "Not given",
      options: {
        shelter: "Shelter",
        charity_fund: "Charity fund",
        public_organisation: "Public organisation",
        volunteer_initiative: "Volunteer initiative",
        individual_volunteer: "Volunteer (private person)",
      },
    },
    cityPicker: {
      placeholder: "Start typing a name…",
      empty: "Nothing found",
      mustPick: "Choose a settlement from the list",
      tooShort: "Type at least two letters",
      loading: "Searching…",
      error: "The list did not load.",
      retry: "Try again",
      found: "Found: {count}",
      clear: "Clear",
      close: "Close",
    },
    dateField: {
      day: "Day",
      month: "Month",
      year: "Year",
      incomplete: "Give the full date: day, month and year.",
      noSuchDate: "There's no such date in the calendar.",
    },
    /**
     * The operator's name when `KABINET_OPERATOR_DISPLAY_NAME` is unset
     * (RS-Q2): the English sense of the Ukrainian, standing alone (a signature
     * line, a header) and mid-sentence (the locked note).
     */
    operatorFallbackName: "Site administrator",
    operatorFallbackNameInSentence: "site administrator",
    shell: {
      label: "Dashboard",
      toSite: "To the site",
      accountAndPassword: "Account and password",
      operator: "Operator",
      newTab: "(opens in a new tab)",
    },
    signInPage: {
      subtitle: "For shelters and volunteers who are already registered.",
      assistance: { text: "Can't sign in?", link: "Write to me" },
    },
    signIn: {
      pageTitle: "Sign in to the dashboard",
      title: "Sign in to the dashboard",
      intro:
        "For shelters and the site administrator. Sign in with a password or with a link that arrives by email.",
      emailLabel: "Email address",
      passwordLabel: "Password",
      showPassword: "Show password",
      hidePassword: "Hide password",
      submitPassword: "Sign in",
      useLink: "Send a sign-in link",
      forgot: "Forgot your password?",
      wrongCredentials:
        "Couldn't sign in. Check the address and password, or send yourself a sign-in link.",
      throttled: "Too many sign-in attempts. Try again in {minutes} min.",
      failed: "Could not reach the site. Check your connection and try again.",
      sendFailed: "The link could not be sent. Check your connection and try again.",
      notSent: "The email could not be sent just now. Try again in a few minutes.",
      unavailable: "Could not sign in just now. Try again in a few minutes.",
      sentTitle: "Check your email",
      sentBody:
        "If this address is on the list, a sign-in link will arrive at {email}. It works for 15 minutes and opens on any device.",
      spamNote: "No email? Check «Spam» and «Promotions». You can send it again after 60 seconds.",
      resend: "Send again",
      resendIn: "Send again · {time}",
      otherAddress: "A different address",
    },
    setPassword: {
      title: "Create a password",
      intro: "The password for the dashboard of «{shelter}». You sign in as: {email}.",
      newLabel: "Password",
      repeatLabel: "Repeat the password",
      hint: "At least {min} characters",
      remaining: {
        one: "{n} more character",
        few: "{n} more characters",
        many: "{n} more characters",
      },
      enough: "Long enough",
      submit: "Save and sign in",
    },
    password: {
      tooShort: "The password is too short. Minimum characters: {min}.",
      tooLong: "The password is too long. Maximum characters: {max}.",
      common: "This password is too easy to guess. Choose another.",
      personal:
        "The password can't contain your email address (even the part before the @), the shelter's name or the site's name.",
      mismatch: "The passwords don't match.",
      changeUnavailable: "The password could not be changed just now. Try again in a few minutes.",
    },
    forgot: {
      title: "Forgot your password?",
      intro: "Enter the email address you sign in to the dashboard with.",
      submit: "Send the link",
      sent: "If this is a shelter dashboard administrator's address, a link for a new password has been sent to it. It works for {minutes} min.",
      throttled: "Too many requests. Try again later.",
    },
    reset: {
      title: "New password",
      submit: "Save the password",
      done: "Password changed, and you have been signed out on every device. Sign in with the new password.",
      invalidLink: "The link has expired or has already been used. {link}",
      invalidLinkText: "Get a new link",
    },
    changePassword: {
      title: "Change password",
      currentLabel: "Current password",
      newLabel: "New password",
      submit: "Change password",
      done: "Password changed. Other devices have been signed out; you stay in the dashboard here.",
      wrongCurrent: "The current password is wrong.",
      noPasswordYet:
        "There is no password yet. You can create one through «Forgot your password?» on the sign-in page.",
    },
    profile: {
      pageTitle: "Shelter · {shelter}",
      title: "Shelter",
      phoneTitle: "Shelter",
      intro: "What people looking for an animal see about you on every card.",
      role: "shelter administrator",
      signOut: "Sign out",
      viewOnSite: "Shelter page on the site",
      signOutFailed:
        "Sign-out didn't go through, so you are still signed in. Check the connection and try again.",
      contactsTitle: "Contacts",
      contactsNote:
        "A person sees these contacts when they tap «Write to the shelter», and writes to you themselves. Messages go directly, with no one in between.",
      donationTitle: "Fundraising",
      donationLink: "Fundraising link",
      donationNote: "https only. No money passes through the site: this is an external link.",
      donationPending: "The proposed link is waiting for me to check it.",
      pendingNote:
        "I carry out the verification myself. If open sources don't give me enough information, I'll write to you. Until it is finished, only you can see your animals.",
      pendingNoteLead:
        "I carry out the verification myself. If open sources don't give me enough information, I'll write to you.",
      earlyListingBanner: "Your cards are shown with the label «under review» until {date}.",
      earlyListingEnded: "Showing your cards with the label «under review» ended on {date}.",
      lockedTitle: "Set during verification",
      lockedNote:
        "{operator} sets these details while verifying the shelter. Here they are read-only.",
      legalName: "Legal entity",
      edrpou: "EDRPOU code",
      contactPerson: "Contact person",
      registrationStatus: "Registration status",
      statusSince: "{status} · since {date}",
      address: "Premises address",
      premisesFosterHomes: "None: the animals live in foster homes",
      addressNote: "People looking for an animal don't see the exact address, only the city.",
    },
    profileStatus: {
      application: "Under verification",
      pending: "Under verification",
      under_review: "Under verification",
      verified: "Verified",
      rejected: "Rejected",
      paused: "Paused",
      suspended: "Suspended",
    },
    profileChannel: {
      phone: "Phone",
      telegram: "Telegram",
      viber: "Viber",
      email: "Email",
      website: "Website",
      instagram: "Instagram",
      facebook: "Facebook",
      whatsapp: "WhatsApp",
      form: "Application form",
    },
    profileNotRecorded: "Not recorded",
    notFilledYet: "Not filled in yet",
    profileTabs: {
      label: "Shelter sections",
      profile: "Profile",
      verification: "Verification",
      profileNote: "What people see on the shelter's page.",
      view: "View",
    },
    profileEdit: {
      identity: {
        cityLocked: "The city was confirmed during verification. To change it, write to me.",
      },
      saveBar: {
        unsaved: "You have unsaved changes",
        cancel: "Cancel",
        allSaved: "All changes saved",
        checkFields: {
          one: "Check {n} field",
          few: "Check {n} fields",
          many: "Check {n} fields",
        },
        show: "Show",
        failed: "Could not save",
      },
      actions: {
        save: "Save",
        cancel: "Discard changes",
        liveOnSave: {
          contacts:
            "People see the new contacts as soon as you save, when they tap «Write to the shelter».",
          about: "The text appears on the shelter page as soon as you save.",
        },
        unsavedLeave: "Your changes aren't saved. Leave anyway?",
      },
      state: {
        saving: "Saving…",
        saved: "Saved.",
        savedAt: "Saved at {time}",
        failed: "Didn't save, so nothing changed on the cards. Check the connection and try again.",
        retry: "Try again",
      },
      errors: {
        conflict:
          "Someone changed the profile after you opened it. Your changes aren't saved. Here is the current version: make your changes again.",
        conflictReload: "Show the current version",
        illegalTransitionPause:
          "Enquiries can't be paused right now: the shelter's status has changed. Reload the page.",
        illegalTransitionResume:
          "Enquiries can't be resumed from here right now: the shelter's status has changed. Write to me.",
        phoneFormat:
          "Enter a Ukrainian number: +380 and 9 more digits, for example +380 67 123 45 67.",
        telegramFormat:
          "A Telegram username: 5-32 Latin letters, digits or underscores. The @ is optional.",
        viberFormat:
          "Enter a Ukrainian number: +380 and 9 more digits, for example +380 67 123 45 67.",
        emailFormat: "That doesn't look like an email address.",
        httpsOnly: "Only links that start with https://.",
        donationUserinfo:
          "The link must not contain a name or password before the site address (as in https://name@site). Copy the address from the browser bar.",
        donationIdn:
          "Addresses with Cyrillic letters (or starting with «xn--») are not accepted. Use a fundraising page on a service with a Latin address, such as monobank.",
        donationCheckoutSession:
          "This is a one-time payment page; it will stop working. Add a permanent link: the fundraising page on your website or a monobank jar.",
        donationIpHost:
          "Enter an ordinary link with the site's name – no IP address or port number.",
        notAUrl: "That doesn't look like a link.",
        instagramFormat:
          "An Instagram username: up to 30 Latin letters, digits, dots or underscores. A profile link works too.",
        facebookFormat:
          "A link to a Facebook page is needed, for example https://www.facebook.com/…",
        aboutTooLong: "The text is longer than {max} characters. Shorten it to save.",
      },
      contacts: {
        otherLabel: "Another way to reach you",
        otherKind: "Kind",
        phonePlaceholder: "+380 …",
        telegramPlaceholder: "@username",
        formPlaceholder: "https://…",
        formHint:
          "A link to the form you ask people to fill in before meeting. It comes first among the contacts.",
        removeOther: "Remove",
        addOther: "Add another way to reach you",
        atLeastOne: "Keep at least one way to reach you.",
        tooMany: "You can keep up to {max} other ways to reach you. Remove the extra ones to save.",
      },
      about: {
        hint: "Tell people who you are and how you work. It helps to say how often you update your cards.",
      },
      donation: {
        optional: "· optional",
        previewLabel: "This is how people will see it:",
        previewLabelUnverified:
          "This is how people will see it once the shelter passes verification:",
        previewHost: "{host} ↗",
        propose: "Send for checking",
        proposeNote:
          "The new link appears as soon as I check it, if the shelter has already passed verification. Until then people see the current one, if there is one.",
        pendingTitle: "Waiting to be checked",
        pendingHost: "Proposed: {host}",
        pendingSince: "Sent {date}",
        cancelProposal: "Withdraw the proposal",
        proposed: "Sent. I'll check the link.",
        cancelled: "Proposal withdrawn. The current link stays.",
        replaceNote: "Sending another link replaces the one waiting to be checked.",
        failed: "Not sent. Check the connection and try again.",
        declined: "The last proposed link wasn't approved. If it isn't clear why, write to me.",
        removed:
          "The fundraising link is no longer shown: {code}. {note} Send a new one and I will check it.",
        suspendedNote:
          "While the shelter is suspended, the fundraising link is not shown. After reinstatement I will check it again.",
        reinstatedPending: "The link {host} is waiting for me to approve it again.",
      },
      pause: {
        button: "Pause enquiries",
        resumeButton: "Resume enquiries",
        pausedLine: "Enquiries paused since {date} · {reason}",
        dialogTitle: "Pause enquiries?",
        dialogBody:
          "While enquiries are paused, your animals are not in the gallery or search. Animal and shelter pages open by direct link and show that enquiries are paused.",
        reasonLabel: "Reason",
        reasonPlaceholder: "Choose a reason",
        reason: {
          seasonal_closure: "Seasonal break",
          relocation: "Moving",
          capacity_reached: "No free places",
          staff_shortage: "Short of volunteers",
          other: "Other",
        },
        noteLabel: "Note",
        noteHint:
          "You, the shelter's other administrators and I see the note. People looking for an animal don't.",
        confirm: "Pause enquiries",
        cancel: "Cancel",
        close: "Close",
        paused: "Enquiries paused.",
        resumed: "Enquiries resumed. Your animals are shown again.",
      },
      logo: {
        title: "Shelter logo",
        add: "Add logo",
        change: "Change logo",
        remove: "Remove logo",
        uploading: "Uploading…",
        updated: "Logo updated.",
        removed: "Logo removed.",
        removeFailed: "Couldn't remove the logo. Check your connection and try again.",
        rejected: "This file doesn't work as a logo. Try a different image.",
        rateLimited: "Too many attempts in a short time. Try again shortly.",
        uploadsUnavailable: "Logo uploads aren't available on this version of the site.",
        failed: "The logo didn't upload. Check your connection and try again.",
      },
    },
    listingStatus: {
      draft: "Draft",
      published: "Published",
      reserved: "Being arranged",
      adopted: "Home",
      withdrawn: "Taken down",
    },
    animalForm: {
      pageTitleNew: "New animal",
      pageTitleEdit: "{name}",
      titleNew: "New animal",
      backToList: "← Animals",
      header: {
        createdNotPublished: "Created {when} · not in the gallery yet",
      },
      sections: {
        basics: "Basics",
        about: "About the animal",
        health: "Health",
        publication: "Publishing",
        tabsLabel: "Card sections",
        badgeComplete: "everything needed is filled in",
        badgeIncomplete: "needs more",
      },
      who: {
        title: "Who this is",
        nameLabel: "Name",
        nameHint:
          "What the animal is called at the shelter. Just the name; explanations belong in the description.",
        namePlaceholder: "For example, Lastivka",
        speciesLabel: "Species",
        sexLabel: "Sex",
        sexMale: "Boy",
        sexFemale: "Girl",
        sizeLabel: "Size",
        sizeNote:
          "There is no weight on purpose: a size judged by eye is more accurate than last year's number.",
        sizeHintUpTo: "up to {max} kg",
        sizeHintRange: "{min}–{max} kg",
        sizeHintFrom: "from {min} kg",
      },
      coat: {
        label: "Fur",
        short: "Short",
        long: "Long",
        unknown: "Not given",
      },
      colour: {
        title: "Coat colour",
        unknown: "Not given",
        other: "Other",
        customPlaceholder: "In your own words",
      },
      age: {
        title: "Age",
        modeLabel: "What is known about the age",
        modeBirthDate: "The birth date is known",
        modeBucket: "The age on a given date is known",
        modeBirthDateShort: "Birth date",
        modeBucketShort: "Age on a date",
        modeNote:
          "Both ways are equally good. The site keeps exactly what you entered and works the age out from there.",
        birthDateLabel: "Birth date",
        bucketLabel: "Age on that date",
        bucketRangeUnder: "under {max}",
        bucketRange: "{min}–{max}",
        bucketRangeFrom: "{min}+",
        asOfLabel: "As of",
        asOfHint: "When you made this estimate. Usually the day the animal came to the shelter.",
        adopterSees: "People looking for an animal will see: «{label}».",
        uncertain:
          "The age was given as of {when}. The card now says «{label}». If the animal is older than that, update the age.",
      },
      description: {
        title: "Description",
        prompt: "What you would tell someone standing by the enclosure.",
        label: "About the animal",
        hint: "Plain text, no formatting.",
        counter: "{count} of {max} characters",
        counterOver: "Characters over the limit: {over}",
      },
      temperament: {
        title: "Temperament",
        hint: "You can choose several. Optional.",
        other: "Other",
        customPlaceholder: "In your own words",
      },
      health: {
        title: "Medical",
        confirm: "Done",
        unknownNote:
          "«Not recorded» is an honest answer. People looking for an animal will see «Not recorded», not «no».",
        registryReadOnly:
          "Confirmed by the state animal registry. This line can't be changed here.",
      },
      medicalNotes: {
        title: "Anything else worth knowing about their health",
        hint: "Optional. People looking for an animal will see this text under «Medical».",
        publicNote:
          "Everyone can see the notes on the animal's page, so don't write people's names or contact details here.",
      },
      photos: {
        title: "Photos",
        counter: "{n} of {max}",
        orderHint: "Hold and drag a photo to change the order. The first photo is the cover.",
        keyboardHint: "To move the photo one place, press Alt and the left or right arrow.",
        infoLabel: "About photos",
        infoText:
          "Any photo from a phone or computer will do. Large photos are compressed before they are sent, so less mobile data is used. The place the photo was taken and other hidden data are removed automatically.",
        addTile: "Add a photo",
        addLeft: "{left} more",
        addDrop: "you can drop files here",
        dragPickUp: "Photo {n} picked up. Position {pos} of {total}.",
        dragMove: "Position {pos} of {total}.",
        dragDrop: "The photo is now at position {pos} of {total}.",
        dragCancel: "Move cancelled.",
        preparing: "Preparing the photo…",
        uploading: "Uploading the photo…",
        uploadingProgress: "Uploading · {percent} · {sent} of {total} MB",
        processing: "Processing the photo…",
        done: "Done",
        coverChip: "{n} · Cover",
        failed: "Didn't upload",
        dismissFailed: "Remove",
        dismissFailedName: "Remove the photo that didn't upload",
        tileLabel: "Photo {n} of {total}",
        removeLabel: "Remove photo {n}",
        limitNote: "Limit reached: {max} photos. Remove one to add a new one.",
        lastPhotoKept: "People can see this card, so one photo has to stay.",
        lastPhotoKeptNotShown:
          "The card is published, so one photo has to stay, even while nobody can see it yet.",
        added: "Photo added.",
        removed: "Photo removed",
        reordered: "Order changed.",
        conflict: "The photos changed in another window. Here is the current set; try again.",
        removedStillReachable:
          "The photo is gone from the card. The file itself isn't deleted right away; if it needs to go completely, write to me.",
        dateNote:
          "Every change to the photos updates the date on the card, and it moves back among the freshest.",
        cropTitle: "Crop photo {n}",
        cropHint: "Move and zoom the photo so the animal is inside the frame.",
        cropAreaLabel: "Crop frame. Arrow keys move the photo.",
        zoomIn: "Zoom in",
        zoomOut: "Zoom out",
        cropPreview: "How the photo will look on the card",
        cropThumbPreview: "Thumbnail",
        cropSave: "Save the crop",
        cropped: "Crop saved.",
        cropLegacyNote:
          "Added before cropping existed, so it can only be zoomed. To pick another frame, add the photo again.",
        cropLoadFailed: "Couldn't open the photo. Try again.",
        cropReset: "Go back to the automatic crop",
      },
      photoErrors: {
        unsupportedFormat: "Save the photo as JPEG or PNG",
        unreadable: "This file couldn't be opened as a photo.",
        notReadable: "This file couldn't be read. Pick it again or take a screenshot of it.",
        tooLarge: "Even after shrinking, this photo is too large. Try another one.",
        rejected: "The site can't use this file as a photo.",
        limitReached: "This animal already has {max} photos.",
        rateLimited: "Too many photos in a short time. Try again a little later.",
        uploadsUnavailable: "Photos can't be uploaded on this version of the site.",
      },
      draft: {
        savedAt: "Draft saved at {time}",
        notVisible: "People looking for an animal don't see this draft.",
        notSavedYet: "A name and a species are needed to save a draft.",
        saveFailed:
          "The draft wasn't saved. Check the connection; everything you typed stays here.",
      },
      listed: {
        /** A listed card's save button, shown only while it has unsaved edits. */
        saveChanges: "Save changes",
        liveOnSave: "Changes appear on the card as soon as you save.",
        notShownNow: "Nobody can see this card right now.",
        dateUnchanged:
          "Editing the text doesn't change the «Updated» date. Your confirmation in the animal list does, and so does any photo change.",
      },
      publish: {
        button: "Publish",
        missing: "To publish, this still needs: {list}.",
        requiredTag: "needed to publish",
        missingTitle: "To publish, this still needs:",
        missingItem: "{field} ({tab})",
        allSet: "Everything needed is filled in. Ready to publish.",
        gap: {
          sex: "sex",
          size: "size",
          age: "age",
          description: "description",
          photo: "a photo",
        },
        done: "Published. People looking for an animal can see the card now.",
        publishedNotShown:
          "Published. People looking for an animal will see the card as soon as the shelter passes verification.",
        publishedListed:
          "Published. Everyone can see the card with the label «under review» while the shelter is being verified.",
        viewPublic: "Open the animal's page",
        stateChanged:
          "The card changed in another window. Reload the page to see the current version.",
      },
      errors: {
        conflict:
          "Someone changed this card after you opened it. Your latest changes weren't saved. Here is the current version; make them again.",
        registryConfirmed:
          "This is confirmed by the state animal registry and can't be changed here.",
        requiredOnceListed: "This card has been published, so its description can't be empty.",
        notFound: "This animal isn't in your list: the card was deleted, or the link is wrong.",
        loadFailed: "The card didn't load. Check the connection and try again.",
      },
      validation: {
        nameRequired: "A name is needed to save the draft.",
        speciesRequired: "Choose dog or cat to save the draft.",
        nameBrace: "A name can't contain curly braces.",
        nameTooLong: "The name is longer than {max} characters.",
        descriptionTooLong: "The description is longer than {max} characters.",
        medicalNotesTooLong: "The health note is longer than {max} characters.",
        birthDateFuture: "The birth date can't be in the future.",
        asOfFuture: "The «As of» date can't be in the future.",
        dateTooOld: "That date is too far back: more than {years} ago.",
      },
    },
    install: {
      appName: "Dashboard",
      appTitle: "Shelter dashboard",
      title: "The dashboard on your phone's screen",
      body: "Add an icon, and the dashboard opens with one tap.",
      action: "Add icon",
      notNow: "Not now",
      close: "Close",
      menuHint: "Open the browser's menu and choose “Add to Home Screen” or a similar item.",
      openInBrowser: "To add an icon, open this page in a browser",
      iosSteps: {
        share: {
          before: "Tap “Share”",
          after: ". If you can't see it, tap “…” first.",
        },
        chromeShare: {
          before: "Tap",
          icon: "Share…",
          after: "next to the address bar.",
        },
        choose: "Scroll the list and choose “Add to Home Screen”.",
        add: "Tap “Add”.",
      },
    },
    animalList: {
      pageTitle: "Animals",
      title: "Animals",
      confirmHint:
        "Every few weeks, confirm that an animal is still looking for a home: people see when its card was last updated.",
      captionCards: {
        one: "{count} card",
        few: "{count} cards",
        many: "{count} cards",
      },
      add: "Add an animal",
      addShort: "Add",
      sexNotStated: "sex not stated",
      filter: {
        label: "Show",
        all: "All",
        draft: "Drafts",
        published: "Published",
        reserved: "Arranging",
        adopted: "Home",
        withdrawn: "Withdrawn from display",
        withCount: "{label} · {count}",
      },
      row: {
        adoptedSince: "Home since {date}",
        showcaseOn: "On the «Already home» page",
        showcaseOff: "Not shown on «Already home»",
        showcaseShow: "Show on «Already home»",
        showcaseHide: "Hide from «Already home»",
        showcaseShowNamed: "Show on «Already home»: {name}",
        showcaseHideNamed: "Hide from «Already home»: {name}",
        withdrawnOn: "Withdrawn from display {date} · {reason}",
        more: "More",
      },
      orderInfoLabel: "How the list is ordered",
      actions: {
        edit: "Edit",
        editNamed: "Edit {name}",
        restore: "Back to drafts",
        deleteDraft: "Delete draft",
      },
      statusMenu: {
        label: "Status: {status}. Change the status of {name}",
        adopt: "Already home…",
        withdraw: "Withdraw from display…",
      },
      more: {
        label: "More actions: {name}",
        openOnSite: "Open on the site",
        copyLink: "Copy link",
      },
      confirm: {
        stillLooking: "Still looking",
        stillArranging: "Still arranging",
        doneNamed: "{name}: confirmed today.",
        undone: "Undone: the card shows its previous date again.",
        undoExpired:
          "It can't be undone any more: the time ran out or the card changed. The card shows today's date.",
        failed:
          "Not confirmed: the card's date hasn't changed. Check the connection and try again.",
      },
      adoptDialog: {
        title: "Is {name} already home?",
        body: "The card leaves search, and it can't be put back there.",
        confirm: "Yes, home",
        showcaseLabel: "Show on the «Already home» page",
        showcaseHint:
          "The page will show the photo, the name, the shelter's name, the town and the month the animal went home. The animal's own page will say it is home for 90 more days. Nothing about the family is there. You can hide it at any time.",
      },
      withdrawDialog: {
        title: "Withdraw from display: {name}?",
        body: "People looking for an animal won't see the card any more, and its page will say the animal is no longer there. The card stays in your list and can be moved back to drafts. If it is published again, the date and the waiting time start from that day.",
        adoptedHint: "If the animal found a home, mark it «Already home» instead.",
        confirm: "Withdraw from display",
      },
      withdrawReason: {
        adopted_elsewhere: "found a home another way",
        transferred: "moved to another shelter",
        deceased: "the animal died",
        listing_error: "added by mistake",
        other: "another reason",
      },
      moved: {
        reserved: "{name}: started arranging.",
        released: "{name}: looking for a home again.",
        adopted: "{name}: already home.",
        withdrawn: "{name}: withdrawn from display.",
        restored: "{name}: back in drafts.",
        showcaseShown: "{name}: shown on «Already home».",
        showcaseHidden: "{name}: hidden from «Already home».",
      },
      deleteDialog: {
        title: "Delete the draft «{name}»?",
        body: "It disappears from your list for good.",
        photosStay:
          "The photo files aren't deleted at once; if they must go completely, write to me.",
        confirm: "Delete",
      },
      deleted: "Draft «{name}» deleted.",
      stale: {
        line: {
          one: "{count} card not updated for a long time",
          few: "{count} cards not updated for a long time",
          many: "{count} cards not updated for a long time",
        },
        countCards: {
          one: "{count} card",
          few: "{count} cards",
          many: "{count} cards",
        },
        caption:
          "People looking for an animal see an old date on them. If nothing has changed, a tap on «Still looking» or «Still arranging» is enough.",
        showAll: "Show all",
      },
      paused: {
        hidden:
          "While enquiries are paused, your animals are not in the gallery or search. Animal and shelter pages open by direct link and show that enquiries are paused.",
      },
      notVisible: {
        pending: "Your animals appear in the gallery as soon as the shelter passes verification.",
      },
      orderNote:
        "In the gallery, cards are ordered by date: the visitor chooses between the freshest first and those who have waited longest (among cards updated in the last 30 days). The order can't be changed and a card can't be moved up here.",
      empty: {
        title: "No animals here yet.",
        body: "Add the first one. People looking for an animal see the card once it is published.",
        add: "Add the first animal",
        caption: "A name and a species are enough to save a draft; the rest can be added later.",
      },
      loading: "Loading",
      loadMore: "Show more",
      filterEmpty: "No cards in this group yet.",
      loadFailed: "The list didn't load. Check the connection and try again.",
      errors: {
        rateLimited: "Too many actions in a short time. Wait a minute and try again.",
        actionFailed: "That didn't work. Check the connection and try again.",
      },
    },
    nav: {
      label: "Dashboard sections",
      animals: "Animals",
    },
    deleteDraft: {
      refused: {
        wasPublished:
          "This card has been published before, so it can't be deleted. It stays in your list as a draft, and people looking for an animal don't see it.",
      },
    },
    support: {
      title: "You are viewing the dashboard of «{shelter}»: view only, nothing can be changed",
      body: "This is how the shelter's administrator sees the dashboard.",
      exit: "Leave support mode",
      exitFailed: "Could not leave support mode. Try again.",
      viewingAs: "as the shelter administrator",
      signOutDisabled: "Sign-out disabled",
    },
    /** The English sense of uk.ts's final Ukrainian (2026-10-14); both emails are signed `{operator}`. */
    email: {
      applicationConfirm: {
        subject: "Confirm your email for {site}",
        body: "Hello. You registered the shelter «{name}» on {site}. Confirm your email so I can check and approve the shelter:",
        action: "Confirm email",
        notYou: "If this wasn't you, press «Not me» and I'll delete the application.",
        notYouAction: "Not me",
        signature: "{operator}, {site}",
      },
      applicationApproved: {
        subject: "The shelter «{name}» is approved",
        body: "I checked your shelter – all is well. You can publish animals now:",
        action: "Open the dashboard",
        pending:
          "For now the shelter's name carries the «Under verification» label. If open sources don't give me enough information for the full check, I'll write to you.",
      },
      applicationRejected: {
        subject: "The application of the shelter «{name}»",
        body: "Thank you for the application. I can't approve it right now. Reason: {reason}.",
        contact:
          "If this is a mistake or you want to clarify something, write to me at {email} or on Telegram {telegram}.",
        retention: "I'll delete the application's data after 30 days.",
      },
      operatorNewApplication: {
        subject: "New application: {name}, {city}",
        action: "Open applications",
      },
      registrationCapHit: {
        subject: "Registration email limit reached for today",
        body: "{count} registration and re-confirmation emails were sent today – the daily limit. Until the end of the day new registrations see «Too many applications». Check «Заявки» for signs of abuse: many applications with the same names, links or email domains.",
        action: "Open «Заявки»",
      },
      notificationCapWarning: {
        subject: "Notification emails: 80% of today's limit used",
        body: "{count} of {cap} notification emails have already been sent today (dashboard events, reminders, retries). After {cap}, new notifications are not sent until the end of the day. If this is not a normal day, check whether a mailing is stuck in a loop.",
      },
      signIn: {
        subject: `A sign-in link for the shelter's dashboard`,
        intro: `Hello. A sign-in link for the shelter's dashboard was requested for this address.`,
        action: `Open the sign-in page`,
        expiry: `The link works once and expires in {minutes}.`,
        notYou: `If you didn't ask for this, just ignore the email: nothing happens without the link.\n{operator}`,
      },
      invite: {
        subject: `Your access to the shelter's dashboard`,
        intro: `Hello. I am opening access to the dashboard of the shelter «{shelter}» on the site {site} for this address.`,
        what: `In the dashboard you see the shelter's details: both what people see and the verification details. You change your contacts, the «About the shelter» text and your animal cards yourself, and the changes appear as soon as you save. A donation link goes live as soon as I've checked it. To change the verification details, write to me.`,
        whatBeforeVerification: `In the dashboard you see the shelter's details: both what people see and the verification details. You change your contacts, the «About the shelter» text and your animal cards yourself. People looking for an animal will see them once the shelter has passed verification, or once I allow them to be shown with the label «under review». The fundraising link appears once I have checked it and the shelter has passed verification. To change the verification details, write to me.`,
        action: `Open the invitation`,
        expiry: `The invitation is valid for {hours}. If you miss it, I will send a new one.`,
        notYou: `If you weren't expecting this email, just ignore it and don't forward it to anyone: while the invitation is valid, this link lets someone create a password for this address, once.\n{operator}`,
      },
      reset: {
        subject: `A new password for the shelter's dashboard`,
        intro: `A new password for the shelter's dashboard was requested for this address.`,
        action: `Create a new password`,
        expiry: `The link works once and expires in {minutes} min.`,
        notYou: `If you didn't make this request, just ignore this email: your password stays the same.\n{operator}`,
      },
      loginEmailChanged: {
        subject: "Shelter dashboard: sign-in email changed",
        preheader: "Sign-in address changed",
        body: "The sign-in address for the “{shelterName}” dashboard was changed to {maskedEmail}.",
      },
      passwordChanged: {
        subject: `Shelter dashboard: password changed`,
        body: `The password to the shelter's dashboard for this address has just been changed. Other devices have been signed out.`,
        notYou: `If this wasn't you, write to me: {contact}\n{operator}`,
      },
      /** The English sense of the notification emails (see the Ukrainian catalogue); signed `{operator}` where the Ukrainian is. */
      reviewRequested: {
        subject: `Second review: {shelter}`,
        body: `The shelter {shelter} asks to be reviewed again.`,
        action: `Open the shelter`,
      },
      donationProposed: {
        subject: `New fundraising link: {shelter}`,
        body: `The shelter {shelter} proposed a fundraising link: {host}. It is waiting to be checked.`,
        action: `Check the link`,
      },
      reportReceived: {
        subject: `A report about a card: {animal}`,
        body: `A report was made about the card «{animal}» of the shelter {shelter}: {kind}.`,
        action: `Open the shelter`,
      },
      reportKinds: {
        outdated: `the information is out of date`,
        photo: `a problem with the photo`,
        scam: `looks like a scam`,
        wrongInfo: `a mistake in the card`,
        other: `other`,
      },
      earlyListingEnding: {
        subject: `Listing before verification is ending: {shelter}`,
        body: `The display of the cards of the shelter {shelter} while the review runs ends on {date}. After that people will see the cards only once the shelter has passed verification.`,
        extendable: `The display can be extended one more time.`,
        action: `Open the shelter`,
      },
      approved: {
        subject: `The shelter has passed verification`,
        body: `Hello. The shelter «{shelter}» has passed verification. Everyone looking for an animal can now see the published cards.`,
        action: `Open the dashboard`,
        help: `If anything is unclear, just reply to this email.\n{operator}`,
      },
      earlyListingAllowed: {
        subject: `The shelter's cards are now visible`,
        body: `Hello. The cards of the shelter «{shelter}» are now visible to everyone looking for an animal, with the label «under review». The display lasts until {date}, while the review carries on.`,
        action: `Open the animal list`,
        help: `If anything is unclear, just reply to this email.\n{operator}`,
      },
      donationApproved: {
        subject: `The fundraising link has been checked`,
        body: `Hello. The fundraising link {host} has been checked.`,
        shownNow: `People can see it on the shelter's page.`,
        notYet: `People will see it as soon as the shelter has passed verification.`,
        action: `Open the shelter page`,
        help: `If anything is unclear, just reply to this email.\n{operator}`,
      },
      freshnessReminder: {
        subject: {
          one: `{count} card is waiting to be confirmed`,
          few: `{count} cards are waiting to be confirmed`,
          many: `{count} cards are waiting to be confirmed`,
        },
        body: `Hello. You haven't confirmed {cards} of the shelter «{shelter}» for at least {days}. People looking for an animal see on the card when it was last confirmed. If nothing has changed, it is enough to tap «Still looking» or «Still arranging», and if the animal is already at home, «Already home».`,
        action: `Open the animal list`,
        frequency: `This email arrives every Monday while there are unconfirmed cards.`,
        stop: `To stop receiving these emails, reply to this email.\n{operator}`,
      },
      donationRejected: {
        subject: `The fundraising link was not confirmed`,
        body: `Hello. The proposed fundraising link {host} was not confirmed. The current link, if there is one, stays as it is.`,
        action: `Open the shelter page`,
        help: `If you don't understand why, just reply to this email.\n{operator}`,
      },
    },
    signInCard: {
      notArrived: `If the email hasn't arrived in a few minutes, write to me at {contact}.`,
    },
    /** The invite landing (IN-Q11, KS-Q2 A); see the Ukrainian catalogue. */
    inviteLanding: {
      pageTitle: `Invitation to the dashboard`,
      unusableTitle: `This invitation can't be used`,
      expired: `The link no longer works. If you've already created a password, sign in. If not, write to me and I'll send a new invitation.`,
      signIn: `Go to sign-in`,
    },
    /** The operator's reminder after an invite (IN-E13); see the Ukrainian catalogue. */
    registry: {
      inviteSent: {
        tellPersonally: `Tell the shelter personally: the invitation was sent from {sender}. If they can't see it, they should check the Promotions tab.`,
      },
    },
    /** The confirm page an emailed sign-in link opens (IN-Q11). */
    confirm: {
      title: `Sign in to the shelters' dashboard`,
      intro: `Press the button to finish signing in.`,
      submit: `Sign in`,
      invalid: `This link has already been used or has expired.`,
      requestNew: `Request a new link`,
      joinFailed: `Nothing was half-saved. Try again; if it still fails, it retries itself on your next sign-in.`,
      joinFailedTitle: `You are signed in, but adding you to the shelter didn't work`,
      joinRetry: `Try again`,
      rateLimited: `Too many sign-in attempts from this connection just now. Your link still works: wait a minute and press «Sign in» again.`,
    },
    /** History lines (IN-Q14); see the Ukrainian catalogue. */
    history: {
      adminJoined: `{email} now has access to the dashboard`,
      adminJoinedErased: `Dashboard access opened: address deleted`,
      premisesFosterHomes: "Marked: the animals live in foster homes, no premises",
      loginEmailChanged: "Sign-in email changed",
    },
    /** R-UI, the operator's screens: the English sense of uk.ts's final Ukrainian (2026-10-17). */
    operator: {
      organisationKind: "Organisation type",
      shell: {
        role: "site administrator",
        nav: {
          shelters: "Shelters",
          newShelter: "New shelter",
        },
        pageTitle: {
          list: "Shelters",
          create: "New shelter",
          shelter: "{name}",
        },
      },
      list: {
        title: "Shelters",
        total: "Total: {count}",
        create: "New shelter",
        createShort: "New",
        search: "Search by name",
        orderNote: "Those waiting on your decision come first.",
        filterAll: "All · {count}",
        filterStatus: "{status} · {count}",
        admins: "Administrators: {count}",
        adminsInvited: "Invited: {count}",
        noAdmins: "No administrators and no invitations",
        donationPending: "A fundraising link is waiting for a decision",
        open: "Open",
        empty: "No shelters yet. Add the first one with «New shelter».",
        noMatch: "Nothing found. Change the search or the filter.",
        loadMore: "Show more",
        loadFailed: "The list didn't load.",
      },
      shelter: {
        back: "← Shelters",
        meta: "{city} · {admins}",
        timeInState: "since {date}",
        legalNote:
          "The shelter sees these fields read-only. A change of legal entity or EDRPOU doesn't change the status by itself: the decision is yours.",
        descriptionTitle: "About the shelter",
        edit: "Change",
        add: "Add",
      },
      donation: {
        live: "Live link",
        none: "No link",
        proposed: "The shelter proposed {host} on {date}. Waiting for your decision.",
        approve: "Approve",
        approveHint: "Check that the account holder matches the organisation",
        approveHintInitiative:
          "Check that the bank account holder is the initiative’s contact person.",
        legalNameMissing: "Record the legal name on the shelter's card first.",
        contactPersonMissing: "Record the contact person on the shelter's card first.",
        reject: "Reject",
        approved: "Link approved.",
        rejected: "Link rejected.",
        conflict: "The proposal changed while the page was open. This is the current one.",
        remove: "Remove the link…",
        removed: "The link was removed.",
        removeConflict: "The link changed while the page was open. The current one is shown here.",
        afterSuspension:
          "Was live before the suspension. Approve with one click after reinstatement.",
        cannotApprove: {
          userinfo: "Can't be approved: the link has a name or password before the site address.",
          idn: "Can't be approved: the site address has Cyrillic letters or «xn--».",
          checkout_session:
            "Can't be approved: this is a one-time LiqPay payment page; it will stop working.",
          ip_host: "Enter an ordinary link with the site's name – no IP address or port number.",
          port: "Enter an ordinary link with the site's name – no IP address or port number.",
        },
        removeDialog: {
          title: "Remove the fundraising link of «{shelter}»?",
          body: "The link disappears from the pages at once. The shelter sees the reason in its dashboard and can propose a new one. A pending proposal disappears too.",
          shelterSeesNote: "The shelter will see this text.",
          confirm: "Remove",
        },
      },
      admins: {
        title: "Administrators",
        joined: "Has access",
        invitedUntil: "Invited · the link is valid until {date}",
        invitedExpired: "Invited · the link has expired",
        none: "No administrators",
        remove: "Remove",
        removeConfirm: {
          title: "Close access? {name} will no longer be able to sign in to the dashboard.",
          body: "Access to the dashboard closes at once, and every session ends.",
        },
        inviteAnother: "Invite another",
        inviteFirst: "Invite an administrator",
        resend: "Send again",
        gone: "This access is already closed.",
      },
      evidence: {
        title: "Evidence for verification",
        empty: "No evidence yet.",
        kind: {
          edrpou_registration: "Registration · EDRPOU",
          bank_account_holder: "Bank account holder",
          reference_contact: "Reference",
          site_visit: "Video call",
          open_sources_review: "Open sources",
          public_link: "Website or social media page",
          ongoing_work_record: "Documents of ongoing work",
          supporting_document: "Document",
        },
        ongoingWork: {
          documentKind: {
            vet_receipt: "Vet clinic receipt",
            food_purchase: "Food purchase",
            transport: "Transport",
            other: "Other",
          },
          month: "Month",
          issuer: "Issued by: clinic, shop",
          notes: "Notes",
          hint: "At least two documents from different months. The documents themselves are not kept on the site – only the month and who issued them.",
          monthsError: "Documents from at least two different months are needed.",
        },
        added: "added {date}",
        field: {
          registeredName: "Name in the EDR",
          holderName: "Account holder",
          who: "Who",
          channel: "How to reach them",
          relationship: "Relation to the shelter",
          visitedOn: "Call date",
          notes: "Note",
          label: "Label",
          registeredAddress: "Address in the EDR",
          pages: "Pages checked",
          reviews: "Reviews",
          reviewsOptional: "Reviews · optional",
          checkedOn: "Date checked",
        },
        relationship: {
          veterinary_clinic: "Veterinary clinic",
          local_authority: "Local authority",
          partner_organisation: "Partner organisation",
          other: "Other",
        },
        noDocument: "No document attached: allowed for this kind of evidence.",
        gaps: "Missing for approval: {kind}, {provided} of {minimum}.",
        gapItem: "{kind}, {provided} of {minimum}",
        missingData: {
          legal_entity: "To approve, choose the form: organisation or initiative.",
          exact_address: "Approval needs the premises address.",
          premises:
            "To approve, give the premises address or mark that the animals live in foster homes.",
        },
        add: "+ Add evidence",
        remove: "Remove",
        typePicker: "Kind of evidence",
        siteVisitDateHint: "The call date can't be in the future.",
        checkedOnHint: "The date checked can't be in the future.",
        pagesHint: "One link per line, starting https://. At most 10.",
        reviewsHint: "Where the reviews were read and what they say.",
        openSourcesNotesHint:
          "What was checked and what matched the EDR: the name, the address, how long the pages have been kept.",
        videoCallNotesHint:
          "What was shown on the call: the premises, the animals, the people. If the call was by phone, add which video was sent.",
        addTitle: "Add evidence",
        addIntro:
          "New evidence is added to what is on file. The status doesn't change. Only you see this entry in the history: the shelter itself does not.",
        addNeeded: "Add at least one piece of evidence.",
        addSubmit: "Add",
        addDone: "Evidence added.",
        addNothingNew: "This evidence is already on file.",
        notEditable: "Evidence can be added only until a decision is made.",
        limit: "An application can hold at most 30 pieces of evidence, up to 10 at a time.",
      },
      blocked: {
        title: "Addresses the email provider won't deliver to",
        none: "Checked: none of this shelter's addresses is blocked.",
        line: "{email}: {reason}",
        incomplete: "The list of blocked addresses could only be fetched in part.",
        unknown: {
          provider_error: "The email provider answered with an error.",
          timed_out: "The email provider didn't answer in time.",
          unsupported_provider: "This email provider doesn't allow checking blocks.",
          provider_suppresses:
            "The email provider keeps its own list of blocked addresses; the site doesn't check it.",
        },
        asOf: "As of {time}",
        manualUnblock:
          "An address can be unblocked only in the email provider's dashboard, not here.",
      },
      history: {
        title: "History",
        note: "Changes of status, data, administrators, fundraising and animals. «Still looking» confirmations are not recorded here.",
        empty: "No entries yet.",
        more: "Show more",
        actor: {
          you: "you",
          formerAdmin: "former administrator",
          operator: "site administrator",
        },
        shelter_created: "Shelter created",
        shelter_registered: "Shelter registered",
        city_changed: "City changed: {from} – {to}",
        notMeAfterApproval:
          "After approval, someone pressed «Not me» in the email. The address may have been given without its owner knowing.",
        shelter_created_script: "Shelter added from a file",
        verification: {
          start_review: "Taken under review",
          accept_application: "Application approved",
          approve: "Approved → «Verified»",
          reject: "Rejected: {code}. {note}",
          suspend: "Suspended: {code}. {note}",
          reinstate: "Reinstated → «{status}»",
          resubmit: "Returned for verification",
          pause: "Enquiries paused",
          pause_reason: "Enquiries paused: {reason}",
          resume: "Pause lifted",
        },
        admin_invited: "Invitation sent: {name}, {email}",
        admin_invited_erased: "Invitation sent: address deleted",
        addressErased: "address deleted",
        admin_invitation_resent: "Invitation sent again: {name}",
        admin_removed: "Access closed: {name}",
        admin_removed_pending: "Invitation withdrawn: {name}",
        contact_changed: "Contacts changed",
        freshness_sentence_changed: "Shelter page sentence changed",
        description_changed: "Shelter description changed",
        organisation_kind_set: "Type given: {kind}",
        organisation_kind_changed: "Type changed: {from} → {to}",
        logo_changed: "Shelter logo changed",
        donation_proposed: "Fundraising link proposed: {host}",
        donation_proposal_cancelled: "Link proposal withdrawn",
        donation_approved: "Fundraising link approved",
        donation_rejected: "Fundraising link rejected",
        donation_removed: "Fundraising link removed: {host}. {code}. {note}",
        donation_removed_pending: "The pending proposal was cancelled together with the link",
        donation_suspended_to_pending:
          "Fundraising link {host} moved to re-approval: the shelter was suspended",
        donation_suspended_recorded:
          "The live link {host} is no longer shown: the shelter was suspended. The newer proposal stays pending",
        verified_data_changed: {
          legal_entity: "Legal details changed",
          exact_address: "Premises address changed",
        },
        verified_data_added: {
          legal_entity: "Legal details added",
          exact_address: "Premises address added",
        },
        animals_imported: "Animals added from a file: {count}",
        animal_created: "Card created: {name}",
        animal_edited: "Card {name} changed: {fields}",
        animal_listing_changed: "{name}: «{from}» → «{to}»",
        animal_deleted: "Draft deleted: {name}",
        evidence_added: "Evidence added: {kinds}",
        early_listing_allowed: "Your cards are shown while the review continues",
        early_listing_revoked: "Showing cards before the review ends was withdrawn",
        early_listing_lapsed: "The period for showing cards before the review ended has run out",
        freshness_reminder_off: "The weekly email about unconfirmed cards was turned off",
        freshness_reminder_on: "The weekly email about unconfirmed cards was turned on",
      },
      create: {
        title: "New shelter",
        intro:
          "Here you enter everything about the shelter: name, address, legal details and evidence. The first administrator gets an invitation by email.",
        name: "Shelter name",
        nameHint: "What the shelter calls itself.",
        description: "About the shelter · optional",
        descriptionHint:
          "This text appears on the shelter page. Don't write anything private here.",
        city: "Settlement",
        address: {
          line1: "Street, building",
          line2: "Block, premises · optional",
          postalCode: "Postcode · optional",
        },
        legalTitle: "Legal details",
        laterHint: "Can be filled in later. The shelter can't be approved without it.",
        legalKind: {
          registered_ngo: "NGO or foundation",
          sole_proprietor: "Sole proprietor",
          unregistered_initiative: "Unregistered initiative",
        },
        registeredAt: "Registration date",
        firstAdminTitle: "First administrator",
        firstAdminHint:
          "Gets an email with a sign-in link. Other administrators can be invited from the shelter's page.",
        adminName: "Name",
        submit: "Create and send the invitation",
        submitShort: "Create",
        cancel: "Cancel",
        whatHappens: {
          title: "What happens next",
          step1: "The shelter appears in the list with the status «Waiting».",
          step2:
            "{name} gets a sign-in email. The link is valid for 72 hours and can be sent again.",
          step3:
            "The shelter's animals won't be in the gallery until you approve the verification or allow showing them before it ends.",
        },
        created: "Shelter created.",
        createdNoInvite:
          "Shelter created, but without an administrator. Invite one from the shelter's page.",
        inviteValidUntil: "The link is valid until {date}, {time}.",
        resend: "Send again",
        openShelter: "Open the shelter",
        errors: {
          addressHasARole: {
            shelter_admin: "This address already has access to another shelter.",
            operator: "This is the site administrator's address. The shelter needs another one.",
            invited_elsewhere:
              "A live invitation to another shelter was already sent to this address.",
          },
          siteVisitInFuture: "The call date can't be in the future.",
          openSourcesCheckInFuture: "The date checked can't be in the future.",
          pagesInvalid: "Each line must be a link starting https://.",
          pagesTooMany: "At most 10 pages.",
          registeredAtFuture: "The registration date can't be in the future.",
          unknownCity: "That settlement isn't in the list.",
          lostAnswer:
            "No answer came back. The shelter may have been created: check the list before trying again.",
          failed: "The shelter couldn't be created. Try again.",
          required: "This field is required.",
          nameTooLong: "The name is longer than {max} characters.",
          edrpouFormat: "An EDRPOU code is 8 digits.",
        },
      },
      email: {
        sent: "Invitation sent to {email}.",
        sentUnchecked: "Invitation sent. Whether the address is blocked couldn't be checked.",
        blocked: {
          unsubscribed: "Invitation not sent: the person at this address unsubscribed from emails.",
          hard_bounce: "Invitation not sent: the address doesn't exist or doesn't accept mail.",
          spam_complaint:
            "Invitation not sent: an earlier email to this address was reported as spam.",
          admin_blocked:
            "Invitation not sent: the address was blocked by hand in the email provider.",
        },
        failed: {
          provider_error:
            "Invitation not sent: the email provider answered with an error. Try sending it again.",
          copy_pending: "Invitation not sent: the email's text isn't ready yet.",
        },
      },
      premises: {
        title: "Where the animals live",
        address: "Has premises",
        fosterHomes: "Animals in foster homes, no premises",
        needsAddress: "Add the premises address first: a registered organisation must have one.",
      },
      verification: {
        decisionTitle: "Decision",
        decisionCaption:
          "The shelter will see the decision and the explanation verbatim in its dashboard.",
        startReview: "Take under review",
        approve: "Approve → «Verified»",
        approveShort: "Approve",
        approveNote:
          "Once approved, the shelter's animals appear in the gallery at once. A rejection needs an explanation.",
        approveBlocked: "Can't approve yet. Missing:",
        gap: {
          legalForm: "Form: organisation or initiative",
          premises: "Premises or foster homes",
          referenceOrOngoingWork:
            "A reference, or documents of ongoing work from two different months",
        },
        reject: "Reject…",
        suspend: "Suspend…",
        reinstate: "Reinstate → «{status}»",
        resubmit: "Return for verification",
        suspended: {
          title: "Shelter suspended",
          reasonLabel: "The explanation the shelter sees",
          priorLabel: "Before the suspension the status was",
          priorPausedSince: "the shelter paused itself on {date}",
          reinstateExplainPaused:
            "«Reinstate» returns the shelter to its pause, not to «Verified». The animals stay hidden until the shelter lifts the pause itself.",
          reinstateExplainVerified:
            "«Reinstate» returns the status «Verified», and the animals appear in the gallery again. The site will not bring the fundraising link back by itself: approve it separately.",
        },
        noConfirm: "No confirmation needed: this action hides nothing.",
        rejected: {
          title: "Rejected",
          reason: "{code}. {note}",
        },
      },
      reasonDialog: {
        rejectTitle: "Reject «{shelter}»?",
        suspendTitle: "Suspend «{shelter}»?",
        rejectBody:
          "The shelter will see this explanation verbatim in its dashboard. Its animals won't be in the gallery.",
        suspendBody:
          "The shelter's animals leave the gallery at once. The shelter will see this explanation in its dashboard. It can be reinstated at any time. The fundraising link stops being shown too; after reinstatement it must be approved again.",
        codeLabel: "Reason",
        reasonLabel: "Explanation",
        reasonHint: "Required. Write it so the person knows what to do next.",
        confirmReject: "Reject",
        confirmSuspend: "Suspend",
      },
      codes: {
        rejection: {
          insufficient_evidence: "Not enough evidence",
          identity_unverifiable: "Who is behind the shelter couldn't be confirmed",
          duplicate_submission: "Repeat application",
          out_of_service_area: "Outside the area the site works in",
          spam: "The application doesn't look like a shelter's",
          not_animal_welfare: "This isn't a shelter or an animal-welfare initiative",
          other: "Other",
        },
        suspension: {
          unresponsive: "No contact with the shelter",
          complaint_upheld: "Checked complaint",
          listing_quality: "The data in the cards needs correcting",
          suspected_fraud: "Couldn't confirm the shelter's details",
          cannot_confirm_details: "Couldn't confirm the shelter's details",
          other: "Other",
        },
        donationRemoval: {
          wrong_destination: "Leads somewhere else",
          not_shelters_own: "Not the shelter's own page",
          cannot_confirm: "Couldn't confirm where the link leads",
          shelter_request: "Shelter's request",
          other: "Other",
        },
      },
      earlyListing: {
        title: "Showing before the review ends",
        allow: "Allow showing before the review ends",
        revoke: "Withdraw permission",
        confirm:
          "Everyone will see the shelter's cards, labelled «under review». The permission lasts up to 60 days and can be withdrawn at any time.",
        daysLeft: {
          one: "Until the showing ends: {count} day",
          few: "Until the showing ends: {count} days",
          many: "Until the showing ends: {count} days",
        },
        expired: "Showing ended on {date}",
        oneMoreLeft: "One more, final period can be allowed – with an explanation.",
        extendNote: "Why are you extending the showing",
        limitReached: "Showing before the review has already been allowed twice.",
        evidenceMinimum:
          "To allow showing, at least one is needed: open sources, a video call, a reference or documents of ongoing work.",
      },
      reminder: {
        title: "Email about unconfirmed cards",
        on: "Every Monday the shelter's administrators get an email about cards not confirmed for at least {days}.",
        off: "The email was turned off on {date}: the shelter does not receive it.",
        turnOff: "Turn the email off",
        turnOn: "Turn the email on",
      },
      errors: {
        illegalTransition: "That isn't possible from the current status. The page was refreshed.",
        conflictReload: "The data changed while the page was open. The page was refreshed.",
        failed: "That didn't work. Try again.",
        lostAnswer: "No answer came back. The page is checking whether the action went through.",
      },
      support: {
        enter: "View as the shelter · read-only",
      },
      deleteShelter: {
        button: "Delete shelter",
        title: "Delete the shelter for good?",
        counts: "{animals}, {published} of them published; {admins}.",
        countsAnimals: {
          one: "{count} animal card",
          few: "{count} animal cards",
          many: "{count} animal cards",
        },
        countsAdmins: {
          one: "{count} administrator",
          few: "{count} administrators",
          many: "{count} administrators",
        },
        body: "This deletes the shelter «{name}»: its dashboard, animal cards, photos, change history and the accounts of administrators who have no access to other shelters. It can't be undone.",
        confirmLabel: "To confirm, type the shelter's name",
        confirm: "Delete for good",
        done: "The shelter «{name}» was deleted.",
      },
    },
    /** R-UI 3, the shelter's side of a rejection or suspension; see the Ukrainian catalogue. */
    verificationDecision: {
      rejectedTitle: "Verification not passed",
      suspendedTitle: "The shelter is temporarily suspended",
      reason: "Reason: {code}.",
      noteLabel: "Explanation:",
      signature: "{operator}",
      contact: "If you have questions, write to me.",
      suspendedEffect:
        "While the shelter is suspended, its animals aren't in the gallery and the fundraising link is not shown.",
      rejectedEffect: "The shelter's animals won't be in the gallery until verification is passed.",
    },
    /** The words the operator's animal history lines fill in; see the Ukrainian catalogue. */
    animalHistoryLabels: {
      listing: {
        draft: "Draft",
        published: "Published",
        reserved: "Being arranged",
        adopted: "Home",
        withdrawn: "Withdrawn",
      },
      field: {
        name: "Name",
        species: "Species",
        sex: "Sex",
        size: "Size",
        age: "Age",
        description: "Description",
        photos: "Photos",
        coatLength: "Fur",
        temperament: "Temperament",
        colour: "Coat colour",
        medicalNotes: "Medical",
        location: "Where the animal is now",
      },
    },
  },
  // --- Privacy policy - see the uk key's own note ---
  privacy: {
    title: "Privacy policy",
    updated: "Updated {date}.",
    intro:
      "{site} is made by one person – me, Oleksii Kolotenko. I decide what data the site collects and why, so I am the one responsible for it. Here, in plain words: what the site knows about you, why, how long it is kept, who sees it and how to delete it. Questions and requests: {email}.",
    short: {
      heading: "In short",
      body: "I don't sell data, show no ads and don't track you on other sites. Someone looking for an animal needs no account: the site doesn't know their name, email or phone. About shelters, I keep what verification and the dashboard need.",
    },
    visitors: {
      heading: "If you are looking for an animal",
      cookie:
        "For someone looking for an animal, the site sets one cookie – and only after they press «Give a family». It holds no name or phone number, only a random identifier, so the site remembers whose contacts you have already opened. It stops working after 7 days without visits, or after 30 days in any case. Separately from the cookie, if you save animals, their list stays in this browser.",
      reveals:
        "When you open a shelter's contacts, the site records which ones – under the cookie's random identifier, with no name or contacts. The shelter's contacts and address at that moment are kept with the record: if a complaint comes in, it shows exactly what you were shown. It also keeps the site from counting the same shelter twice in the daily limit. These records are deleted after {revealDays} days.",
      saved:
        "The list of saved animals is kept only in this browser. To show it up to date, the site requests these animals' data without a cookie and does not keep which ones.",
      limits:
        "To protect the site from abuse, it counts requests from each IP address. The address itself is not stored – only an irreversible fingerprint of it, which disappears on its own within 2 days at most.",
      stats:
        "The site collects basic visit statistics – how many people visit and how fast the pages load – with no advertising. I also count how many times the shelter dashboard was installed as an app, with no data about who did it. For this I use Vercel Analytics, which sets no cookie.",
      errors:
        "If something breaks on the site, only a technical description is sent to the error-tracking service Sentry (servers in the EU): the error type, the place in the code, the page address without parameters, the browser and the operating system. Contacts, email addresses, phone numbers, form contents and cookies are never sent there, and IP addresses are not stored. If a photo can't be processed, also the file type, its size and its dimensions in pixels. I never receive the photo itself, its name or its location data.",
    },
    registration: {
      heading: "If you register a shelter",
      more: "The password is stored only as an irreversible hash. I keep a confirmed application until I decide on it. If you press «This wasn't me» in the email, an application not yet approved is deleted at once; if it is already approved, I get a notice and look into it.",
    },
    kabinet: {
      heading: "If you have a shelter dashboard",
      access:
        "For shelters with dashboard access, the site keeps the administrator's name and email address. That address receives invitations, sign-in or new-password links, password-change notices, notices of verification decisions and fundraising links, and a weekly reminder about unconfirmed cards. For shelter dashboard administrators only an irreversible hash of the password is stored, never the password itself. IP addresses are not stored. A sign-in to a shelter's dashboard lasts 30 days from the last visit and no longer than 90 days, after which you sign in again. Addresses typed into the sign-in form, and records of sign-ins that have lost force, are deleted within a day.",
      erasure:
        "When a shelter administrator is removed from the dashboard, their invitation is cancelled, or the invitation was never accepted, the account and the email address are deleted, unless that address has access to another shelter or is invited to one. The address is removed from the shelter's history at the same time: all that is left there is a record that an administrator was invited, added or removed.",
      history:
        "Every change in the dashboard is recorded in the shelter's history: when it was made and by whom, a shelter administrator or me. Taps on «Still looking» or «Still arranging» don't go into the history: they show as the date on the card. For the profile, the previous and the new value are kept; for animal cards, only which fields changed. The history holds nothing about the people looking for animals. It is deleted together with the shelter's record.",
      mailLog:
        "So that each email arrives only once, the site keeps a log of sent emails for 90 days: which email, to which shelter, and whether it was delivered. The log holds neither the address nor the text of the email.",
      mailLogo:
        "Emails from {site} contain one image from the site, the logo, the same for everyone with no markers. When a mail app shows it, Vercel records the IP address and time in its technical log, as for any request. I don't use this to learn who opened an email.",
      verification:
        "For verifying a shelter I keep what you provided: links, registration details, the contact of a person who can confirm the shelter's work, or the month and the name of the issuer from documents of your work (the documents themselves are not kept). None of it is shown publicly.",
    },
    public: {
      heading: "Who sees what",
      body: "Publicly the site shows the shelter's name, description, city, logo, animal cards with photos and the verification mark. A person sees the shelter's contacts only after pressing «Give a family». The shelter's exact address and the administrators' emails are never shown publicly. As the operator, I see everything entered in the dashboard and the verification data.",
    },
    photos:
      "Photos uploaded in the dashboard are stored without location data, at addresses that can't be guessed. So that a photo can be cropped again, an uncropped copy of it is kept too – without metadata, including where it was taken. It is deleted together with the photo. A photo removed from a card is no longer shown, and its files are deleted automatically in about a week.",
    processors: {
      heading: "Who else processes data",
      intro:
        "The site runs on other companies' services. They process data only to keep the site running, and only as I have set them up:",
      vercel:
        "Vercel – hosting the site (servers in Frankfurt); like any host, it sees a request's IP address in its technical logs.",
      neon: "Neon – the database (Frankfurt).",
      cloudflare: "Cloudflare – photo storage (mostly in Europe) and forwarding mail to {email}.",
      resend: "Resend – sending emails (servers in Ireland; sending logs may be kept in the US).",
      upstash: "Upstash – counters for abuse protection (Frankfurt).",
      sentry: "Sentry – error tracking (EU).",
      transfers:
        "Most data is stored in the EU. Cloudflare stores photos mostly in Europe and forwards mail through its global network. All these companies are based in the US: for them, the EU standard contractual clauses or certification under the EU-US Data Privacy Framework apply.",
    },
    basis: {
      heading: "Legal basis",
      body: "Application and dashboard data are needed to provide the service the shelter asks for. Abuse protection, the change history, the email log, the opened-contact records and error tracking are my legitimate interest: without them the site cannot run safely and fairly. I don't ask for separate consent, because I collect nothing beyond what the site needs to work.",
    },
    rights: {
      heading: "Your rights and how to delete your data",
      body: "You can find out what data about you exists, correct it, get a copy, object to its processing or ask for all of it to be deleted. Write to {email} from the address linked to the dashboard or the application – I usually reply within a week, within a month at most. A shelter can ask for its record to be deleted completely: the dashboard, cards, photos and history go with it.",
      visitors:
        "If you are looking for an animal, the simplest way is to clear the site's cookies and data in your browser. I cannot link the records on the server to you, because I don't know your name or email, so they are deleted on their own within the periods given above.",
      complaint:
        "If you believe I am violating your rights, you can complain to the data protection authority in your country – in Ukraine, that is the Ukrainian Parliament Commissioner for Human Rights.",
    },
    changes:
      "If I change this page materially, I will email the shelters at their dashboard address. The date of the last update is at the top of the page.",
  },
  emailLayout: {
    fallbackLink: "Button not working? Copy this link:",
    reason: {
      registrant: "You got this email because this address was given when the shelter registered.",
      shelterAdmin: "You got this email because this address was added to a shelter's dashboard.",
    },
  },
  cityPage: {
    heading: "Looking for a home: {city}",
    organisationsHeading: "Organisations in this city",
    organisations:
      "{city}: {site} lists {count} {animalWord} from {organisationCount} {organisationWord} – {organisations}.",
    organisationWord: { one: "organisation", few: "organisations", many: "organisations" },
    speciesHeading: "{species} looking for a home: {city}",
    empty: {
      line: "There are no animals looking for a home here right now.",
      regionLink: "Animals in the oblast: {region}",
    },
  },
  speciesPage: {
    heading: "{species} looking for a home",
  },
  /** Page titles and meta descriptions; see the Ukrainian catalogue. */
  seo: {
    titleWithSite: "{title} – {site}",
    pageSuffix: "{title} – page {page}",
    nouns: {
      puppy: "puppy",
      dog: "dog",
      kitten: "kitten",
      tomcat: "cat",
      femaleCat: "cat",
    },
    speciesPhrase: {
      lower: { dogs: "dogs", cats: "cats", dogsAndCats: "dogs and cats" },
      capitalised: { dogs: "Dogs", cats: "Cats", dogsAndCats: "Dogs and cats" },
      accusative: { dogs: "a dog", cats: "a cat", dogsAndCats: "a dog or a cat" },
    },
    gallery: {
      title: "Adopt a dog or a cat from a shelter",
      description:
        "{site} is a site where dogs and cats from shelters and volunteers across Ukraine are looking for a home. Choose a city, age and size, and write to the shelter directly.",
    },
    animal: {
      title: "{name} – a {noun} looking for a home, {city}",
      description: "{name} – {facts}. Looking for a home – {city}. {shelter}.",
      titleNoCity: "{name} – a {noun} looking for a home",
      descriptionNoCity: "{name} – {facts}. Looking for a home. {shelter}.",
      photoAlt: "{name} – photo {n}",
    },
    shelter: {
      title: "{shelter} – animals looking for a home, {city}",
      description:
        "{shelter}, {city}: {species} looking for a home. Contacts are on each animal's card.",
    },
    forShelters: {
      title: "List your shelter's animals for free – {site}",
      description:
        "List the animals of your shelter or initiative on {site} for free, with no ads and no fees.",
      descriptionSelfRegistration:
        "List the animals of your shelter or initiative on {site} for free, with no ads and no fees. Signing up takes 3 minutes.",
    },
    city: {
      title: "Adopt {species} from a shelter – {city}",
      description:
        "{species} for a good home from shelters and volunteers – {city}. Write directly, the contacts are on the card.",
    },
    species: {
      title: "Adopt {species} from a shelter",
      description:
        "{species} from shelters and volunteers across Ukraine looking for a home. Choose a city and an age and write to the shelter directly.",
    },
    about: {
      title: "About {site} – a site where shelter animals look for a home",
      description:
        "{site} is made by one person in their spare time: no ads, no investors, free for shelters.",
    },
    privacy: {
      description:
        "I don't sell data, show no ads and don't track you on other sites. About shelters, I keep what verification and the dashboard need.",
    },
  },

  // --- The shelters list (/prytulky) ---
  sheltersIndex: {
    heading: "Shelters and initiatives",
    footerLink: "Shelters",
    seoTitle: "Animal shelters on {site} – checked by hand",
    seoDescription:
      "Shelters and volunteer initiatives that have listed animals on {site}. I check each one by hand. You write to them directly.",
  },

  // --- The «Already home» page (/uzhe-vdoma) ---
  showcase: {
    heading: "Already home",
    footerLink: "Already home",
    seoTitle: "Already home: animals that found a family",
    seoDescription:
      "Animals that were on {site} and now live with their families: photos, names, shelters and the month they went home. Shelters decide who is shown here.",
    intro:
      "These animals were on {site} and now live with their families. Shelters decide who is shown here.",
    homeSince: "Home since {month}",
    more: "Who else is looking for a home →",
  },
} as const;
