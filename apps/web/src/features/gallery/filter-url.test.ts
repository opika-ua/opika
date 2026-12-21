import { MAX_CITY_TOKENS, MAX_GALLERY_PAGE } from "@opika/contracts";
import {
  ANY,
  type AnimalId,
  type CityId,
  citySlugOf,
  NO_FILTERS,
  type RegionId,
} from "@opika/domain";
import { describe, expect, it } from "vitest";
import type { CityTokenResolution } from "./city-tokens";
import {
  animalPageHref,
  type CitySlugsById,
  type CityWithPage,
  chipDisplayLabel,
  cityPageCanonicalPath,
  cityTokensOf,
  galleryCanonicalPath,
  galleryHref,
  galleryPageHref,
  NO_PLACE_IDS,
  type PlaceIdsBySlug,
  parseGalleryQuery,
  redirectHrefForNonCanonicalCities,
  resetFiltersHref,
  servedPageHref,
  similarAnimalsHref,
  similarAnimalsLabel,
  soleSpeciesOf,
  withOnlySpecies,
  withoutPlaceParams,
  withToggledAge,
  withToggledCity,
  withToggledRegion,
  withToggledSex,
  withToggledSize,
} from "./filter-url";
import { cityLabel, KYIV_OBL, LVIV_OBL } from "./test-places";

const CITY_A = "11111111-1111-4111-8111-111111111111" as CityId;
const CITY_B = "22222222-2222-4222-8222-222222222222" as CityId;
const SLUG_A = citySlugOf("Brovary");
const SLUG_B = citySlugOf("Kyiv");

const SLUG_KYIVSKA = "kyivska";
const SLUG_LVIVSKA = "lvivska";

const CITY_SLUGS: CitySlugsById = new Map<CityId | RegionId, string>([
  [CITY_A, SLUG_A],
  [CITY_B, SLUG_B],
  [KYIV_OBL, SLUG_KYIVSKA],
  [LVIV_OBL, SLUG_LVIVSKA],
]);
const CITIES_BY_SLUG: PlaceIdsBySlug = {
  cities: new Map([
    [SLUG_A, CITY_A],
    [SLUG_B, CITY_B],
  ]),
  regions: new Map([
    [SLUG_KYIVSKA, KYIV_OBL],
    [SLUG_LVIVSKA, LVIV_OBL],
  ]),
};
const NO_CITIES: CitySlugsById = new Map();
const NO_SLUGS = NO_PLACE_IDS;

