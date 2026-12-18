import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SANTA_HAT_MATRIX, SantaHat } from "./SantaHat";

afterEach(cleanup);

const count = (cell: string) => SANTA_HAT_MATRIX.join("").split(cell).length - 1;

/** The drawn runs of one colour, read back from its path: [x, y, width] each. */
function runsOf(container: HTMLElement, fill: string): number[][] {
  const d = container.querySelector(`path[fill="${fill}"]`)?.getAttribute("d") ?? "";
  return [...d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)].map((m) => m.slice(1).map(Number));
}
const areaOf = (runs: number[][]) => runs.reduce((sum, [, , w]) => sum + (w ?? 0), 0);

describe("SantaHat", () => {
  it("draws exactly the matrix cells: same red and white area, nothing on the empty cells", () => {
    const { container } = render(<SantaHat />);
    expect(areaOf(runsOf(container, "#E2403A"))).toBe(count("R"));
    expect(areaOf(runsOf(container, "var(--color-page)"))).toBe(count("W"));
  });

  it("keeps the pompom tip on the right, never mirrored", () => {
    const { container } = render(<SantaHat />);
    const tip = runsOf(container, "var(--color-page)").find(([, y]) => y === 1);
    expect(tip?.[0]).toBe(9);
  });

  it("is decorative", () => {
    const { container } = render(<SantaHat />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("focusable")).toBe("false");
  });

  it("is the same hat the header logo's CSS draws", () => {
    const { container } = render(<SantaHat />);
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "seasonal.css"), "utf8");
    const rule = css.slice(css.indexOf(".seasonal-logo-hats::before,"));
    const drawn = decodeURIComponent(/url\("data:image\/svg\+xml,([^"]+)"\)/.exec(rule)?.[1] ?? "");
    expect(drawn).toContain("<svg");
    for (const path of container.querySelectorAll("path")) {
      // The data URI cannot read a CSS variable, so the cream is the page token's literal value.
      const fill =
        path.getAttribute("fill") === "var(--color-page)" ? "#FAF7F6" : path.getAttribute("fill");
      expect(drawn).toContain(`fill="${fill}" d="${path.getAttribute("d")}"`);
    }
  });
});
