import type { ListedShelterView } from "@opika/contracts";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SheltersIndexScreen } from "./SheltersIndexScreen";
import { CITY_ID, makeShelterPageShelter } from "./test-fixtures";

describe("the shelters list", () => {
  it("a row's plain text keeps the name, the trust line and the count apart", () => {
    const shelter: ListedShelterView = { ...makeShelterPageShelter(), listedAnimalCount: 6 };
    render(
      <SheltersIndexScreen
        kabinetSignedIn={false}
        groups={[
          { cityId: CITY_ID as never, cityName: "Бровари", cityHref: null, shelters: [shelter] },
        ]}
      />,
    );
    const row = screen.getByTestId("shelter-index-row").textContent ?? "";
    expect(row.replace(/\s+/g, " ").trim()).toBe(
      "Лапа допомоги ✓ Перевірений вручну · на Opika з 2023 р. Шукають дім: 6",
    );
  });
});
