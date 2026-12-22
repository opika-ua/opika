import type { ShelterId } from "@opika/domain";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CityOrganisations } from "./CityOrganisations";
import { cityOrganisationsParts } from "./city-page-text";

const organisation = (index: number, count: number) => ({
  shelterId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}` as ShelterId,
  displayName: `Організація ${index}`,
  count,
});

describe("CityOrganisations", () => {
  it("names the block by its heading and links all seven organisations to their pages", () => {
    const seven = [7, 6, 5, 4, 3, 2, 1].map((count, i) => organisation(i + 1, count));
    render(<CityOrganisations parts={cityOrganisationsParts("Бровари", seven) ?? []} />);

    expect(screen.getByRole("region", { name: "Організації в цьому місті" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Організації в цьому місті");
    const links = screen.getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual(
      seven.map((entry) => [entry.displayName, `/prytulky/${entry.shelterId}`]),
    );
    expect(links[0]?.parentElement?.textContent).toBe(
      "Бровари: на Opika 28 тварин від 7 організацій – Організація 1, Організація 2, Організація 3, Організація 4, Організація 5, Організація 6, Організація 7.",
    );
  });
});
