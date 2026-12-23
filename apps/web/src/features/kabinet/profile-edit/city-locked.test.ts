import { describe, expect, it } from "vitest";
import { writeFailureOf } from "../shared/write-result";
import { cityLockedMessage } from "./city-locked";

describe("a locked city (owner, 2026-12-23: by status)", () => {
  it("reads the owner's sentence; the contact link is beside it, not in it", () => {
    expect(cityLockedMessage()).toBe(
      "Місто підтверджено під час перевірки. Щоб змінити його, напишіть мені.",
    );
  });

  it("CITY_LOCKED maps to its own failure, not a generic one", () => {
    expect(writeFailureOf(Object.assign(new Error("x"), { code: "CITY_LOCKED" }))).toEqual({
      kind: "city_locked",
    });
  });
});
