import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Mascot } from "../../ui/Mascot";
import { SiteHeader } from "../chrome/SiteHeader";
import { SeasonalLogoHats } from "./SeasonalLogoHats";
import { SeasonalMascotHat } from "./SeasonalMascotHat";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const inWindow = () => new Date("2026-12-24T12:00:00Z");
const afterWindow = () => new Date("2027-01-15T12:00:00Z");
const beforeWindow = () => new Date("2026-12-19T12:00:00Z");

const FOCUSABLE = "a, button, input, select, textarea, [tabindex]";

describe("SeasonalLogoHats", () => {
  it("is one decorative span in the window (the CSS draws both hats), with nothing to focus", () => {
    render(<SeasonalLogoHats clock={inWindow} />);
    const root = screen.getByTestId("seasonal-logo-hats");
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.classList.contains("seasonal-logo-hats")).toBe(true);
    expect(root.querySelectorAll(FOCUSABLE)).toHaveLength(0);
  });

  it.each([
    ["after", afterWindow],
    ["before", beforeWindow],
  ])("renders nothing %s the window", (_, clock) => {
    const { container } = render(<SeasonalLogoHats clock={clock} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("SeasonalMascotHat", () => {
  it.each(["cat", "dog"] as const)(
    "is a hat inside the lying %s's own svg in the window",
    (kind) => {
      const { container } = render(
        <Mascot
          {...(kind === "cat" ? ({ kind: "cat" } as const) : ({ kind: "dog" } as const))}
          pose="lie"
          size={48}
          accessory={<SeasonalMascotHat kind={kind} clock={inWindow} />}
        />,
      );
      const outer = container.querySelector("svg[data-mascot]");
      const hat = screen.getByTestId("seasonal-mascot-hat");
      expect(hat.parentElement).toBe(outer);
      expect(hat.getAttribute("aria-hidden")).toBe("true");
      expect(outer?.getAttribute("overflow")).toBe("visible");
    },
  );

  it.each([
    ["after", afterWindow],
    ["before", beforeWindow],
  ])("renders nothing %s the window", (_, clock) => {
    const { container } = render(<SeasonalMascotHat kind="dog" clock={clock} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("Mascot accessory slot", () => {
  it("renders exactly as before without an accessory", () => {
    const { container } = render(<Mascot kind="cat" pose="lie" size={48} />);
    const svg = container.querySelector("svg");
    expect(svg?.hasAttribute("overflow")).toBe(false);
    expect(svg?.children).toHaveLength(3);
  });
});

describe("the header logo", () => {
  // The header reads the real clock; the test-only override pins the day.
  it("keeps its accessible name and gains no focusable element with the hats on", () => {
    vi.stubEnv("OPIKA_TEST_SEASONAL_TODAY", "2026-12-24");
    render(<SiteHeader wordmarkIsCurrentPage kabinetSignedIn={false} />);
    const wordmark = screen.getByTestId("site-wordmark");
    expect(wordmark.querySelector('[data-testid="seasonal-logo-hats"]')).toBeTruthy();
    expect(wordmark.textContent).toBe("Opika");
    expect(wordmark.querySelectorAll(FOCUSABLE)).toHaveLength(0);
  });

  it("links home under its own name with the hats on", () => {
    vi.stubEnv("OPIKA_TEST_SEASONAL_TODAY", "2026-12-24");
    render(<SiteHeader kabinetSignedIn={false} />);
    expect(screen.getByRole("link", { name: "Opika" }).getAttribute("href")).toBe("/");
  });

  it("carries no seasonal element outside the window", () => {
    vi.stubEnv("OPIKA_TEST_SEASONAL_TODAY", "2027-01-15");
    const { container } = render(<SiteHeader kabinetSignedIn={false} />);
    expect(container.querySelectorAll('[data-testid^="seasonal-"]')).toHaveLength(0);
  });
});
