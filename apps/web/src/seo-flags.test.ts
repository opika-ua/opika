import { R4_2_ANALYTICS_SENTENCE, uk } from "@opika/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SITE_ORIGIN } from "./brand";
import {
  assertAnalyticsCopyMatchesGateState,
  assertDemoDiscoverabilityInvariant,
} from "./seo-flags";

const INCOMPLETE_ANALYTICS_COPY =
  "Сайт збирає базову статистику відвідувань – скільки людей заходить і наскільки швидко " +
  "працюють сторінки – без реклами.";
const LANDED_ANALYTICS_COPY = `${INCOMPLETE_ANALYTICS_COPY} ${R4_2_ANALYTICS_SENTENCE}`;

/**
 * D-3's and D-2's tests both import `./app/layout` (for `metadata.robots`
 * and `metadata.description` respectively), and that module's top-level
 * `fonts.ts` import calls `next/font/local` - a call Next's own build step
 * transforms away, which Vitest never runs. Without this, the call itself
 * throws before any test body runs; the shape returned only needs to satisfy
 * `RootLayout`'s JSX (`.variable`), which these tests never render anyway.
 * Every family is self-hosted now, so `next/font/google` needs no mock.
 */
vi.mock("next/font/local", () => ({
  default: () => ({ variable: "--font-brand" }),
}));

/**
 * `vi.doMock` registers a factory that stays active for the rest of this
 * file - `vi.resetModules()` alone clears the module cache, not the
 * registered mock. Tests run in file order, so the very first describe
 * block below ("SITE_IS_PUBLICLY_DISCOVERABLE — single source ...") is the
 * one that leaks forward: whichever of its `doMock("./seo-flags", ...)`
 * calls ran last (its factory stubs the assertion function as a no-op)
 * silently answers every later dynamic import of `./seo-flags` in this
 * file, including from describe blocks that never called `doMock`
 * themselves - it is the block ABOVE the affected tests that leaks, not
 * below. Found by the one invariant test that expects a throw going red
 * (the stub is a no-op, so it never throws) while the three
 * `not.toThrow()` tests stayed green for the wrong reason - they imported
 * the same stub, and a no-op never throws either.
 */
afterEach(() => {
  vi.doUnmock("./seo-flags");
});

/**
 * PR B, the SEO review of page titles - found missing on review: `metadataBase` had
 * no test at all, even though every indexable page's `alternates.canonical` is a
 * relative path that depends on it resolving correctly.
 */
it("metadataBase is the fixed SITE_ORIGIN constant, never left unset", async () => {
  const { metadata } = await import("./app/layout");
  expect(metadata.metadataBase).toEqual(new URL(SITE_ORIGIN));
});

/**
 * D-1/D-3: proves `next.config.ts`'s `headers()` and the root layout's
 * `robots` metadata both derive their noindex behaviour from
 * `SITE_IS_PUBLICLY_DISCOVERABLE` specifically - not merely from "some flag
 * in this module" — rather than each hand-maintaining its own copy of the
 * same decision. `vi.doMock` replaces the one module both consumers import
 * from; if either consumer stopped reading it, that consumer's assertion
 * below would fail to move with the mock while the other one still did,
 * which is exactly the drift this test exists to catch.
 *
 * `app/robots.ts` is asserted separately, once, outside this describe block
 * - D-3 made it unconditional (always `allow: "/"`), specifically so a
 * crawler can reach the header and the metadata this test does cover. It no
 * longer reads the flag at all, so it has nothing to vary here.
 *
 * The three cases deliberately do NOT vary both constants in lockstep. Two
 * cases that only ever move opposite each other (`SITE=false,REGISTRY=true`
 * then `SITE=true,REGISTRY=false`) cannot tell a correct consumer from one
 * that reads `!REGISTRY_HAS_NO_REAL_SHELTERS` instead - both would produce
 * identical output in either case, and the STOP this file exists to guard
 * against was exactly that the two facts had been treated as
 * interchangeable. The `REGISTRY=false,SITE=false` case is where they
 * diverge - the launch-gate window itself - and is the one case that
 * actually distinguishes which constant a consumer reads.
 *
 * The `firstRun.promise` swap is covered by its own describe block further
 * down this file, keyed on `REGISTRY_HAS_NO_REAL_SHELTERS`; the detail
 * page's badge suppression is covered where it
 * renders (`animal-detail.harness.ts`) rather than
 * here, since neither's markup is reachable from this file's imports.
 */
