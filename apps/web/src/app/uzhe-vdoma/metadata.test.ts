import { describe, expect, it } from "vitest";
import type { ShowcaseListed } from "../../features/showcase/showcase-load";
import { expectOgUrlIsCanonical } from "../../seo/og-url-assert";
import { showcaseMetadataOf } from "./page";

const TITLE = "Уже вдома: тварини, які знайшли родину – Opika";
const DESCRIPTION =
  "Тварини, які були на Opika і вже живуть у своїх родинах: фото, імена, притулки й місяць, коли вони поїхали додому. Кого тут показати, вирішують притулки.";

const listed = (indexable: boolean, page = 1): { kind: "listed"; listed: ShowcaseListed } => ({
  kind: "listed",
  listed: { kind: "listed", indexable, animals: [], cityLabels: [], totalPages: 3, page },
});

describe("/uzhe-vdoma's metadata (owner-approved title and description, 2026-11-30)", () => {
  it("names the page, its description and canonical", () => {
    const metadata = showcaseMetadataOf(listed(true), 1);
    expect(metadata.title).toEqual({ absolute: TITLE });
    expect(metadata.description).toBe(DESCRIPTION);
    expect(metadata.alternates).toEqual({ canonical: "/uzhe-vdoma" });
    expectOgUrlIsCanonical(metadata, "/uzhe-vdoma");
  });

  it("is noindex, follow below five shown animals (the server's `indexable`)", () => {
    expect(showcaseMetadataOf(listed(false), 1).robots).toEqual({ index: false, follow: true });
  });

  it("sets no robots of its own from five on, so it is indexable as the site is", () => {
    expect(showcaseMetadataOf(listed(true), 1).robots).toBeUndefined();
  });

  it("a later page says so in its title, and is its own canonical", () => {
    const metadata = showcaseMetadataOf(listed(true, 2), 2);
    expect(String((metadata.title as { absolute: string }).absolute)).toContain("сторінка 2");
    expect(metadata.alternates).toEqual({ canonical: "/uzhe-vdoma?stor=2" });
  });

  it("a refusal to answer is noindex, nofollow; the 404 adds nothing", () => {
    expect(showcaseMetadataOf({ kind: "rate_limited" }, 1).robots).toEqual({
      index: false,
      follow: false,
    });
    expect(showcaseMetadataOf({ kind: "not_found" }, 1)).toEqual({});
  });
});
