import { AnimalPhotoSchema } from "@opika/domain";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { MIN_INDEXED_SHOWCASE_ANIMALS } from "./constants";
import { KabinetListingEventInputSchema } from "./kabinet/procedures";
import { ShowcaseListOutputSchema } from "./procedures/showcase";
import { ShowcaseCardViewSchema } from "./views/showcase";

/** The «Уже вдома» contract (owner, 2026-11-30). */

/** Every key a schema can emit, nested objects and arrays walked, with the path to it. */
const keysOf = (schema: z.ZodType, path = ""): string[] => {
  if (schema instanceof z.ZodObject) {
    // The photo is the domain's own stored shape, pinned by identity below.
    return Object.entries(schema.shape).flatMap(([key, child]) => [
      `${path}${key}`,
      ...(child === AnimalPhotoSchema ? [] : keysOf(child as z.ZodType, `${path}${key}.`)),
    ]);
  }
  if (schema instanceof z.ZodNullable || schema instanceof z.ZodOptional) {
    return keysOf(schema.unwrap() as z.ZodType, path);
  }
  return [];
};

const hasDate = (schema: z.ZodType): boolean => {
  if (schema instanceof z.ZodDate) return true;
  if (schema instanceof z.ZodObject) {
    return Object.values(schema.shape).some((child) => hasDate(child as z.ZodType));
  }
  if (schema instanceof z.ZodNullable || schema instanceof z.ZodOptional) {
    return hasDate(schema.unwrap() as z.ZodType);
  }
  if (schema instanceof z.ZodArray) return hasDate(schema.element as z.ZodType);
  return false;
};

describe("ShowcaseCardView", () => {
  it("carries exactly the agreed fields: nothing about the adopter, the month and not the date", () => {
    expect(keysOf(ShowcaseCardViewSchema).sort()).toEqual(
      [
        "adoptedMonth",
        "adoptedMonth.month",
        "adoptedMonth.year",
        "cityId",
        "id",
        "link",
        "name",
        "primaryPhoto",
        "shelter",
        "shelter.displayName",
        "shelter.id",
        "shelter.verification",
        "species",
      ].sort(),
    );
    expect(ShowcaseCardViewSchema.shape.primaryPhoto).toBe(AnimalPhotoSchema);
    expect(hasDate(ShowcaseCardViewSchema)).toBe(false);
  });

  it("refuses a day inside the month", () => {
    const card = {
      id: "a0000000-0000-4000-8000-000000000001",
      name: "Бім",
      species: "dog",
      primaryPhoto: { storageKey: "animals/x/y", width: 800, height: 1000, alt: null },
      shelter: {
        id: "51000000-0000-4000-8000-000000000001",
        displayName: "Притулок",
        verification: "verified",
      },
      cityId: "c0000000-0000-4000-8000-000000000001",
      adoptedMonth: { year: 2026, month: 11 },
      link: { kind: "animal" },
    };
    expect(ShowcaseCardViewSchema.safeParse(card).success).toBe(true);
    expect(
      ShowcaseCardViewSchema.safeParse({ ...card, adoptedMonth: { year: 2026, month: 11, day: 3 } })
        .success,
    ).toBe(false);
  });

  it("has no date anywhere in the page's output", () => {
    for (const option of ShowcaseListOutputSchema.options) expect(hasDate(option)).toBe(false);
  });

  it("is indexable from five shown animals", () => {
    expect(MIN_INDEXED_SHOWCASE_ANIMALS).toBe(5);
  });
});

describe("the kabinet's showcase moves", () => {
  const parse = (event: unknown) => KabinetListingEventInputSchema.safeParse(event);

  it("accepts an adopt without showcase for one release (a tab from before the field)", () => {
    // TODO(2026-11-30): required in the next release; this case then flips to refused.
    const old = parse({ type: "adopt" });
    expect(old.success && old.data).toEqual({ type: "adopt" });
    expect(parse({ type: "adopt", showcase: "hidden" }).success).toBe(true);
    expect(parse({ type: "adopt", showcase: "maybe" }).success).toBe(false);
  });

  it("requires set_showcase's choice", () => {
    expect(parse({ type: "set_showcase", showcase: "hidden" }).success).toBe(true);
    expect(parse({ type: "set_showcase" }).success).toBe(false);
    expect(parse({ type: "set_showcase", showcase: "shown", at: "2026-11-30" }).success).toBe(
      false,
    );
  });
});