/** The `headers()` entries carrying X-Robots-Tag; the security headers (audit F5) are on every route either way. */
const robotsTagEntries = (entries: { headers: { key: string }[] }[] | undefined) =>
  (entries ?? []).filter((entry) => entry.headers.some((h) => h.key === "X-Robots-Tag"));

describe("SITE_IS_PUBLICLY_DISCOVERABLE – single source for noindex behaviour", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("sends X-Robots-Tag and noindex metadata when the flag is false", async () => {
    vi.doMock("./seo-flags", () => ({
      SITE_IS_PUBLICLY_DISCOVERABLE: false,
      REGISTRY_HAS_NO_REAL_SHELTERS: true,
      assertDemoDiscoverabilityInvariant: vi.fn(),
    }));

    const { metadata } = await import("./app/layout");
    const nextConfig = (await import("../next.config")).default;

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(robotsTagEntries(await nextConfig.headers?.())).toEqual([
      { source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ]);
  });

  it("stays noindex at the launch-gate window – real shelters present, still not discoverable", async () => {
    vi.doMock("./seo-flags", () => ({
      SITE_IS_PUBLICLY_DISCOVERABLE: false,
      REGISTRY_HAS_NO_REAL_SHELTERS: false,
      assertDemoDiscoverabilityInvariant: vi.fn(),
    }));

    const { metadata } = await import("./app/layout");
    const nextConfig = (await import("../next.config")).default;

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(robotsTagEntries(await nextConfig.headers?.())).toEqual([
      { source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ]);
  });

  it("sends indexable metadata and no header when the flag is true", async () => {
    vi.doMock("./seo-flags", () => ({
      SITE_IS_PUBLICLY_DISCOVERABLE: true,
      REGISTRY_HAS_NO_REAL_SHELTERS: false,
      assertDemoDiscoverabilityInvariant: vi.fn(),
    }));

    const { metadata } = await import("./app/layout");
    const nextConfig = (await import("../next.config")).default;

    expect(metadata.robots).toEqual({
      index: true,
      follow: true,
      "max-image-preview": "large",
    });
    expect(robotsTagEntries(await nextConfig.headers?.())).toEqual([]);
  });
});

/**
 * D-3: `app/robots.ts` no longer reads `SITE_IS_PUBLICLY_DISCOVERABLE` at
 * all - it always allows crawling, unconditionally, so that a crawler can
 * actually reach the `X-Robots-Tag` header and `robots` metadata the
 * describe block above covers. No flag to vary, so a single assertion
 * (not a per-flag-value case) is the correct amount of test here.
 */
describe("app/robots.ts – always allows crawling", () => {
  it("always allows – reads no flag at all", async () => {
    const robots = (await import("./app/robots")).default;
    expect(robots().rules).toEqual({ userAgent: "*", allow: "/" });
    expect(robots().sitemap).toBe(`${SITE_ORIGIN}/sitemap.xml`);
  });
});

/**
 * The one relationship the two constants are allowed to have: the registry
 * can never simultaneously hold no real shelters AND be publicly
 * discoverable. The reverse (real shelters present, not yet discoverable)
 * is `docs/build-plan.md`'s launch-gate window and must NOT throw.
 *
 * These test only that the function throws - not that a thrown error in
 * `instrumentation.ts`'s `register()` actually prevents a Next.js instance
 * from serving requests. It's the neighbouring `validateEnv()` call's own
 * documented behaviour that a throw there becomes per-request 500s rather
 * than a hard boot refusal (`apps/web/src/api/env.ts`); this function's
 * real-world guarantee is the same as that one's, not stronger. The actual
 * gate this test suite provides is catching the forbidden combination in
 * CI, on the real constants, before either reaches a deploy.
 *
 * Imports `assertDemoDiscoverabilityInvariant` statically (top of file),
 * not via `await import("./seo-flags")` like the describe block above -
 * a dynamic import here would resolve to whatever the previous block's
 * `vi.doMock` last registered if that file-level `afterEach` were ever
 * weakened, and the mocked factory stubs this very function as a no-op.
 * A no-op never throws, so the throw-expecting test below would go red as
 * a false alarm, while the three `not.toThrow()` tests - including
 * "defaults to the real constants", the actual day-to-day CI gate - would
 * stay green for the wrong reason: the exact failure mode this suite
 * exists to catch would itself go undetected. The static import is bound
 * before any `doMock` call runs, so it is immune to that leak regardless
 * of the afterEach.
 */
describe("assertDemoDiscoverabilityInvariant", () => {
  it("throws when no real shelters exist AND the site is publicly discoverable", () => {
    expect(() => assertDemoDiscoverabilityInvariant(true, true)).toThrowError(
      /REGISTRY_HAS_NO_REAL_SHELTERS.*SITE_IS_PUBLICLY_DISCOVERABLE/s,
    );
  });

  it("permits real shelters present while not yet discoverable – the launch-gate window", () => {
    expect(() => assertDemoDiscoverabilityInvariant(false, false)).not.toThrow();
  });

  it("permits the fully-launched state – real shelters, publicly discoverable", () => {
    expect(() => assertDemoDiscoverabilityInvariant(false, true)).not.toThrow();
  });

  it("defaults to the real constants – permits today's actual state, no real shelters and not discoverable", () => {
    expect(() => assertDemoDiscoverabilityInvariant()).not.toThrow();
  });
});

/**
 * R4-2's tripwire (`docs/decisions-inbox/docs-r4-decisions-2026-10-06.md`):
 * the privacy policy's `uk.privacy.visitors.cookie` must carry `R4_2_ANALYTICS_SENTENCE` while
 * `SITE_IS_PUBLICLY_DISCOVERABLE` is true; with the flag false (a rollback) anything passes.
 * Matched against the real exported constant, not a hand-typed substring like "кукі" - a
 * reworded or partially-landed sentence must still trip this.
 */
describe("assertAnalyticsCopyMatchesGateState", () => {
  it("throws when the site is publicly discoverable but the analytics copy still lacks R4-2's sentence", () => {
    expect(() => assertAnalyticsCopyMatchesGateState(INCOMPLETE_ANALYTICS_COPY, true)).toThrowError(
      /SITE_IS_PUBLICLY_DISCOVERABLE.*uk\.privacy\.visitors\.cookie/s,
    );
  });

  it("permits the site being discoverable once the copy carries R4-2's exact sentence", () => {
    expect(() => assertAnalyticsCopyMatchesGateState(LANDED_ANALYTICS_COPY, true)).not.toThrow();
  });

  it("permits the sentence whichever way the flag is set", () => {
    expect(() => assertAnalyticsCopyMatchesGateState(LANDED_ANALYTICS_COPY, false)).not.toThrow();
  });

  it("does not match on a reworded or partial version of R4-2's sentence", () => {
    const reworded = `${INCOMPLETE_ANALYTICS_COPY} Сайт ставить кукі після дії.`;
    expect(() => assertAnalyticsCopyMatchesGateState(reworded, true)).toThrowError(
      /SITE_IS_PUBLICLY_DISCOVERABLE.*uk\.privacy\.visitors\.cookie/s,
    );
  });

  it("permits incomplete copy while the site is not discoverable – a rollback with the flag off", () => {
    expect(() =>
      assertAnalyticsCopyMatchesGateState(INCOMPLETE_ANALYTICS_COPY, false),
    ).not.toThrow();
  });

  it("defaults to the real flag – refuses the incomplete copy now that the site is discoverable", () => {
    expect(() => assertAnalyticsCopyMatchesGateState(INCOMPLETE_ANALYTICS_COPY)).toThrowError(
      /SITE_IS_PUBLICLY_DISCOVERABLE.*uk\.privacy\.visitors\.cookie/s,
    );
  });

  it("the shipped privacy policy and the real flag pass", () => {
    expect(() => assertAnalyticsCopyMatchesGateState(uk.privacy.visitors.cookie)).not.toThrow();
  });
});

/**
 * Transcribed from `uk.ts`, not imported from it - the describe blocks below
 * assert `metadata.description`/`openGraph.description` against these, and
 * comparing against the same constant the code renders would pass against
 * any value that constant happens to hold, including an accidentally-deleted
 * one.
 */
const DEMO_BANNER_NOTICE =
  "На сайті поки немає справжніх притулків – усі картки тут демонстраційні.";
const REAL_PROMISE = "Собаки й коти з притулків України шукають дім. Перегляньте список.";

/**
 * D-2: a shared link's preview must not claim verified shelters exist while
 * the registry holds none - this is the root layout's **default**, which
 * every route inherits unless it overrides its own `description`.
 * `/tvaryny/[animalId]` does (own describe block further down); `/prytulkam`
 * and `/pro` do too, deliberately NOT with this swap (see their own describe
 * blocks below - Option B, 2026-09-06, `docs/observations.md`). Varied
 * independently of `SITE_IS_PUBLICLY_DISCOVERABLE` - same discipline as the
 * describe block above - so this doesn't pass for a consumer that actually
 * reads the wrong flag.
 */
describe("REGISTRY_HAS_NO_REAL_SHELTERS – root layout's default description swap (D-2)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("uses the demo banner notice while the registry holds no real shelters", async () => {
    vi.doMock("./seo-flags", () => ({
      SITE_IS_PUBLICLY_DISCOVERABLE: false,
      REGISTRY_HAS_NO_REAL_SHELTERS: true,
      assertDemoDiscoverabilityInvariant: vi.fn(),
    }));

    const { metadata } = await import("./app/layout");

    expect(metadata.description).toBe(DEMO_BANNER_NOTICE);
    expect(metadata.openGraph?.description).toBe(DEMO_BANNER_NOTICE);
  });

  it("uses the real promise at the launch-gate window – real shelters, still not discoverable", async () => {
    vi.doMock("./seo-flags", () => ({
      SITE_IS_PUBLICLY_DISCOVERABLE: false,
      REGISTRY_HAS_NO_REAL_SHELTERS: false,
      assertDemoDiscoverabilityInvariant: vi.fn(),
    }));

    const { metadata } = await import("./app/layout");

    expect(metadata.description).toBe(REAL_PROMISE);
    expect(metadata.openGraph?.description).toBe(REAL_PROMISE);
  });

  it("uses the real promise once fully launched", async () => {
    vi.doMock("./seo-flags", () => ({
      SITE_IS_PUBLICLY_DISCOVERABLE: true,
      REGISTRY_HAS_NO_REAL_SHELTERS: false,
      assertDemoDiscoverabilityInvariant: vi.fn(),
    }));

    const { metadata } = await import("./app/layout");

    expect(metadata.description).toBe(REAL_PROMISE);
    expect(metadata.openGraph?.description).toBe(REAL_PROMISE);
  });
});