describe("parseGalleryQuery", () => {
  it("defaults to no filters, the default sort, and page 1 when nothing is present", () => {
    expect(parseGalleryQuery({}, NO_SLUGS)).toEqual({
      filters: NO_FILTERS,
      sort: "freshest",
      page: 1,
    });
  });

  it("ignores a stale link's removed params (sherst/kharakter/zabarvlennia) rather than throwing", () => {
    // Fur/temperament/colour were removed as filter dimensions by the gallery filter
    // restructure; an old shared link carrying one of their params must still open the
    // gallery, just without that constraint - parseGalleryQuery only ever reads its own
    // known keys (GALLERY_PARAM), so an unrecognised key has no code path that touches it.
    const result = parseGalleryQuery(
      { vyd: "dog", sherst: "long", kharakter: "playful", zabarvlennia: "black" },
      NO_SLUGS,
    );
    expect(result).toEqual(parseGalleryQuery({ vyd: "dog" }, NO_SLUGS));
  });

  it("parses a comma-separated multi-select dimension", () => {
    const { filters } = parseGalleryQuery({ vyd: "dog,cat" }, NO_SLUGS);
    // Both species selected collapses to "any" - canonicalizeFilters' own rule,
    // exercised here rather than re-asserted, since a multi-value parse is
    // exactly the shape that would hit it first.
    expect(filters.species).toEqual(ANY);
  });

  it("parses a single value from a multi-select dimension", () => {
    const { filters } = parseGalleryQuery({ vyd: "dog" }, NO_SLUGS);
    expect(filters.species).toEqual({ kind: "oneOf", values: ["dog"] });
  });

  it("drops an unrecognised token rather than throwing", () => {
    const { filters } = parseGalleryQuery({ rozmir: "not-a-real-size" }, NO_SLUGS);
    expect(filters.sizes).toEqual(ANY);
  });

  it("drops unrecognised tokens but keeps the recognised ones in the same value", () => {
    const { filters } = parseGalleryQuery({ vik: "baby,not-a-bucket,young" }, NO_SLUGS);
    expect(filters.ages).toEqual({ kind: "oneOf", values: ["baby", "young"] });
  });

  it("parses a city by its slug", () => {
    const { filters } = parseGalleryQuery({ misto: SLUG_A }, CITIES_BY_SLUG);
    expect(filters.cities).toEqual({ kind: "oneOf", values: [CITY_A] });
  });

  it("still accepts a raw CityId - the pre-slug link form, resolved without needing the slug map to know it", () => {
    const { filters } = parseGalleryQuery({ misto: CITY_A }, NO_SLUGS);
    expect(filters.cities).toEqual({ kind: "oneOf", values: [CITY_A] });
  });

  it("drops a well-formed but unknown slug rather than throwing", () => {
    const { filters } = parseGalleryQuery({ misto: "not-a-real-city" }, CITIES_BY_SLUG);
    expect(filters.cities).toEqual(ANY);
  });

  it("falls back to the default sort on an invalid sort value", () => {
    expect(parseGalleryQuery({ sort: "best_match" }, NO_SLUGS).sort).toBe("freshest");
  });

  it("parses a valid non-default sort", () => {
    expect(parseGalleryQuery({ sort: "longest_waiting" }, NO_SLUGS).sort).toBe("longest_waiting");
  });

  it("clamps a huge valid page number instead of producing one the contract rejects", () => {
    for (const stor of ["1e21", "999999999999999999999", "1e999", "9007199254740993", "2001"]) {
      expect(parseGalleryQuery({ stor }, NO_SLUGS).page, stor).toBe(MAX_GALLERY_PAGE);
    }
    expect(parseGalleryQuery({ stor: "2000" }, NO_SLUGS).page).toBe(MAX_GALLERY_PAGE);
    expect(parseGalleryQuery({ stor: "1999" }, NO_SLUGS).page).toBe(MAX_GALLERY_PAGE - 1);
    for (const stor of ["", "1.5", "1e-3", "NaN", "-1e21", "0x10", " "]) {
      expect(parseGalleryQuery({ stor }, NO_SLUGS).page, stor).toBe(1);
    }
  });

  it("falls back to page 1 on a non-numeric or out-of-range page", () => {
    expect(parseGalleryQuery({ stor: "abc" }, NO_SLUGS).page).toBe(1);
    expect(parseGalleryQuery({ stor: "0" }, NO_SLUGS).page).toBe(1);
    expect(parseGalleryQuery({ stor: "-3" }, NO_SLUGS).page).toBe(1);
  });

  it("parses a valid page number", () => {
    expect(parseGalleryQuery({ stor: "4" }, NO_SLUGS).page).toBe(4);
  });

  it("keeps every value from a repeated query key, not just the first", () => {
    // A native <form method="GET"> submitting two checked boxes named the
    // same thing produces exactly this shape (?rozmir=small&rozmir=medium)
    // - the real submission FilterSheet relies on, not a synthetic case.
    // Two of three sizes, deliberately not all of them: with all three the
    // result collapses to "any" regardless of whether this bug is present,
    // which would make the assertion pass for the wrong reason.
    // canonicalizeFilters sorts values, so "medium" < "small" alphabetically.
    expect(parseGalleryQuery({ rozmir: ["small", "medium"] }, NO_SLUGS).filters.sizes).toEqual({
      kind: "oneOf",
      values: ["medium", "small"],
    });
  });

  it("keeps every repeated city - cities have no universe to collapse into, so this also covers the no-collapse path", () => {
    expect(parseGalleryQuery({ misto: [SLUG_A, SLUG_B] }, CITIES_BY_SLUG).filters.cities).toEqual({
      kind: "oneOf",
      values: [CITY_A, CITY_B],
    });
  });
});

describe("withToggled*", () => {
  /**
   * `withOnlySpecies` (gallery filter restructure, the species toggle's own
   * write) is exclusive-choice, not the multi-select every `withToggledX`
   * helper otherwise in this file is: selecting a second species replaces
   * the first, it never accumulates toward "every option ticked collapses
   * to any" the way the dropdown dimensions below do.
   */
  it("selects a value not yet selected", () => {
    expect(withOnlySpecies(NO_FILTERS, "dog")).toEqual({
      ...NO_FILTERS,
      species: { kind: "oneOf", values: ["dog"] },
    });
  });

  it("clears back to any when the already-selected value is tapped again", () => {
    const once = withOnlySpecies(NO_FILTERS, "dog");
    expect(withOnlySpecies(once, "dog")).toEqual(NO_FILTERS);
  });

  it("selecting a different species replaces it - never both at once", () => {
    const dogSelected = withOnlySpecies(NO_FILTERS, "dog");
    const catSelected = withOnlySpecies(dogSelected, "cat");
    expect(catSelected.species).toEqual({ kind: "oneOf", values: ["cat"] });
  });

  it("cities have no static universe, so selecting two never collapses", () => {
    const one = withToggledCity(NO_FILTERS, CITY_A);
    const two = withToggledCity(one, CITY_B);
    expect(two.cities.kind).toBe("oneOf");
  });

  it("toggling one dimension leaves the others untouched", () => {
    const withAge = withToggledAge(NO_FILTERS, "baby");
    const withAgeAndSize = withToggledSize(withAge, "small");
    expect(withAgeAndSize.ages).toEqual({ kind: "oneOf", values: ["baby"] });
    expect(withAgeAndSize.sizes).toEqual({ kind: "oneOf", values: ["small"] });
  });
});

