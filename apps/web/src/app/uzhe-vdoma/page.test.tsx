import { animalRepo, cityRepo, shelterRepo } from "@opika/db/repos";
import { makeAnimal, makeCity, makeShelter } from "@opika/db/test";
import type { AnimalId, AnimalListingState, ShelterVerification } from "@opika/domain";
import { render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { anonymousRouterClient } from "../../api/server-client";
import { createTestHarness, type TestHarness } from "../../api/test-harness";
import { loadShowcase } from "../../features/showcase/showcase-load";
import { renderShowcase } from "./page";

/** `/uzhe-vdoma` (owner, 2026-11-30): a 404 with nothing shown, the page from the first animal. */

let h: TestHarness;
beforeAll(async () => {
  h = await createTestHarness();
});
afterAll(async () => h.cleanup());
beforeEach(async () => h.truncate());

const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

/** Next's `notFound()` throws this digest; the not-found page renders. */
const isNotFound = (error: unknown) =>
  error instanceof Error &&
  "digest" in error &&
  String((error as { digest: unknown }).digest).includes("404");

const shown = (at: Date): AnimalListingState => ({
  kind: "adopted",
  adoptedAt: at,
  showcase: { kind: "shown", since: at },
});

async function seed(
  animals: readonly { name: string; adoptedAt: Date; everServedAt?: Date | null }[],
  verification?: ShelterVerification,
  earlyListingSince?: Date,
) {
  const city = makeCity();
  await cityRepo(h.db).insert(city);
  const shelter = makeShelter({
    displayName: "Притулок Тест",
    publicLocation: { ...makeShelter().publicLocation, cityId: city.id },
    ...(verification && { verification }),
    ...(earlyListingSince && { earlyListingSince }),
  });
  await shelterRepo(h.db).insert(shelter);
  const ids: AnimalId[] = [];
  for (const animal of animals) {
    const id = crypto.randomUUID() as AnimalId;
    ids.push(id);
    await animalRepo(h.db).insert(
      makeAnimal({
        id,
        shelterId: shelter.id,
        name: animal.name,
        // A seed photo path: `Photo` renders it without the R2 base the tests don't set.
        photos: [{ storageKey: "/seed-photos/dog-1.jpg", width: 800, height: 1000, alt: null }],
        listing: shown(animal.adoptedAt),
        everServedAt: animal.everServedAt === undefined ? daysAgo(200) : animal.everServedAt,
      }),
      city.id,
    );
  }
  return { shelter, city, ids };
}

const load = (page = 1) => loadShowcase(page, anonymousRouterClient(h.db));

describe("/uzhe-vdoma", () => {
  it("is Next's 404 with nothing shown", async () => {
    const result = await load();
    expect(result).toEqual({ kind: "not_found" });
    expect(() => renderShowcase(result, 1, false)).toThrow();
    try {
      renderShowcase(result, 1, false);
    } catch (error) {
      expect(isNotFound(error)).toBe(true);
    }
  });

  it("is the page from one shown animal: the heading, the intro and its card", async () => {
    await seed([{ name: "Бурштин", adoptedAt: daysAgo(10) }]);
    render(<>{renderShowcase(await load(), 1, false)}</>);
    expect(screen.getByRole("heading", { level: 1, name: "Уже вдома" })).toBeTruthy();
    expect(
      screen.getByText(
        "Ці тварини були на Opika і вже живуть у своїх родинах. Кого тут показати, вирішують притулки.",
      ),
    ).toBeTruthy();
    const card = within(screen.getByTestId("showcase-card"));
    expect(card.getByText("Бурштин")).toBeTruthy();
    expect(card.getByText("Притулок Тест")).toBeTruthy();
    expect(card.getByText(/^Удома з \S+ \d{4}$/)).toBeTruthy();
    // Not a dead end (owner, 2026-11-30): on to the gallery, `/` (where `/tvaryny` redirects).
    const more = screen.getByRole("link", { name: "Хто ще шукає дім →" });
    expect(more.getAttribute("href")).toBe("/");
  });

  it("links to the animal's own page while it answers «Уже вдома», then to the shelter's", async () => {
    const { shelter, ids } = await seed([
      { name: "Свіжий", adoptedAt: daysAgo(10) },
      { name: "Давній", adoptedAt: daysAgo(120) },
      // Adopted before it was ever public: its own page is a 404, so the card can't lead there.
      { name: "Непоказаний", adoptedAt: daysAgo(5), everServedAt: null },
    ]);
    render(<>{renderShowcase(await load(), 1, false)}</>);
    const hrefOf = (name: string) =>
      screen
        .getAllByTestId("showcase-card")
        .find((card) => card.textContent?.includes(name))
        ?.getAttribute("href");
    expect(hrefOf("Свіжий")).toBe(`/tvaryny/${ids[0]}`);
    expect(hrefOf("Давній")).toBe(`/prytulky/${shelter.id}`);
    expect(hrefOf("Непоказаний")).toBe(`/prytulky/${shelter.id}`);
  });

  it("marks an early-listed shelter's card «На перевірці», as the gallery does", async () => {
    await seed(
      [{ name: "Рання", adoptedAt: daysAgo(3) }],
      {
        status: "pending",
        submittedAt: daysAgo(5),
        evidence: { items: [], submittedAt: daysAgo(5) },
      },
      daysAgo(4),
    );
    render(<>{renderShowcase(await load(), 1, false)}</>);
    expect(within(screen.getByTestId("showcase-card")).getByText("На перевірці")).toBeTruthy();
  });
});
