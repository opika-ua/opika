import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MetaLine } from "./MetaLine";

describe("MetaLine", () => {
  it("reads as its parts, a space between them: the separators are drawn, not text", () => {
    render(<MetaLine parts={["Хлопчик", "дорослий", "середній"]} testId="meta" />);
    const meta = screen.getByTestId("meta");
    const parts = meta.querySelectorAll(".inline-list-row > *");
    expect(Array.from(parts).map((part) => part.textContent)).toEqual([
      "Хлопчик",
      "дорослий",
      "середній",
    ]);
    expect(meta.textContent).toBe("Хлопчик дорослий середній");
  });

  it("renders a single part on its own", () => {
    render(<MetaLine parts={["Малий"]} testId="meta" />);
    expect(screen.getByTestId("meta").textContent).toBe("Малий");
  });
});