describe("galleryHref", () => {
  it("is the bare route with no filters and the default sort", () => {
    expect(galleryHref(NO_FILTERS, "freshest", NO_CITIES)).toBe("/");
  });

  it("omits the sort param for the default sort but includes a non-default one", () => {
    expect(galleryHref(NO_FILTERS, "longest_waiting", NO_CITIES)).toBe("/?sort=longest_waiting");
  });

  it("writes the city as its slug, not the raw id", () => {
    const filters = withToggledCity(NO_FILTERS, CITY_A);
    expect(galleryHref(filters, "freshest", CITY_SLUGS)).toBe(`/?misto=${SLUG_A}`);
  });

  it("drops a city the slug map has no entry for, rather than leaking the raw id", () => {
    const filters = withToggledCity(NO_FILTERS, CITY_A);
    expect(galleryHref(filters, "freshest", NO_CITIES)).toBe("/");
  });

  it("round-trips through parseGalleryQuery", () => {
    const filters = withOnlySpecies(withToggledCity(NO_FILTERS, CITY_A), "dog");
    const href = galleryHref(filters, "longest_waiting", CITY_SLUGS);
    const reparsed = parseGalleryQuery(
      Object.fromEntries(new URL(href, "http://x").searchParams),
      CITIES_BY_SLUG,
    );
    expect(reparsed).toEqual({ filters, sort: "longest_waiting", page: 1 });
  });

  it("never carries a page param - a filter change always returns to page 1", () => {
    expect(galleryHref(NO_FILTERS, "freshest", NO_CITIES)).not.toContain("stor");
  });
});

describe("resetFiltersHref", () => {
  it("clears every filter but keeps the sort", () => {
    expect(resetFiltersHref("longest_waiting")).toBe("/?sort=longest_waiting");
  });
});

describe("galleryPageHref", () => {
  it("page 1 has no stor param - matching sort's absent-param-is-default convention", () => {
    expect(galleryPageHref(NO_FILTERS, "freshest", 1, NO_CITIES)).toBe("/");
  });

  it("carries a non-default page as ?stor=N", () => {
    expect(galleryPageHref(NO_FILTERS, "freshest", 3, NO_CITIES)).toBe("/?stor=3");
  });

  it("carries filters and sort forward unchanged, unlike galleryHref", () => {
    const filters = withOnlySpecies(withToggledCity(NO_FILTERS, CITY_A), "dog");
    const href = galleryPageHref(filters, "longest_waiting", 2, CITY_SLUGS);
    const reparsed = parseGalleryQuery(
      Object.fromEntries(new URL(href, "http://x").searchParams),
      CITIES_BY_SLUG,
    );
    expect(reparsed).toEqual({ filters, sort: "longest_waiting", page: 2 });
  });

  it("orders params the same way galleryHref does, stor last", () => {
    expect(galleryPageHref(NO_FILTERS, "longest_waiting", 2, NO_CITIES)).toBe(
      "/?sort=longest_waiting&stor=2",
    );
  });
});

/** What `cities.resolveTokens` answers for a token, by how it was written. */
const resolveToken = (token: string): CityTokenResolution => {
  const known = [
    { id: CITY_A, slug: SLUG_A, name: "Бровари", alias: "brovary-old" },
    { id: CITY_B, slug: SLUG_B, name: "Київ", alias: "kyiv-old" },
  ].find((c) => [c.slug, c.alias, c.id].includes(token));
  if (!known) return { token, city: null, via: null };
  const city = cityLabel(known.id, known.slug, known.name);
  const via = token === known.slug ? "slug" : token === known.alias ? "alias" : "id";
  return { token, city, via };
};
const resolved = (...tokens: string[]) => tokens.map(resolveToken);

