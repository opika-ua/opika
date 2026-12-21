import type { CityLabelView } from "@opika/contracts";
import type { AnimalSpecies, CityId } from "@opika/domain";
import { describe, expect, it } from "vitest";
import { expectOgUrlIsCanonical } from "../../../../../../seo/og-url-assert";
import { citySpeciesPageMetadataOf } from "./page";

const KYIV = {
  id: "c1000000-0000-4000-8000-000000000002" as CityId,
  slug: "kyiv",
  kind: "city",
  nameScope: "unique_in_ukraine",
  regionId: "r0000000-0000-4000-8000-000000000001",
  name: "Київ",
  regionShort: "м. Київ",
  raion: null,
} as unknown as CityLabelView;

const page = (species: AnimalSpecies) =>
  ({ kind: "page", city: KYIV, species, speciesPages: new Set([species]) }) as const;

describe("a city × species page's head (SEO round 4)", () => {
  it.each([
    [
      "cat",
      "Взяти кота з притулку – Київ – Opika",
      "Коти в добрі руки з притулків і від волонтерів – Київ. Напишіть напряму, контакти – на картці.",
      "/tvaryny/misto/kyiv/vyd/koty",
    ],
    [
      "dog",
      "Взяти собаку з притулку – Київ – Opika",
      "Собаки в добрі руки з притулків і від волонтерів – Київ. Напишіть напряму, контакти – на картці.",
      "/tvaryny/misto/kyiv/vyd/sobaky",
    ],
  ] as const)(
    "%s: the city row's title and description, self-canonical",
    (species, title, description, canonical) => {
      const metadata = citySpeciesPageMetadataOf(page(species), 1);
      expect(metadata.title).toEqual({ absolute: title });
      expect(metadata.description).toBe(description);
      expect(metadata.alternates?.canonical).toBe(canonical);
      expect(metadata.openGraph).toMatchObject({ title, description });
      expectOgUrlIsCanonical(metadata, canonical);
    },
  );

  it("page 2 names the page before the site name and keeps it in the canonical", () => {
    const metadata = citySpeciesPageMetadataOf(page("cat"), 2);
    expect(metadata.title).toEqual({
      absolute: "Взяти кота з притулку – Київ – сторінка 2 – Opika",
    });
    expect(metadata.alternates?.canonical).toBe("/tvaryny/misto/kyiv/vyd/koty?stor=2");
  });

  it("a refusal to answer is noindex; a 404 or a 308 sets nothing of its own", () => {
    expect(citySpeciesPageMetadataOf({ kind: "rate_limited" }, 1)).toEqual({
      robots: { index: false, follow: false },
    });
    expect(citySpeciesPageMetadataOf({ kind: "not_found" }, 1)).toEqual({});
    expect(
      citySpeciesPageMetadataOf({ kind: "moved", path: "/tvaryny/misto/kyiv/vyd/koty" }, 1),
    ).toEqual({});
  });
});
