import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SeasonalSnow } from "./SeasonalSnow";

afterEach(cleanup);

const at = (iso: string) => () => new Date(iso);
const inWindow = at("2026-12-24T12:00:00Z");

describe("SeasonalSnow", () => {
  it("renders a decorative, unfocusable layer inside the window", () => {
    const { getByTestId } = render(<SeasonalSnow clock={inWindow} />);
    const snow = getByTestId("seasonal-snow");
    expect(snow.getAttribute("aria-hidden")).toBe("true");
    expect(snow.querySelector("a, button, input, select, textarea, [tabindex]")).toBeNull();
  });

  it("has 46 flakes, 18 of them desktop-only", () => {
    const { container } = render(<SeasonalSnow clock={inWindow} />);
    const flakes = container.querySelectorAll("[data-flake]");
    expect(flakes).toHaveLength(46);
    const desktopOnly = [...flakes].filter((flake) =>
      flake.classList.contains("max-tablet:hidden"),
    );
    expect(desktopOnly).toHaveLength(18);
  });

  it("draws the same snow on every render", () => {
    const first = render(<SeasonalSnow clock={inWindow} />).container.innerHTML;
    cleanup();
    const second = render(<SeasonalSnow clock={inWindow} />).container.innerHTML;
    expect(second).toBe(first);
  });

  it.each([
    ["the day before the window", "2026-12-19T12:00:00Z"],
    ["after the window", "2027-01-15T12:00:00Z"],
  ])("renders nothing %s", (_, iso) => {
    const { container } = render(<SeasonalSnow clock={at(iso)} />);
    expect(container.innerHTML).toBe("");
  });
});
