import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import NotFound, { metadata } from "./not-found";

/** The minimal root 404 (`notFound()` with no nearer boundary); unknown addresses get `[...rest]`'s. */
afterEach(() => vi.unstubAllEnvs());

describe("the root 404", () => {
  it("has no seasonal decor, even with the holiday window open", () => {
    vi.stubEnv("OPIKA_TEST_SEASONAL_TODAY", "2026-12-24");
    const { container } = render(<NotFound />);
    expect(container.querySelector('[data-testid^="seasonal-"]')).toBeNull();
  });

  it("is kept out of search results", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("says what happened and leads home, under the plain header", () => {
    render(<NotFound />);

    const main = screen.getByRole("main");
    expect(
      within(main).getByRole("heading", { level: 1, name: "Такої сторінки немає." }),
    ).toBeTruthy();
    expect(within(main).getByRole("link", { name: "На головну" }).getAttribute("href")).toBe("/");
    const banner = screen.getByRole("banner");
    expect(within(banner).getByRole("link", { name: "Тварини" })).toBeTruthy();
  });
});