describe("redirectHrefForNonCanonicalCities", () => {
  it("is a no-op when there is no city param at all", () => {
    expect(redirectHrefForNonCanonicalCities({}, "/", [])).toBeNull();
  });

  it("is a no-op when the city param is already a current slug", () => {
    expect(redirectHrefForNonCanonicalCities({ misto: SLUG_A }, "/", resolved(SLUG_A))).toBeNull();
  });

  it("rewrites a raw CityId to its slug", () => {
    expect(redirectHrefForNonCanonicalCities({ misto: CITY_A }, "/", resolved(CITY_A))).toBe(
      `/?misto=${SLUG_A}`,
    );
  });

  it("rewrites a former slug to the current one (the renamed Kyiv-oblast cities)", () => {
    expect(
      redirectHrefForNonCanonicalCities({ misto: "brovary-old" }, "/", resolved("brovary-old")),
    ).toBe(`/?misto=${SLUG_A}`);
  });

  it("rewrites every legacy id and former slug when the lookup resolves all of them", () => {
    const href = redirectHrefForNonCanonicalCities(
      { misto: `${CITY_A},kyiv-old` },
      "/",
      resolved(CITY_A, "kyiv-old"),
    );
    const url = new URL(href ?? "", "http://x");
    expect(url.pathname).toBe("/");
    expect(url.searchParams.get("misto")).toBe(`${SLUG_A},${SLUG_B}`);
  });

  it("preserves an already-slugged city alongside a rewritten legacy id, rather than dropping it", () => {
    const href = redirectHrefForNonCanonicalCities(
      { misto: `${CITY_A},${SLUG_B}` },
      "/",
      resolved(CITY_A, SLUG_B),
    );
    const url = new URL(href ?? "", "http://x");
    expect(url.searchParams.get("misto")).toBe(`${SLUG_A},${SLUG_B}`);
  });

  it("does not redirect at all when a legacy id resolves to nothing - dropping it would change the result set, and this redirect is permanent", () => {
    const unknownId = "33333333-3333-4333-8333-333333333333";
    expect(
      redirectHrefForNonCanonicalCities(
        { misto: `${CITY_A},${unknownId}` },
        "/",
        resolved(CITY_A, unknownId),
      ),
    ).toBeNull();
  });

  it("does not redirect on an unresolvable id even when it's the only city token", () => {
    expect(redirectHrefForNonCanonicalCities({ misto: CITY_B }, "/", [])).toBeNull();
  });

  it("leaves an unknown slug alone: it degrades to no city constraint, it is not a redirect", () => {
    expect(
      redirectHrefForNonCanonicalCities({ misto: "nowhere" }, "/", resolved("nowhere")),
    ).toBeNull();
  });

  it("preserves every other param byte-for-byte, including repeated ones", () => {
    const href = redirectHrefForNonCanonicalCities(
      { misto: CITY_A, obl: SLUG_KYIVSKA, vyd: ["dog", "cat"], stor: "3" },
      "/",
      resolved(CITY_A),
    );
    const url = new URL(href ?? "", "http://x");
    expect(url.pathname).toBe("/");
    expect(url.searchParams.getAll("vyd")).toEqual(["dog", "cat"]);
    expect(url.searchParams.get("stor")).toBe("3");
    expect(url.searchParams.get("obl")).toBe(SLUG_KYIVSKA);
    expect(url.searchParams.get("misto")).toBe(SLUG_A);
  });
});

describe("the oblast filter in the URL", () => {
  it("parses `obl` slugs to region ids, dropping unknown ones", () => {
    const { filters } = parseGalleryQuery({ obl: `${SLUG_KYIVSKA},atlantis` }, CITIES_BY_SLUG);
    expect(filters.regions).toEqual({ kind: "oneOf", values: [KYIV_OBL] });
    expect(parseGalleryQuery({ obl: "atlantis" }, CITIES_BY_SLUG).filters.regions).toEqual(ANY);
  });

  it("reads the repeated-key shape a native GET form produces", () => {
    const { filters } = parseGalleryQuery({ obl: [SLUG_KYIVSKA, SLUG_LVIVSKA] }, CITIES_BY_SLUG);
    expect(filters.regions).toEqual({
      kind: "oneOf",
      values: [KYIV_OBL, LVIV_OBL].sort(),
    });
  });

  it("keeps an oblast slug and a city slug apart even when they are spelt the same (kyiv)", () => {
    // Kyiv is both a city and (as a special-status region) an oblast-level unit: `?obl=kyiv` and
    // `?misto=kyiv` are different questions that resolve through different maps.
    const both: PlaceIdsBySlug = {
      cities: new Map([["kyiv", CITY_B]]),
      regions: new Map([["kyiv", LVIV_OBL]]),
    };
    const { filters } = parseGalleryQuery({ obl: "kyiv", misto: "kyiv" }, both);
    expect(filters.regions).toEqual({ kind: "oneOf", values: [LVIV_OBL] });
    expect(filters.cities).toEqual({ kind: "oneOf", values: [CITY_B] });
  });

  it("writes `obl` before `misto`, and round-trips through the parser", () => {
    const filters = {
      ...NO_FILTERS,
      regions: { kind: "oneOf", values: [KYIV_OBL] },
      cities: { kind: "oneOf", values: [CITY_A] },
    } as const;
    const href = galleryHref(filters, "freshest", CITY_SLUGS);
    expect(href).toBe(`/?obl=${SLUG_KYIVSKA}&misto=${SLUG_A}`);
    const reparsed = parseGalleryQuery(
      Object.fromEntries(new URL(href, "http://x").searchParams),
      CITIES_BY_SLUG,
    );
    expect(reparsed.filters).toEqual(filters);
  });

  it("carries the oblast onto page links and card links", () => {
    const filters = { ...NO_FILTERS, regions: { kind: "oneOf", values: [LVIV_OBL] } } as const;
    expect(galleryPageHref(filters, "freshest", 3, CITY_SLUGS)).toBe(
      `/?obl=${SLUG_LVIVSKA}&stor=3`,
    );
    expect(animalPageHref("a" as AnimalId, filters, "freshest", CITY_SLUGS)).toBe(
      `/tvaryny/a?obl=${SLUG_LVIVSKA}`,
    );
  });

  it("resolves at most 30 city tokens and 27 oblast tokens: the rest are dropped", () => {
    const many = Array.from({ length: 40 }, (_, i) => `place-${i}`);
    expect(cityTokensOf({ misto: many.join(",") })).toHaveLength(MAX_CITY_TOKENS);
    expect(cityTokensOf({ misto: many })).toHaveLength(MAX_CITY_TOKENS);
    const regionSlugs = new Map(many.map((slug, i) => [slug, `r${i}` as RegionId]));
    const { filters } = parseGalleryQuery(
      { obl: many.join(",") },
      { cities: new Map(), regions: regionSlugs },
    );
    expect(filters.regions.kind === "oneOf" && filters.regions.values).toHaveLength(27);
  });

  it("drops empty, over-long and repeated city tokens before they can reach the contract", () => {
    for (const misto of ["", ",", "brovary,", "a,,b", `x,${"a".repeat(101)}`]) {
      const tokens = cityTokensOf({ misto });
      expect(
        tokens.every((t) => t.length > 0 && t.length <= 100),
        misto,
      ).toBe(true);
    }
    expect(cityTokensOf({ misto: "a,,b" })).toEqual(["a", "b"]);
    expect(cityTokensOf({ misto: "brovary," })).toEqual(["brovary"]);
    expect(cityTokensOf({ misto: "" })).toEqual([]);
    expect(cityTokensOf({ misto: ["a", "a,b"] })).toEqual(["a", "b"]);
  });
});

