import { describe, expect, it } from "vitest";
import {
  type AnimalListingState,
  AnimalListingStateSchema,
  confirmationAnchorOf,
  DISCOVERABLE_LISTING_KINDS,
  isDiscoverable,
  showcaseAnchorOf,
  showcaseMonthOf,
  waitAnchorOf,
} from "./listing";

const AT = new Date("2026-08-05T00:00:00.000Z");
/** Four months before `AT` - the "has waited a long time" end of the range. */
const LONG_AGO = new Date("2026-04-05T00:00:00.000Z");

const states: readonly AnimalListingState[] = [
  { kind: "draft" },
  { kind: "published", publishedAt: AT, confirmedAt: AT, undoable: null },
  { kind: "reserved", since: AT, publishedAt: LONG_AGO, confirmedAt: LONG_AGO, undoable: null },
  { kind: "adopted", adoptedAt: AT, showcase: { kind: "hidden" } },
  { kind: "withdrawn", withdrawnAt: AT, reason: { code: "deceased", note: null } },
];

describe("isDiscoverable", () => {
  it("publishes exactly published and reserved", () => {
    // A mutant that also published drafts passed the whole suite before this.
    expect(states.filter(isDiscoverable).map((s) => s.kind)).toEqual(["published", "reserved"]);
  });

  it("keeps reserved animals visible, which is a deliberate product choice", () => {
    // A reservation can fall through, and hiding it immediately would empty the
    // feed faster than shelters can refill it.
    expect(
      isDiscoverable({
        kind: "reserved",
        since: AT,
        publishedAt: LONG_AGO,
        confirmedAt: LONG_AGO,
        undoable: null,
      }),
    ).toBe(true);
  });

  it("agrees with the constant the query layer will use", () => {
    for (const state of states) {
      expect(isDiscoverable(state)).toBe(
        (DISCOVERABLE_LISTING_KINDS as readonly string[]).includes(state.kind),
      );
    }
  });

  it("covers every variant the schema defines", () => {
    expect(states).toHaveLength(AnimalListingStateSchema.options.length);
  });
});

describe("waitAnchorOf", () => {
  it("is the publication instant for a published listing", () => {
    expect(
      waitAnchorOf({
        kind: "published",
        publishedAt: LONG_AGO,
        confirmedAt: LONG_AGO,
        undoable: null,
      }),
    ).toEqual(LONG_AGO);
  });

  it("is continuous across published -> reserved", () => {
    // The defect this whole column exists to prevent: an animal that has waited
    // four months and was reserved today must not read as available-since-today.
    const published: AnimalListingState = {
      kind: "published",
      publishedAt: LONG_AGO,
      confirmedAt: LONG_AGO,
      undoable: null,
    };
    const reserved: AnimalListingState = {
      kind: "reserved",
      since: AT,
      publishedAt: LONG_AGO,
      confirmedAt: LONG_AGO,
      undoable: null,
    };

    expect(waitAnchorOf(reserved)).toEqual(waitAnchorOf(published));
  });

  it("never uses the reservation instant", () => {
    // A mutant returning `since` would satisfy "not null for reserved" and be
    // wrong in exactly the way that is invisible until the sort is inspected.
    expect(
      waitAnchorOf({
        kind: "reserved",
        since: AT,
        publishedAt: LONG_AGO,
        confirmedAt: LONG_AGO,
        undoable: null,
      }),
    ).not.toEqual(AT);
  });

  it("is null for every listing kind an adopter cannot see", () => {
    const undiscoverable = states.filter((state) => !isDiscoverable(state));

    expect(undiscoverable).not.toHaveLength(0);
    for (const state of undiscoverable) {
      expect(waitAnchorOf(state), `${state.kind} should have no wait anchor`).toBeNull();
    }
  });

  it("is non-null for exactly the discoverable kinds", () => {
    for (const state of states) {
      expect(waitAnchorOf(state) !== null, state.kind).toBe(isDiscoverable(state));
    }
  });
});

