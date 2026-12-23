import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WithMockRouter } from "../gallery/test-router";
import { ShowcaseScreen } from "./ShowcaseScreen";
import type { ShowcaseListed } from "./showcase-load";

// It reads the public database client; its own test covers it.
vi.mock("../chrome/PublicSiteFooter", () => ({ PublicSiteFooter: () => null }));

const CARD = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Лео",
  species: "cat",
  primaryPhoto: { storageKey: "/seed-photos/cat-1.jpg", width: 800, height: 1000, alt: null },
  cityId: "00000000-0000-4000-8000-0000000000c1",
  adoptedMonth: { year: 2026, month: 12 },
  link: { kind: "shelter" },
  shelter: {
    id: "00000000-0000-4000-8000-0000000000a1",
    displayName: "Лапа допомоги",
    verification: "listed_before_verification",
  },
} as unknown as ShowcaseListed["animals"][number];

describe("«Уже вдома» for a search snippet", () => {
  it("keeps the page numbers out, and the badge apart from the name", () => {
    const listed = { animals: [CARD], cityLabels: [], page: 2, totalPages: 3 };
    render(
      <WithMockRouter>
        <ShowcaseScreen listed={listed as unknown as ShowcaseListed} kabinetSignedIn={false} />
      </WithMockRouter>,
    );
    const pages = screen.getByRole("navigation", { name: "Сторінки" });
    expect(pages.closest("div[data-nosnippet]")).not.toBeNull();
    const card = screen.getByTestId("showcase-card");
    expect(card.closest("[data-nosnippet]")).toBeNull();
    expect(card.textContent).toMatch(/^На перевірці Лео/u);
  });
});
