import { describe, expect, it } from "vitest";
import { isCityLocked } from "./city-lock";
import type { ShelterPremises } from "./premises";
import { VERIFICATION_STATUSES } from "./verification/state";

const NOT_RECORDED: ShelterPremises = { kind: "not_recorded" };

describe("isCityLocked", () => {
  it("locks by status once approved, with no premises on file (owner, 2026-12-23)", () => {
    const locked = VERIFICATION_STATUSES.filter((status) =>
      isCityLocked({ verification: { status }, premises: NOT_RECORDED }),
    );
    expect(locked).toEqual(["verified", "paused", "suspended"]);
  });

  it("still locks an open review whose premises are recorded (D4)", () => {
    for (const premises of [{ kind: "foster_homes" }] as const) {
      expect(isCityLocked({ verification: { status: "under_review" }, premises })).toBe(true);
    }
  });
});