describe("withToggledRegion", () => {
  const regionOfCity = new Map<CityId, RegionId>([
    [CITY_A, KYIV_OBL],
    [CITY_B, LVIV_OBL],
  ]);

  it("selecting an oblast keeps the cities picked elsewhere", () => {
    const filters = { ...NO_FILTERS, cities: { kind: "oneOf", values: [CITY_B] } } as const;
    const next = withToggledRegion(filters, KYIV_OBL, regionOfCity);
    expect(next.regions).toEqual({ kind: "oneOf", values: [KYIV_OBL] });
    expect(next.cities).toEqual({ kind: "oneOf", values: [CITY_B] });
  });

  it("deselecting an oblast drops its cities and keeps the rest", () => {
    const filters = {
      ...NO_FILTERS,
      regions: { kind: "oneOf", values: [KYIV_OBL, LVIV_OBL] },
      cities: { kind: "oneOf", values: [CITY_A, CITY_B] },
    } as const;
    const next = withToggledRegion(filters, KYIV_OBL, regionOfCity);
    expect(next.regions).toEqual({ kind: "oneOf", values: [LVIV_OBL] });
    expect(next.cities).toEqual({ kind: "oneOf", values: [CITY_B] });
  });

  it("deselecting the last oblast returns to any, and keeps a city whose oblast is unknown", () => {
    const filters = {
      ...NO_FILTERS,
      regions: { kind: "oneOf", values: [KYIV_OBL] },
      cities: { kind: "oneOf", values: [CITY_A, "99999999-9999-4999-8999-999999999999" as CityId] },
    } as const;
    const next = withToggledRegion(filters, KYIV_OBL, regionOfCity);
    expect(next.regions).toEqual(ANY);
    expect(next.cities).toEqual({
      kind: "oneOf",
      values: ["99999999-9999-4999-8999-999999999999"],
    });
  });
});

/**
 * Sex-filter feature: `stat`, read and written like the other multi-selects
 * (`misto`/`rozmir`/`vik`). A closed universe over a never-null field -
 * "unknown" is a real value, not an absence - so it collapses on the
 * species/size/age rule.
 */
describe("the sex filter in the URL", () => {
  it("parses `stat`, comma-joined or repeated, dropping a value it doesn't know", () => {
    expect(parseGalleryQuery({ stat: "male" }, NO_SLUGS).filters.sexes).toEqual({
      kind: "oneOf",
      values: ["male"],
    });
    expect(parseGalleryQuery({ stat: ["female", "other"] }, NO_SLUGS).filters.sexes).toEqual({
      kind: "oneOf",
      values: ["female"],
    });
  });

  it("every value is no sex filter at all", () => {
    expect(parseGalleryQuery({ stat: "male,female,unknown" }, NO_SLUGS).filters.sexes).toEqual(ANY);
  });

  it("round-trips through galleryHref with the other filters and the sort", () => {
    const filters = withToggledSex(withOnlySpecies(NO_FILTERS, "cat"), "female");
    const href = galleryHref(filters, "longest_waiting", NO_CITIES);
    expect(href).toBe("/?vyd=cat&stat=female&sort=longest_waiting");
    const reparsed = parseGalleryQuery(
      Object.fromEntries(new URL(href, "http://x").searchParams),
      NO_SLUGS,
    );
    expect(reparsed).toEqual({ filters, sort: "longest_waiting", page: 1 });
  });

  it("is carried into a page link", () => {
    const filters = withToggledSex(NO_FILTERS, "unknown");
    expect(galleryPageHref(filters, "freshest", 2, NO_CITIES)).toBe("/?stat=unknown&stor=2");
  });

  it("toggling it off again leaves no filter", () => {
    expect(withToggledSex(withToggledSex(NO_FILTERS, "male"), "male")).toEqual(NO_FILTERS);
  });

  it("«Скинути» clears it", () => {
    expect(resetFiltersHref("freshest")).toBe("/");
  });
});