/**
 * `/prytulkam` is the link Oleksii sends to shelters directly (Option B, 2026-09-06): it never takes
 * the demo swap. Since the self-registration PR its description is SEO handoff B2's
 * (`seo.forShelters.*`), with the registration variant behind `SELF_REGISTRATION_ENABLED`. What
 * `it.each` guards: if this page ever read `REGISTRY_HAS_NO_REAL_SHELTERS`, the mock would notice.
 */
describe("/prytulkam – description is its own, never the demo swap", () => {
  it.each([true, false])(
    "uses handoff B2's description when REGISTRY_HAS_NO_REAL_SHELTERS=%s",
    async (registryHasNoRealShelters) => {
      vi.resetModules();
      vi.doMock("./seo-flags", () => ({
        SITE_IS_PUBLICLY_DISCOVERABLE: false,
        REGISTRY_HAS_NO_REAL_SHELTERS: registryHasNoRealShelters,
        assertDemoDiscoverabilityInvariant: vi.fn(),
      }));

      const { forSheltersMetadata } = await import("./app/prytulkam/page");

      const description =
        "Розмістіть тварин свого притулку чи ініціативи на Opika безкоштовно, без реклами й комісій.";
      for (const selfRegistration of [false, true]) {
        const metadata = forSheltersMetadata(selfRegistration);
        expect(metadata.description).toContain(description);
        expect(metadata.openGraph?.description).toBe(metadata.description);
        expect(metadata.description).not.toBe(DEMO_BANNER_NOTICE);
      }
    },
    // The page is a cold import after `resetModules` (the registration form rides along).
    20_000,
  );
});

