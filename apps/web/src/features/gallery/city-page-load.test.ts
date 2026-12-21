import { ORPCError } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";
import { type CityPageClient, loadCityPage, loadCitySpeciesPage } from "./city-page-load";
import { KYIV_LABEL } from "./test-places";

const KYIV = KYIV_LABEL;

function stub(withPages: () => Promise<unknown>, via: "slug" | "alias" | "id" = "slug") {
  const resolveTokens = vi.fn(async ({ tokens }: { tokens: string[] }) =>
    tokens.map((token) => ({ token, city: KYIV, via })),
  );
  return {
    client: { cities: { resolveTokens, withPages: vi.fn(withPages) } } as unknown as CityPageClient,
    resolveTokens,
  };
}

/** The refusals the database-backed test (`app/tvaryny/misto/[slug]/page.test.tsx`) cannot provoke. */
describe("loadCityPage's refusals", () => {
  it("a refusal for rate is its own state, never «not found»", async () => {
    const { client } = stub(async () => {
      throw new ORPCError("RATE_LIMITED");
    });
    expect(await loadCityPage("kyiv", client)).toEqual({ kind: "rate_limited" });
  });

  it("any other failure is thrown to the error boundary", async () => {
    const { client } = stub(async () => {
      throw new Error("connection terminated");
    });
    await expect(loadCityPage("kyiv", client)).rejects.toThrow("connection terminated");
  });

  it("a known city with no page is empty; its former slug still moves; an id is not found", async () => {
    expect(await loadCityPage("kyiv", stub(async () => []).client)).toEqual({
      kind: "empty",
      city: KYIV,
    });
    expect(await loadCityPage("old-kyiv", stub(async () => [], "alias").client)).toEqual({
      kind: "moved",
      slug: KYIV.slug,
      speciesPages: new Set(),
    });
    expect(await loadCityPage("kyiv", stub(async () => [], "id").client)).toEqual({
      kind: "not_found",
    });
  });

  it("an empty or over-long slug is not found without asking the server", async () => {
    const { client, resolveTokens } = stub(async () => []);
    expect(await loadCityPage("", client)).toEqual({ kind: "not_found" });
    expect(await loadCityPage("x".repeat(500), client)).toEqual({ kind: "not_found" });
    expect(resolveTokens).not.toHaveBeenCalled();
  });
});

/** A city with a page whose verified shelters list `dog` dogs and `cat` cats. */
const counted = (dog: number, cat: number) => async () => [
  { cityId: KYIV.id, species: ["dog", "cat"], speciesCounts: { dog, cat } },
];

describe("loadCitySpeciesPage: the page exists from 5 of the species (owner, 2026-12-21)", () => {
  // The other species sits on the other side of the threshold, so only the page's own count decides.
  it.each([
    ["koty", "cat", counted(4, 5), counted(5, 4)],
    ["sobaky", "dog", counted(5, 4), counted(4, 5)],
  ] as const)("%s: at 5 the page, at 4 not found", async (slug, species, atFive, atFour) => {
    expect(await loadCitySpeciesPage(KYIV.slug, slug, stub(atFive).client)).toMatchObject({
      kind: "page",
      city: { slug: KYIV.slug },
      species,
    });
    expect(await loadCitySpeciesPage(KYIV.slug, slug, stub(atFour).client)).toEqual({
      kind: "not_found",
    });
  });

  it("an unknown species slug is not found without asking the server", async () => {
    const { client, resolveTokens } = stub(counted(9, 9));
    expect(await loadCitySpeciesPage(KYIV.slug, "ptakhy", client)).toEqual({ kind: "not_found" });
    expect(await loadCitySpeciesPage(KYIV.slug, "cat", client)).toEqual({ kind: "not_found" });
    expect(resolveTokens).not.toHaveBeenCalled();
  });

  it("a former city slug moves to the page under the current slug, only while the page exists", async () => {
    expect(
      await loadCitySpeciesPage("old-kyiv", "koty", stub(counted(0, 5), "alias").client),
    ).toEqual({ kind: "moved", path: `/tvaryny/misto/${KYIV.slug}/vyd/koty` });
    expect(
      await loadCitySpeciesPage("old-kyiv", "koty", stub(counted(9, 4), "alias").client),
    ).toEqual({ kind: "not_found" });
  });

  it("an empty city has no species page, and a refusal for rate passes through", async () => {
    expect(await loadCitySpeciesPage(KYIV.slug, "koty", stub(async () => []).client)).toEqual({
      kind: "not_found",
    });
    const refused = stub(async () => {
      throw new ORPCError("RATE_LIMITED");
    });
    expect(await loadCitySpeciesPage(KYIV.slug, "koty", refused.client)).toEqual({
      kind: "rate_limited",
    });
  });
});