/**
 * The pet card's chip link (A6's URL half; PR 5 renders the chip): species
 * plus exactly one filter, every other filter cleared, the default sort, no
 * city. Each expected href is the URL scheme literally.
 */
describe("similarAnimalsHref", () => {
  it.each([
    ["dog", { dimension: "ages", value: "young" }, "/?vyd=dog&vik=young"],
    ["cat", { dimension: "sizes", value: "small" }, "/?vyd=cat&rozmir=small"],
    ["dog", { dimension: "sexes", value: "male" }, "/?vyd=dog&stat=male"],
  ] as const)("%s + %o → %s", (species, chip, expected) => {
    expect(similarAnimalsHref(species, chip)).toBe(expected);
  });

  it("asks a fresh question: nothing but the species and the chip, the default sort, page 1", () => {
    const href = similarAnimalsHref("cat", { dimension: "sexes", value: "female" });
    expect(
      parseGalleryQuery(Object.fromEntries(new URL(href, "http://x").searchParams), NO_SLUGS),
    ).toEqual({
      filters: {
        ...NO_FILTERS,
        species: { kind: "oneOf", values: ["cat"] },
        sexes: { kind: "oneOf", values: ["female"] },
      },
      sort: "freshest",
      page: 1,
    });
  });
});

/**
 * Pet card PR 5, decision B: every gallery card's own link to `/tvaryny/{id}`,
 * carrying the gallery's current filter and sort so the overlay can compute
 * the right neighbours. Same param scheme `galleryHref` already has its own
 * tests for; this only checks the path swap and that the params round-trip.
 */
describe("animalPageHref", () => {
  const ANIMAL_ID = "33333333-3333-4333-8333-333333333333" as AnimalId;

  it("is the bare animal path with no filters, sort or city", () => {
    expect(animalPageHref(ANIMAL_ID, NO_FILTERS, "freshest", NO_CITIES)).toBe(
      `/tvaryny/${ANIMAL_ID}`,
    );
  });

  it("carries the species filter and a non-default sort", () => {
    const href = animalPageHref(
      ANIMAL_ID,
      { ...NO_FILTERS, species: { kind: "oneOf", values: ["dog"] } },
      "longest_waiting",
      NO_CITIES,
    );
    const url = new URL(href, "http://x");
    expect(url.pathname).toBe(`/tvaryny/${ANIMAL_ID}`);
    expect(url.searchParams.get("vyd")).toBe("dog");
    expect(url.searchParams.get("sort")).toBe("longest_waiting");
  });
});

/**
 * Pet card PR 5, his exact template (2026-10-27): "«Показати схожих
 * {котів|собак}: {значення}», with no quotes around the value. The value is
 * lowercase and uses the existing age/size filter labels in lowercase."
 * Each case below is transcribed from that instruction, not derived.
 */
describe("similarAnimalsLabel", () => {
  it("age/size: the existing filter labels, lowercased", () => {
    expect(similarAnimalsLabel("cat", { dimension: "ages", value: "baby" })).toBe(
      "малюк: показати схожих котів",
    );
    expect(similarAnimalsLabel("dog", { dimension: "sizes", value: "large" })).toBe(
      "великий: показати схожих собак",
    );
  });

  it("begins with the chip's visible text when that differs from the filter word (WCAG 2.5.3)", () => {
    expect(similarAnimalsLabel("cat", { dimension: "sizes", value: "large" }, "Велика")).toBe(
      "велика: показати схожих котів",
    );
  });

  it("sex: the existing filter label, lowercased", () => {
    expect(similarAnimalsLabel("dog", { dimension: "sexes", value: "male" })).toBe(
      "хлопчик: показати схожих собак",
    );
  });

  it("mutation proof: a dog chip never says «котів» and a cat chip never says «собак»", () => {
    expect(similarAnimalsLabel("dog", { dimension: "ages", value: "adult" })).not.toContain(
      "котів",
    );
    expect(similarAnimalsLabel("cat", { dimension: "ages", value: "adult" })).not.toContain(
      "собак",
    );
  });
});

/** `similarAnimalsLabel`'s own value source, exported separately because the panel's
 * visible chip text reuses it directly, for every dimension `FilterableChip` still
 * admits (ages, sizes, sexes - gallery filter restructure). */
describe("chipDisplayLabel", () => {
  it("age/size/sex are the filter dropdown's own labels", () => {
    expect(chipDisplayLabel({ dimension: "ages", value: "senior" })).toBe("Літній");
    expect(chipDisplayLabel({ dimension: "sizes", value: "medium" })).toBe("Середній");
    expect(chipDisplayLabel({ dimension: "sexes", value: "female" })).toBe("Дівчинка");
  });
});