/**
 * Same reasoning as `/prytulkam` above, for `/pro` - its own description (SEO handoff B2),
 * and the same caveat about what the `it.each` parameterisation does and does not prove today.
 */
describe("/pro – description is its own, never the demo swap", () => {
  it.each([true, false])(
    "uses handoff B2's description when REGISTRY_HAS_NO_REAL_SHELTERS=%s",
    async (registryHasNoRealShelters) => {
      vi.resetModules();
      vi.doMock("./seo-flags", () => ({
        SITE_IS_PUBLICLY_DISCOVERABLE: false,
        REGISTRY_HAS_NO_REAL_SHELTERS: registryHasNoRealShelters,
        assertDemoDiscoverabilityInvariant: vi.fn(),
      }));

      const { metadata } = await import("./app/pro/page");

      const description =
        "Opika робить одна людина, у вільний від роботи час: без реклами, без інвесторів, безкоштовно для притулків.";
      expect(metadata.description).toBe(description);
      expect(metadata.openGraph?.description).toBe(description);
      expect(metadata.description).not.toBe(DEMO_BANNER_NOTICE);
    },
  );
});

/** The gallery (SEO handoff B2): its description claims shelters exist, so it keeps D-2's swap. */
describe("/tvaryny – handoff B2's description, the demo disclosure while no real shelters exist", () => {
  it.each([
    [true, DEMO_BANNER_NOTICE],
    [
      false,
      "Opika – сайт, де собаки й коти з притулків і від волонтерів України шукають дім. Оберіть місто, вік і розмір та напишіть притулку напряму.",
    ],
  ])("REGISTRY_HAS_NO_REAL_SHELTERS=%s", async (registryHasNoRealShelters, description) => {
    vi.resetModules();
    vi.doMock("./seo-flags", () => ({
      SITE_IS_PUBLICLY_DISCOVERABLE: false,
      REGISTRY_HAS_NO_REAL_SHELTERS: registryHasNoRealShelters,
      assertDemoDiscoverabilityInvariant: vi.fn(),
    }));

    const { galleryMetadataOf } = await import("./app/tvaryny/page");
    const metadata = galleryMetadataOf("/");

    expect(metadata.description).toBe(description);
    expect(metadata.openGraph?.description).toBe(description);
    expect(metadata.twitter?.description).toBe(description);
  });
});