describe("AnimalListingStateSchema", () => {
  it("requires a reason when withdrawing", () => {
    expect(AnimalListingStateSchema.safeParse({ kind: "withdrawn", withdrawnAt: AT }).success).toBe(
      false,
    );
  });

  it("requires a reserved listing to carry its publication instant", () => {
    // Pre-E0 shape. Accepting it would let a row reach persistence with no
    // wait anchor, which the schema cannot then distinguish from a draft.
    expect(AnimalListingStateSchema.safeParse({ kind: "reserved", since: AT }).success).toBe(false);
  });

  it("rejects a withdrawal reason outside the list", () => {
    expect(
      AnimalListingStateSchema.safeParse({ kind: "withdrawn", withdrawnAt: AT, reason: "bored" })
        .success,
    ).toBe(false);
  });
});

describe("confirmationAnchorOf", () => {
  const CONFIRMED = new Date("2026-07-01T00:00:00.000Z");

  it("is the confirmation on the two states an adopter can see", () => {
    expect(
      confirmationAnchorOf({
        kind: "published",
        publishedAt: LONG_AGO,
        confirmedAt: CONFIRMED,
        undoable: null,
      }),
    ).toEqual(CONFIRMED);
    expect(
      confirmationAnchorOf({
        kind: "reserved",
        since: AT,
        publishedAt: LONG_AGO,
        confirmedAt: CONFIRMED,
        undoable: null,
      }),
    ).toEqual(CONFIRMED);
  });

  /** Not `publishedAt` and not `since`: neither says anything about whether the animal is still looking. */
  it("is never the publish or reservation instant", () => {
    const reserved = {
      kind: "reserved",
      since: AT,
      publishedAt: LONG_AGO,
      confirmedAt: CONFIRMED,
      undoable: null,
    } as const;
    expect(confirmationAnchorOf(reserved)).not.toEqual(reserved.since);
    expect(confirmationAnchorOf(reserved)).not.toEqual(reserved.publishedAt);
  });

  it("is null for every state no adopter can see", () => {
    for (const state of states.filter((s) => !isDiscoverable(s))) {
      expect(confirmationAnchorOf(state), state.kind).toBeNull();
    }
    expect(states.filter((s) => !isDiscoverable(s))).toHaveLength(3);
  });
});

/** H2-12: a reason is a code plus an optional note; the pre-H2 bare string no longer parses. */
describe("withdrawal reason", () => {
  it("accepts a code with a note, and a code with none", () => {
    for (const reason of [
      { code: "other", note: "Забрали родичі волонтерки" },
      { code: "transferred", note: null },
    ]) {
      expect(
        AnimalListingStateSchema.safeParse({ kind: "withdrawn", withdrawnAt: AT, reason }).success,
      ).toBe(true);
    }
  });

  it("refuses the pre-H2 bare-string reason, which migration 0007 rewrites", () => {
    expect(
      AnimalListingStateSchema.safeParse({ kind: "withdrawn", withdrawnAt: AT, reason: "deceased" })
        .success,
    ).toBe(false);
  });

  it("refuses an empty note: no note is null, not an empty string", () => {
    expect(
      AnimalListingStateSchema.safeParse({
        kind: "withdrawn",
        withdrawnAt: AT,
        reason: { code: "other", note: "" },
      }).success,
    ).toBe(false);
  });
});

describe("the «Вже вдома» showcase", () => {
  it("anchors only a shown adoption, at its since", () => {
    const shownAdoption: AnimalListingState = {
      kind: "adopted",
      adoptedAt: LONG_AGO,
      showcase: { kind: "shown", since: AT },
    };
    expect(showcaseAnchorOf(shownAdoption)).toEqual(AT);
    // Every fixture state, the adopted one hidden, is off the page.
    expect(states.map(showcaseAnchorOf)).toEqual([null, null, null, null, null]);
  });

  it("names the month on Kyiv's calendar, never UTC's", () => {
    // 22:30 UTC on 30 November is already 1 December in Kyiv (UTC+2 in winter).
    expect(showcaseMonthOf(new Date("2026-11-30T22:30:00.000Z"))).toEqual({
      year: 2026,
      month: 12,
    });
    expect(showcaseMonthOf(new Date("2026-11-30T21:59:59.000Z"))).toEqual({
      year: 2026,
      month: 11,
    });
    expect(showcaseMonthOf(new Date("2026-12-31T22:00:00.000Z"))).toEqual({ year: 2027, month: 1 });
  });
});