describe("links to one city with a landing page go to that page (SEO B3)", () => {
  // City A has a page; city B does not.
  const WITH_PAGE: CitySlugsById = new Map<CityId | RegionId, string | CityWithPage>([
    [CITY_A, { slug: SLUG_A, hasPage: true }],
    [CITY_B, SLUG_B],
    [KYIV_OBL, SLUG_KYIVSKA],
  ]);
  const oneCity = withToggledCity(NO_FILTERS, CITY_A);

  it("one city with a page, other filters kept, its own misto dropped", () => {
    expect(galleryHref(oneCity, "freshest", WITH_PAGE)).toBe(`/tvaryny/misto/${SLUG_A}`);
    expect(galleryHref(withOnlySpecies(oneCity, "cat"), "longest_waiting", WITH_PAGE)).toBe(
      `/tvaryny/misto/${SLUG_A}?vyd=cat&sort=longest_waiting`,
    );
  });

  it("a page link keeps the page number on the city page", () => {
    expect(galleryPageHref(oneCity, "freshest", 3, WITH_PAGE)).toBe(
      `/tvaryny/misto/${SLUG_A}?stor=3`,
    );
  });

  it("stays on the gallery for a city without a page, two cities, or a city with an oblast", () => {
    expect(galleryHref(withToggledCity(NO_FILTERS, CITY_B), "freshest", WITH_PAGE)).toBe(
      `/?misto=${SLUG_B}`,
    );
    expect(galleryHref(withToggledCity(oneCity, CITY_B), "freshest", WITH_PAGE)).toBe(
      `/?misto=${SLUG_A}%2C${SLUG_B}`,
    );
    expect(
      galleryHref(
        { ...oneCity, regions: { kind: "oneOf", values: [KYIV_OBL] } },
        "freshest",
        WITH_PAGE,
      ),
    ).toBe(`/?obl=${SLUG_KYIVSKA}&misto=${SLUG_A}`);
  });

  it("a shelter page's own links never move", () => {
    expect(galleryHref(oneCity, "freshest", WITH_PAGE, "/prytulky/x")).toBe(
      `/prytulky/x?misto=${SLUG_A}`,
    );
  });

  it("the card link keeps the gallery's context as «?misto=», for the overlay's walk", () => {
    const id = "33333333-3333-4333-8333-333333333333" as AnimalId;
    expect(animalPageHref(id, oneCity, "freshest", WITH_PAGE)).toBe(
      `/tvaryny/${id}?misto=${SLUG_A}`,
    );
  });
});

describe("cityPageCanonicalPath", () => {
  it("is the bare city page on page 1 and keeps the page number past it", () => {
    expect(cityPageCanonicalPath("kyiv", 1)).toBe("/tvaryny/misto/kyiv");
    expect(cityPageCanonicalPath("kyiv", 2)).toBe("/tvaryny/misto/kyiv?stor=2");
  });

  it("with a species, the city × species page, the page number kept the same way", () => {
    expect(cityPageCanonicalPath("kyiv", 1, "cat")).toBe("/tvaryny/misto/kyiv/vyd/koty");
    expect(cityPageCanonicalPath("kyiv", 3, "dog")).toBe("/tvaryny/misto/kyiv/vyd/sobaky?stor=3");
  });
});

describe("soleSpeciesOf", () => {
  it("names the one species in any spelling the parser accepts, none for two or garbage", () => {
    expect(soleSpeciesOf({ vyd: "cat" })).toBe("cat");
    expect(soleSpeciesOf({ vyd: ["cat", "cat"] })).toBe("cat");
    expect(soleSpeciesOf({ vyd: "cat,bird" })).toBe("cat");
    expect(soleSpeciesOf({ vyd: "cat,dog" })).toBeNull();
    expect(soleSpeciesOf({ vyd: "bird" })).toBeNull();
    expect(soleSpeciesOf({})).toBeNull();
  });
});