/** A city page (SEO B3) claims shelters and volunteers exist there: the same D-2 swap. */
describe("/tvaryny/misto/{slug} – handoff B2's city description, the demo disclosure while no real shelters exist", () => {
  it.each([
    [true, DEMO_BANNER_NOTICE],
    [
      false,
      "Собаки в добрі руки з притулків і від волонтерів – Бровари. Напишіть напряму, контакти – на картці.",
    ],
  ])("REGISTRY_HAS_NO_REAL_SHELTERS=%s", async (registryHasNoRealShelters, description) => {
    vi.resetModules();
    vi.doMock("./seo-flags", () => ({
      SITE_IS_PUBLICLY_DISCOVERABLE: false,
      REGISTRY_HAS_NO_REAL_SHELTERS: registryHasNoRealShelters,
      assertDemoDiscoverabilityInvariant: vi.fn(),
    }));

    const { citySeoText } = await import("./app/tvaryny/misto/[slug]/page");

    expect(citySeoText("Бровари", { kind: "listed", key: "dogs" }).description).toBe(description);
  });
});

/**
 * D-2, corrected: the root layout's swap does not reach
 * `/tvaryny/[animalId]` at all - Next does not merge a route's own
 * `generateMetadata` with the root layout's, it overrides it, and this
 * route builds its own `description`/`openGraph.description` from the
 * animal's own data (SEO handoff B2: name, card traits, city and shelter name; `animalSeoText`'s own test in
 * `[animalId]/animal-seo-text.test.ts` covers that formatting in detail). Without its own demo swap this route would preview a fictional
 * animal with no demo-data disclosure - exactly the shared-link surface
 * `/prytulkam` tells shelters they can paste into Telegram, so the one
 * route this disclosure matters on most.
 *
 * `anonymousRouterClient` is mocked rather than hitting a real database -
 * this test is about the swap in `generateMetadata`, which `animals.byId`'s
 * own integration coverage elsewhere does not touch.
 */
