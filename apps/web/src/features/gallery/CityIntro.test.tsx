import type { ShelterId } from "@opika/domain";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CityIntro } from "./CityIntro";
import { cityIntroParts } from "./city-page-text";

const organisation = (index: number, count: number) => ({
  shelterId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}` as ShelterId,
  displayName: `Організація ${index}`,
  count,
});

describe("CityIntro", () => {
  it("links each named organisation to its page by name; the sixth and seventh are only counted", () => {
    const seven = [7, 6, 5, 4, 3, 2, 1].map((count, i) => organisation(i + 1, count));
    render(<CityIntro parts={cityIntroParts("Бровари", seven) ?? []} />);

    const links = screen.getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual(
      seven.slice(0, 5).map((entry) => [entry.displayName, `/prytulky/${entry.shelterId}`]),
    );
    expect(links[0]?.parentElement?.textContent).toBe(
      "Бровари: на Opika 28 тварин від 7 організацій – Організація 1, Організація 2, Організація 3, Організація 4, Організація 5 та ще 2. Оберіть тварину й напишіть напряму – контакти на кожній картці.",
    );
  });
});