describe("links to one city and one species go to the city × species page when it exists", () => {
  // City A has a page and a cats' page; city B has a page and no species page.
  const WITH_COMBO: CitySlugsById = new Map<CityId | RegionId, string | CityWithPage>([
    [CITY_A, { slug: SLUG_A, hasPage: true, speciesPages: new Set(["cat"] as const) }],
    [CITY_B, { slug: SLUG_B, hasPage: true }],
  ]);
  const cityA = withToggledCity(NO_FILTERS, CITY_A);

  it("one city and its species with a page: that page, misto and vyd dropped, the rest kept", () => {
    expect(galleryHref(withOnlySpecies(cityA, "cat"), "freshest", WITH_COMBO)).toBe(
      `/tvaryny/misto/${SLUG_A}/vyd/koty`,
    );
    expect(galleryPageHref(withOnlySpecies(cityA, "cat"), "longest_waiting", 2, WITH_COMBO)).toBe(
      `/tvaryny/misto/${SLUG_A}/vyd/koty?sort=longest_waiting&stor=2`,
    );
  });

  it("a species with no page there stays on the city page with «?vyd=»", () => {
    expect(galleryHref(withOnlySpecies(cityA, "dog"), "freshest", WITH_COMBO)).toBe(
      `/tvaryny/misto/${SLUG_A}?vyd=dog`,
    );
    expect(
      galleryHref(
        withOnlySpecies(withToggledCity(NO_FILTERS, CITY_B), "cat"),
        "freshest",
        WITH_COMBO,
      ),
    ).toBe(`/tvaryny/misto/${SLUG_B}?vyd=cat`);
  });

  it("the canonical follows the links: the combo with the page number, filters and sort dropped", () => {
    const catsInA = withOnlySpecies(cityA, "cat");
    expect(galleryCanonicalPath(catsInA, "freshest", 1, WITH_COMBO)).toBe(
      `/tvaryny/misto/${SLUG_A}/vyd/koty`,
    );
    expect(
      galleryCanonicalPath(withToggledSize(catsInA, "small"), "longest_waiting", 2, WITH_COMBO),
    ).toBe(`/tvaryny/misto/${SLUG_A}/vyd/koty?stor=2`);
    expect(galleryCanonicalPath(withOnlySpecies(cityA, "dog"), "freshest", 1, WITH_COMBO)).toBe(
      `/tvaryny/misto/${SLUG_A}`,
    );
  });
});

describe("withoutPlaceParams", () => {
  it("drops the city and oblast params and keeps the rest", () => {
    expect(withoutPlaceParams({ misto: "a", obl: "b", vyd: "dog", stor: "2" })).toEqual({
      vyd: "dog",
      stor: "2",
    });
  });
});

describe("galleryCanonicalPath (SEO B3, owner 2026-11-18; plain pages 2026-11-27)", () => {
  const WITH_PAGE: CitySlugsById = new Map<CityId | RegionId, string | CityWithPage>([
    [CITY_A, { slug: SLUG_A, hasPage: true }],
    [CITY_B, SLUG_B],
    [KYIV_OBL, SLUG_KYIVSKA],
  ]);
  const oneCity = withToggledCity(NO_FILTERS, CITY_A);
  const DEFAULT = "freshest";

  it("one city with a page: the city page, filters and sort dropped, the page number kept", () => {
    expect(galleryCanonicalPath(oneCity, DEFAULT, 1, WITH_PAGE)).toBe(`/tvaryny/misto/${SLUG_A}`);
    expect(
      galleryCanonicalPath(withOnlySpecies(oneCity, "dog"), "longest_waiting", 3, WITH_PAGE),
    ).toBe(`/tvaryny/misto/${SLUG_A}?stor=3`);
  });

  it("the plain list: each page past the first is its own canonical", () => {
    expect(galleryCanonicalPath(NO_FILTERS, DEFAULT, 1, WITH_PAGE)).toBe("/");
    expect(galleryCanonicalPath(NO_FILTERS, DEFAULT, 2, WITH_PAGE)).toBe("/?stor=2");
    expect(galleryCanonicalPath(NO_FILTERS, DEFAULT, 7, WITH_PAGE)).toBe("/?stor=7");
  });

  it("a filter or a sort other than the default keeps the bare gallery, whatever the page", () => {
    expect(galleryCanonicalPath(NO_FILTERS, "longest_waiting", 2, WITH_PAGE)).toBe("/");
    expect(galleryCanonicalPath(withOnlySpecies(NO_FILTERS, "dog"), DEFAULT, 2, WITH_PAGE)).toBe(
      "/",
    );
    expect(galleryCanonicalPath(withToggledCity(NO_FILTERS, CITY_B), DEFAULT, 2, WITH_PAGE)).toBe(
      "/",
    );
    expect(galleryCanonicalPath(withToggledCity(oneCity, CITY_B), DEFAULT, 1, WITH_PAGE)).toBe("/");
    expect(
      galleryCanonicalPath(
        { ...oneCity, regions: { kind: "oneOf", values: [KYIV_OBL] } },
        DEFAULT,
        2,
        WITH_PAGE,
      ),
    ).toBe("/");
  });
});

describe("servedPageHref (owner, 2026-11-27)", () => {
  it("swaps in the served page and keeps every other param, in order, repeats included", () => {
    expect(servedPageHref("/", { vyd: "dog", stor: "99", misto: ["kyiv", "bucha"] }, 4)).toBe(
      "/?vyd=dog&stor=4&misto=kyiv&misto=bucha",
    );
  });

  it("page 1 drops «stor»; nothing else left means no query at all", () => {
    expect(servedPageHref("/", { stor: "99", sort: "longest_waiting" }, 1)).toBe(
      "/?sort=longest_waiting",
    );
    expect(servedPageHref("/tvaryny/misto/kyiv", { stor: "1e21" }, 1)).toBe("/tvaryny/misto/kyiv");
  });
});