describe("REGISTRY_HAS_NO_REAL_SHELTERS – /tvaryny/[animalId] link-preview description swap (D-2)", () => {
  const CITY_ID = "c0000000-0000-4000-8000-000000000001";
  const fakeAnimal = {
    id: "a0000000-0000-4000-8000-000000000001",
    name: "Мурчик",
    species: "cat",
    sex: "male",
    ageBucket: "adult",
    size: "medium",
    ageSpan: null,
    description: { uk: "Лагідний кіт.", en: null },
    photos: [],
    publicLocation: null,
    availability: { kind: "open" },
    shelter: {
      id: "d0000000-0000-4000-8000-000000000001",
      publicLocation: { cityId: CITY_ID },
    },
  };
  const REAL_DESCRIPTION =
    "Мурчик – кіт, хлопчик, дорослий, середній. Шукає дім – Бровари. Добрі лапи.";

  beforeEach(() => {
    vi.resetModules();
    vi.doMock("./api/server-client", () => ({
      // The route reads its data through the animal page's one loader (S4b),
      // which also asks for the shelter and its city.
      anonymousRouterClient: () => ({
        animals: { byId: async () => ({ kind: "listed", animal: fakeAnimal }) },
        shelters: {
          byId: async () => ({
            displayName: "Добрі лапи",
            publicLocation: { cityId: CITY_ID },
          }),
        },
        cities: {
          byIds: async () => [
            {
              id: CITY_ID,
              slug: "brovary",
              kind: "city",
              nameScope: "unique_in_ukraine",
              regionId: "814661e1-67de-532e-a38e-2216d8b521ff",
              name: "Бровари",
              regionShort: "Київська обл.",
              raion: null,
            },
          ],
          withPages: async () => [],
        },
        regions: { list: async () => [] },
      }),
    }));
  });

  afterEach(() => {
    vi.doUnmock("./api/server-client");
  });

  it("uses the demo promise while the registry holds no real shelters", async () => {
    vi.doMock("./seo-flags", () => ({
      SITE_IS_PUBLICLY_DISCOVERABLE: false,
      REGISTRY_HAS_NO_REAL_SHELTERS: true,
      assertDemoDiscoverabilityInvariant: vi.fn(),
    }));

    const { generateMetadata } = await import("./app/tvaryny/[animalId]/page");
    const metadata = await generateMetadata({
      params: Promise.resolve({ animalId: fakeAnimal.id }),
    });

    expect(metadata.description).toBe(DEMO_BANNER_NOTICE);
    expect(metadata.openGraph?.description).toBe(DEMO_BANNER_NOTICE);
  });

  it("uses the animal's own data at the launch-gate window – real shelters, still not discoverable", async () => {
    // Deliberately does NOT vary both flags in lockstep with the case above
    // - `(SITE=false, REGISTRY=false)` here vs. `(SITE=false, REGISTRY=true)`
    // above. Two cases that only ever move opposite each other cannot tell a
    // correct consumer (reads `REGISTRY_HAS_NO_REAL_SHELTERS`) from one that
    // actually reads `!SITE_IS_PUBLICLY_DISCOVERABLE` instead - both flags
    // are `false`-ish together in both of this file's other cases, so this
    // is the one case that actually distinguishes which constant the route
    // reads. Same discipline as the layout describe block further up this
    // file.
    vi.doMock("./seo-flags", () => ({
      SITE_IS_PUBLICLY_DISCOVERABLE: false,
      REGISTRY_HAS_NO_REAL_SHELTERS: false,
      assertDemoDiscoverabilityInvariant: vi.fn(),
    }));

    const { generateMetadata } = await import("./app/tvaryny/[animalId]/page");
    const metadata = await generateMetadata({
      params: Promise.resolve({ animalId: fakeAnimal.id }),
    });

    expect(metadata.description).toBe(REAL_DESCRIPTION);
    expect(metadata.openGraph?.description).toBe(REAL_DESCRIPTION);
  });

  it("uses the animal's own data once fully launched", async () => {
    vi.doMock("./seo-flags", () => ({
      SITE_IS_PUBLICLY_DISCOVERABLE: true,
      REGISTRY_HAS_NO_REAL_SHELTERS: false,
      assertDemoDiscoverabilityInvariant: vi.fn(),
    }));

    const { generateMetadata } = await import("./app/tvaryny/[animalId]/page");
    const metadata = await generateMetadata({
      params: Promise.resolve({ animalId: fakeAnimal.id }),
    });

    expect(metadata.description).toBe(REAL_DESCRIPTION);
    expect(metadata.openGraph?.description).toBe(REAL_DESCRIPTION);
  });
});
