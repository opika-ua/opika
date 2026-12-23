import type { AnimalDetailView } from "@opika/contracts";
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANIMAL_ID,
  makeDetailAnimal,
  makeDetailShelter,
  makeHomeFoundView,
} from "../../../features/animal-detail/test-fixtures";
import { WithMockRouter } from "../../../features/gallery/test-router";
import { animalImageUrls } from "../../../seo/animal-image-urls";
import { renderAnimalPage } from "./page";

vi.mock("../../../api/browser-client", () => ({
  revealBrowserClient: { session: { bootstrap: vi.fn() }, animals: { reveal: vi.fn() } },
}));

const photo = (storageKey: string): AnimalDetailView["photos"][number] => ({
  storageKey,
  width: 1200,
  height: 1500,
  alt: null,
});
const FIRST = photo(`animals/${ANIMAL_ID}/11111111-1111-4111-8111-111111111111`);
const SECOND = photo(`animals/${ANIMAL_ID}/22222222-2222-4222-8222-222222222222`);
const SEED = photo("/seed-photos/cat-1.jpg");

function renderWith(photos: AnimalDetailView["photos"]) {
  const load = {
    kind: "animal" as const,
    view: {
      animal: makeDetailAnimal({ photos }),
      shelter: makeDetailShelter(),
      cityName: "Бровари",
      cityPlace: "м. Бровари",
      backToGalleryHref: "/",
      sameShelter: null,
      cityPagePath: null,
    },
  };
  return render(<WithMockRouter>{renderAnimalPage(load, false)}</WithMockRouter>).container;
}

/** The page's WebPage nodes, read off the rendered JSON-LD scripts. */
const webPages = (container: HTMLElement) =>
  [...container.querySelectorAll('script[type="application/ld+json"]')]
    .map((script) => JSON.parse(script.textContent ?? ""))
    .filter((node) => node["@type"] === "WebPage");

/** Google's preferred image for the page (owner, 2026-12-23): the photo the page shows first. */
describe("the animal page's primaryImageOfPage", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_R2_PUBLIC_BASE_URL", "https://cdn.test.invalid");
    // The `<picture>` form names its loader itself, so the test sees production's own `src`.
    vi.stubEnv("NEXT_PUBLIC_R2_AVIF", "1");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is the first photo's own <img src>, on the animal's own address", () => {
    const container = renderWith([FIRST, SECOND]);
    const shown = container.querySelector("picture img")?.getAttribute("src");
    expect(shown).toContain(FIRST.storageKey);
    expect(webPages(container)).toEqual([
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        url: `https://opika.org.ua/tvaryny/${ANIMAL_ID}`,
        primaryImageOfPage: shown,
      },
    ]);
  });

  it.each([
    ["no photo", []],
    ["a seed photo first, whatever follows it", [SEED, SECOND]],
  ])("is left out with %s", (_case, photos) => {
    expect(webPages(renderWith(photos))).toEqual([]);
  });

  // The address builder alone: a real key cannot render at all without the base.
  it("has no address to name without a photo base URL", () => {
    expect(animalImageUrls([FIRST], undefined)).toEqual([]);
    expect(animalImageUrls([FIRST], "")).toEqual([]);
  });

  it("is left out on «Уже вдома»", () => {
    const { container } = render(
      <WithMockRouter>
        {renderAnimalPage(
          { kind: "home_found", view: makeHomeFoundView({ primaryPhoto: FIRST }) },
          false,
        )}
      </WithMockRouter>,
    );
    expect(webPages(container)).toEqual([]);
  });
});
