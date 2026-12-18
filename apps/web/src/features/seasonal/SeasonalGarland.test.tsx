import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SeasonalGarland } from "./SeasonalGarland";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const at = (iso: string) => () => new Date(iso);

describe("SeasonalGarland", () => {
  it("renders a decorative, unfocusable garland inside the window", () => {
    const { getByTestId } = render(<SeasonalGarland clock={at("2026-12-24T12:00:00Z")} />);
    const garland = getByTestId("seasonal-garland");
    expect(garland.getAttribute("aria-hidden")).toBe("true");
    expect(garland.querySelector("a, button, input, select, textarea, [tabindex]")).toBeNull();
  });

  it.each([
    ["the day before the window", "2026-12-19T12:00:00Z"],
    ["after the window", "2027-01-15T12:00:00Z"],
  ])("renders nothing %s", (_, iso) => {
    const { container } = render(<SeasonalGarland clock={at(iso)} />);
    expect(container.innerHTML).toBe("");
  });
});
