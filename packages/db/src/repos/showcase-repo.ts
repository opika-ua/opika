import {
  type AnimalId,
  type AnimalListingState,
  type AnimalPhoto,
  type AnimalSpecies,
  type CityId,
  clampGalleryPage,
  galleryPageCount,
  maxNavigablePage,
  type PublicListingLabel,
  publicListingBasisOfColumns,
  type ShelterId,
  type VerificationStatus,
} from "@opika/domain";
import { and, asc, eq, isNotNull, type SQL, sql } from "drizzle-orm";
import type { Database } from "../client";
import { animals } from "../schema/animals";
import { cities } from "../schema/cities";
import { shelters } from "../schema/shelters";
import { type CardCity, cardCityColumns, cardCityIdSql, toCardCity } from "./card-places";
import { listedShelterCondition } from "./feed-predicate";

/** One card of the «Уже вдома» page: the listing stays here, the handler sends the month and the link. */
export type ShowcaseRow = {
  readonly id: AnimalId;
  readonly name: string;
  readonly species: AnimalSpecies;
  readonly primaryPhoto: AnimalPhoto;
  readonly listing: Extract<AnimalListingState, { kind: "adopted" }>;
  /** Whether the card was ever public: the animal's own «Уже вдома» page needs it. */
  readonly everServedAt: Date | null;
  readonly shelter: {
    readonly id: ShelterId;
    readonly displayName: string;
    /** As on the gallery card: an early-listed shelter is labelled wherever it shows. */
    readonly verification: PublicListingLabel;
  };
  readonly cityId: CityId;
  readonly city: CardCity | null;
};

export type ShowcasePage = {
  readonly rows: readonly ShowcaseRow[];
  /** Every shown animal, not just this page: what `indexable` is measured against. */
  readonly totalShown: number;
  readonly totalPages: number;
  readonly page: number;
};

/**
 * Shown, adopted, with a photo, and the shelter passes the gallery's own gate
 * (`listedShelterCondition`, "any_listed"), so the page names exactly the
 * shelters an adopter sees in the gallery (owner, 2026-11-30).
 */
function showcasePredicate(now: Date): SQL | undefined {
  return and(
    isNotNull(animals.showcaseSince),
    eq(animals.listingKind, "adopted"),
    sql`jsonb_array_length(${animals.photos}) > 0`,
    sql`${animals.shelterId} IN (
          SELECT ${shelters.id} FROM ${shelters}
          WHERE ${listedShelterCondition(now)}
        )`,
  );
}

export function showcaseRepo(db: Database) {
  /** Numbered pages, never a keyset cursor: a cursor would carry `showcase_since`, the exact date. */
  const fetchPage = (where: SQL | undefined, page: number, pageSize: number) =>
    db
      .select({
        id: animals.id,
        name: animals.name,
        species: animals.species,
        photos: animals.photos,
        listing: animals.listing,
        everServedAt: animals.everServedAt,
        shelterId: shelters.id,
        shelterName: shelters.displayName,
        shelterStatus: shelters.verificationStatus,
        shelterEarlyListingSince: shelters.earlyListingSince,
        cityId: cardCityIdSql,
        city: cardCityColumns,
        total: sql<number>`count(*) OVER()`.mapWith(Number),
      })
      .from(animals)
      .innerJoin(shelters, eq(shelters.id, animals.shelterId))
      .leftJoin(cities, sql`${cities.id} = ${cardCityIdSql}`)
      .where(where)
      // NULLS LAST as in `animals_showcase_idx`, so the index gives the order with no Sort.
      .orderBy(sql`${animals.showcaseSince} DESC NULLS LAST`, asc(animals.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

  return {
    /**
     * One page, the shelter and city JOINed in the same statement. `COUNT(*) OVER()` carries the
     * total on the common path; only an empty page (nothing shown, or past the end) costs a count.
     */
    async list(opts: { page: number; pageSize: number; now: Date }): Promise<ShowcasePage> {
      const where = showcasePredicate(opts.now);
      const requested = Math.min(Math.max(opts.page, 1), maxNavigablePage(opts.pageSize));
      let rows = await fetchPage(where, requested, opts.pageSize);
      let page = requested;
      let totalShown = rows[0]?.total;
      if (totalShown === undefined) {
        const counted = await db
          .select({ total: sql<number>`count(*)`.mapWith(Number) })
          .from(animals)
          .where(where);
        totalShown = counted[0]?.total ?? 0;
        page = clampGalleryPage(requested, galleryPageCount(totalShown, opts.pageSize));
        if (totalShown > 0 && page !== requested)
          rows = await fetchPage(where, page, opts.pageSize);
      }
      return {
        rows: rows.flatMap((row) => {
          const [photo] = row.photos;
          const basis = publicListingBasisOfColumns(
            row.shelterStatus as VerificationStatus,
            row.shelterEarlyListingSince,
            opts.now,
          );
          const label = basis === "not_listed" ? null : basis;
          // The predicate guarantees all four; a row without one is skipped, never sent half-built.
          if (
            photo === undefined ||
            row.listing.kind !== "adopted" ||
            row.cityId === null ||
            label === null
          )
            return [];
          return [
            {
              id: row.id,
              name: row.name,
              species: row.species,
              primaryPhoto: photo,
              listing: row.listing,
              everServedAt: row.everServedAt,
              shelter: { id: row.shelterId, displayName: row.shelterName, verification: label },
              cityId: row.cityId as CityId,
              city: row.city ? toCardCity(row.city) : null,
            },
          ];
        }),
        totalShown,
        totalPages: galleryPageCount(totalShown, opts.pageSize),
        page,
      };
    },
  };
}
