import type { CityLabelView, GalleryFacetCounts, PlaceOptionView } from "@opika/contracts";
import type { CityId, RegionId } from "@opika/domain";
import { describe, expect, it } from "vitest";
import { cityPickerOptions } from "./gallery/picker-model";
import { placeOptionOf } from "./kabinet/shared/city-picker";
import { registrationPlaceOptionOf } from "./registration/cities";

const CITY_ID = "c1000000-0000-4000-8000-000000000001" as CityId;
const REGION_ID = "814661e1-67de-532e-a38e-2216d8b521ff" as RegionId;

type Place = {
  nameScope: PlaceOptionView["nameScope"];
  kind: PlaceOptionView["kind"];
  name: string;
  raion: string | null;
  hromada: string | null;
  regionShort: string;
};

/** One settlement as each of the three pickers receives it. */
function details(place: Place) {
  const kabinet = placeOptionOf({
    id: CITY_ID,
    kind: place.kind,
    slug: "vyshneve" as PlaceOptionView["slug"],
    nameScope: place.nameScope,
    name: place.name,
    district: place.raion,
    hromada: place.hromada,
    region: { id: REGION_ID, ukShort: place.regionShort },
  }).detail;
  const registration = registrationPlaceOptionOf({
    id: CITY_ID,
    slug: "vyshneve",
    nameUk: place.name,
    kind: place.kind,
    districtNameUk: place.raion,
    hromadaNameUk: place.hromada,
    nameScope: place.nameScope,
    regionId: REGION_ID,
    regionUkShort: place.regionShort,
  }).detail;
  const label: CityLabelView = {
    id: CITY_ID,
    slug: "vyshneve" as CityLabelView["slug"],
    kind: place.kind,
    nameScope: place.nameScope,
    regionId: REGION_ID,
    name: place.name,
    regionShort: place.regionShort,
    raion: place.raion,
  };
  const counts: GalleryFacetCounts = {
    cities: [{ cityId: CITY_ID, count: 1, label, hasPage: false }],
    regions: [],
    ages: { baby: 0, young: 0, adult: 0, senior: 0 },
    sizes: { small: 0, medium: 0, large: 0 },
    sexes: { male: 0, female: 0, unknown: 0 },
    species: { dog: 0, cat: 0 },
    indexableBySpecies: { dog: 0, cat: 0 },
  };
  const gallery = cityPickerOptions(counts, { kind: "any" }, { kind: "any" }, [])[0]?.detail;
  return { kabinet, registration, gallery };
}

describe("a picker's place line (owner, 2026-12-21)", () => {
  it("is the same in every picker for a name repeated inside its oblast", () => {
    const line = "Бучанський р-н, Київська обл.";
    expect(
      details({
        nameScope: "unique_in_district",
        kind: "village",
        name: "Вишневе",
        raion: "Бучанський",
        hromada: "Вишнева сільська територіальна громада",
        regionShort: "Київська обл.",
      }),
    ).toEqual({ kabinet: line, registration: line, gallery: line });
  });

  it("names the hromada in kabinet and registration for a name shared inside its raion", () => {
    const { kabinet, registration } = details({
      nameScope: "shared_in_district",
      kind: "village",
      name: "Вишневе",
      raion: "Бучанський район",
      hromada: "Ірпінська міська територіальна громада",
      regionShort: "Київська обл.",
    });
    expect(kabinet).toBe("Бучанський р-н, Ірпінська громада, Київська обл.");
    expect(registration).toBe(kabinet);
  });

  it("confirms a unique name in kabinet and registration (full), the gallery adds nothing", () => {
    expect(
      details({
        nameScope: "unique_in_ukraine",
        kind: "city",
        name: "Вишгород",
        raion: "Вишгородський район",
        hromada: null,
        regionShort: "Київська обл.",
      }),
    ).toEqual({
      kabinet: "Вишгородський р-н, Київська обл.",
      registration: "Вишгородський р-н, Київська обл.",
      gallery: null,
    });
  });

  it("has no line anywhere for Kyiv: its oblast is itself and it has no raion", () => {
    expect(
      details({
        nameScope: "unique_in_ukraine",
        kind: "special_status_city",
        name: "Київ",
        raion: null,
        hromada: null,
        regionShort: "м. Київ",
      }),
    ).toEqual({ kabinet: undefined, registration: undefined, gallery: null });
  });
});
