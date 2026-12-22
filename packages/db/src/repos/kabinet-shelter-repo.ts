import {
  DISCOVERABLE_LISTING_KINDS,
  type DonationLink,
  EARLY_LISTING_STATUSES,
  historyEntryAt,
  type LocalizedText,
  type OrganisationKind,
  type PendingDonation,
  type PublicLocation,
  type RecordedPremises,
  type Shelter,
  type ShelterContact,
  type ShelterHistoryEntry,
  ShelterHistoryEntrySchema,
  type ShelterId,
  type ShelterLegalEntity,
  type ShelterLogo,
  type ShelterVerification,
} from "@opika/domain";
import { and, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { Database } from "../client";
import { animals } from "../schema/animals";
import { shelterHistory } from "../schema/shelter-history";
import { shelters } from "../schema/shelters";
import { historyRowSelect } from "./history-sql";
import { optionalTextToColumns, premisesColumns, shelterToRow } from "./mappers";

/**
 * One audited change to a shelter, as a union rather than an arbitrary column
 * patch: each variant is exactly the columns its history entry describes, so
 * an audited write can't quietly change something its entry doesn't record.
 */
export type AuditedShelterChange =
  | { kind: "contact"; contact: ShelterContact }
  | { kind: "pending_donation"; pendingDonation: PendingDonation | null }
  /**
   * Any verification change. The stored early-listing permission survives it only when the shelter
   * stays inside pending/under_review (`start_review`, an evidence add); approve, reject and
   * resubmit clear it, decided in the statement itself (`keepsEarlyListing`).
   */
  | { kind: "verification"; verification: ShelterVerification }
  /** The operator allowed listing before verification; `since` is the write's own `now`. */
  | { kind: "early_listing_allowed"; since: Date }
  | { kind: "early_listing_revoked" }
  | { kind: "description"; description: LocalizedText | null }
  /** Set or changed by the shelter, never cleared; recorded as `organisation_kind_changed`. */
  | { kind: "organisation_kind"; organisationKind: OrganisationKind }
  | { kind: "legal_entity"; legalEntity: ShelterLegalEntity }
  /** The shelter's own logo, set or cleared (pet card PR 3b). */
  | { kind: "logo"; logo: ShelterLogo | null }
  /**
   * The premises recorded or changed (S4): an address, or foster homes with none. The public
   * location is recomputed by the caller (`premisesPublicLocationOf`) and travels with them, so
   * the fuzzed pin can't describe an address the row no longer holds.
   */
  | { kind: "premises"; premises: RecordedPremises; publicLocation: PublicLocation }
  /** The operator approved the proposed link: it goes live and the proposal clears (N20). */
  | { kind: "donation_approved"; donation: DonationLink }
  /**
   * The live link and the proposal set together: removal clears both, a suspension takes the live
   * link away (and may park it as the proposal). One change, so the two columns never disagree.
   */
  | {
      kind: "donation_state";
      donation: DonationLink | null;
      pendingDonation: PendingDonation | null;
    }
  /**
   * The shelter moved its base city itself (§4), recorded as `city_changed`. The address on file,
   * if any, is the operator's and stays; the public location becomes the new city's.
   */
  | { kind: "city"; publicLocation: PublicLocation }
  /** A rename, by the operator (R-UI 4) or the shelter itself (D4); recorded as `display_name_changed`. */
  | { kind: "display_name"; displayName: string }
  /** The operator turned the weekly reminder email off (a timestamp) or back on (null). */
  | { kind: "freshness_reminder"; offAt: Date | null };

export type AuditedWriteResult = { kind: "ok" } | { kind: "conflict" };

/** A history line read by id: its entry, or `unreadable` when the stored entry fails the schema. */
export type HistoryLineRead =
  | { kind: "line"; shelterId: ShelterId; entry: ShelterHistoryEntry }
  | { kind: "unreadable"; shelterId: ShelterId };

type WriteCte = Parameters<Database["with"]>[number];

function columnsOf(change: AuditedShelterChange) {
  switch (change.kind) {
    case "contact":
      return { contact: change.contact };
    case "pending_donation":
      return { pendingDonation: change.pendingDonation };
    case "verification":
      return {
        verification: change.verification,
        verificationStatus: change.verification.status,
        // The single invariant: a permission never survives a status change, except a move that
        // stays in the open statuses. The old status is the row's own, read inside the UPDATE.
        earlyListingSince: (EARLY_LISTING_STATUSES as readonly string[]).includes(
          change.verification.status,
        )
          ? sql`CASE WHEN ${inArray(shelters.verificationStatus, [...EARLY_LISTING_STATUSES])} THEN ${shelters.earlyListingSince} ELSE NULL END`
          : null,
      };
    case "early_listing_allowed":
      return { earlyListingSince: change.since };
    case "early_listing_revoked":
      return { earlyListingSince: null };
    case "description": {
      const columns = optionalTextToColumns(change.description);
      return {
        descriptionUk: columns.uk,
        descriptionEnText: columns.enText,
        descriptionEnProvenance: columns.enProvenance,
      };
    }
    case "organisation_kind":
      return { organisationKind: change.organisationKind };
    case "legal_entity":
      return { legalEntity: change.legalEntity };
    case "logo":
      return { logo: change.logo };
    case "premises":
      return {
        ...premisesColumns(change.premises),
        publicLocation: change.publicLocation,
        cityId: change.publicLocation.cityId,
      };
    case "donation_approved":
      return { donation: change.donation, pendingDonation: null };
    case "donation_state":
      return { donation: change.donation, pendingDonation: change.pendingDonation };
    case "city":
      return { publicLocation: change.publicLocation, cityId: change.publicLocation.cityId };
    case "display_name":
      return { displayName: change.displayName };
    case "freshness_reminder":
      return { freshnessReminderOffAt: change.offAt };
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled variant; unreachable at runtime */
    default: {
      const unreachable: never = change;
      return unreachable;
    }
  }
}

/**
 * The kabinet's audited shelter writes (proposal §3).
 *
 * Every write is **one statement**: `WITH upd AS (UPDATE shelters … WHERE
 * version = $read RETURNING id) INSERT INTO shelter_history … SELECT … FROM
 * upd`. Production's neon-http driver has no transactions, `db.batch` is
 * atomic but not conditional (a lost race would still insert a history row
 * for a change that never happened), and it doesn't exist on postgres-js. One
 * statement is atomic *and* conditional on both drivers: zero rows updated
 * means zero rows of history, and the caller gets `conflict`.
 *
 * The guard is `version`, bumped by every write here, so the history entry's
 * `previous` is always the value the write actually replaced. The result is
 * read through Drizzle's own `returning()`, not raw `execute()`, whose shape
 * differs between the two drivers (standing constraints, R1).
 */
export function kabinetShelterRepo(db: Database) {
  const repo = {
    async applyAudited(input: {
      shelterId: ShelterId;
      expectedVersion: number;
      change: AuditedShelterChange;
      entry: ShelterHistoryEntry;
      historyId: string;
      now: Date;
    }): Promise<AuditedWriteResult> {
      return repo.applyAuditedMany({
        shelterId: input.shelterId,
        expectedVersion: input.expectedVersion,
        changes: [input.change],
        entries: [{ id: input.historyId, entry: input.entry }],
        now: input.now,
      });
    },

    /**
     * Several audited changes as one write: one version bump, one history
     * row per entry (an operator's profile edit that touches contact and
     * description is two facts, recorded as two lines). Still one statement,
     * so either every column and every entry lands or none does.
     *
     * An address or city change also moves every animal still at the shelter
     * (`public_location IS NULL`) to the new city, in the same statement:
     * their `city_id` mirrors the shelter's (CLAUDE.md, "`city_id` on
     * animals"), and a second statement could fail after the first. A
     * data-modifying CTE runs to completion whether or not the outer query
     * reads it. Fostered animals keep their own city.
     */
    async applyAuditedMany(input: {
      shelterId: ShelterId;
      expectedVersion: number;
      changes: readonly AuditedShelterChange[];
      entries: readonly { id: string; entry: ShelterHistoryEntry }[];
      now: Date;
      /** Defense in depth beside the version, as the queue's own decisions keep: `application`. */
      whileStatus?: ShelterVerification["status"];
    }): Promise<AuditedWriteResult> {
      if (input.entries.length === 0) throw new Error("An audited write needs at least one entry");
      const columns = Object.assign({}, ...input.changes.map(columnsOf));
      const upd = db.$with("upd").as(
        db
          .update(shelters)
          .set({
            ...columns,
            version: sql`${shelters.version} + 1`,
            lastUpdatedAt: input.now,
          })
          .where(
            and(
              eq(shelters.id, input.shelterId),
              eq(shelters.version, input.expectedVersion),
              input.whileStatus === undefined
                ? undefined
                : eq(shelters.verificationStatus, input.whileStatus),
            ),
          )
          .returning({ id: shelters.id }),
      );
      // An address move and a city move both carry the animals that follow the shelter's city.
      const moved = input.changes.find(
        (change) => change.kind === "premises" || change.kind === "city",
      );
      // S8-F5, hook 2: entering `verified` (approve, resume, reinstate - the
      // only three events `transition()` can produce this status for) can
      // make animals visible that a publish never stamped, because they
      // were published while this shelter was pending, paused or suspended.
      // Every one of that shelter's currently-discoverable, not-yet-stamped
      // animals gets it in the same statement as the shelter's own write.
      // Allowing an early listing also makes cards public, so it stamps the same way.
      const becomesVerified = input.changes.some(
        (change) =>
          change.kind === "early_listing_allowed" ||
          (change.kind === "verification" && change.verification.status === "verified"),
      );
      const extraWrites: WriteCte[] = [];
      // Tier 1 review finding 5 (PR #196): an address move and a verification
      // change used to be two separate sibling CTEs, each its own UPDATE of
      // `animals`. When a single audited write carries both (a profile edit
      // and an approval in one call) and they target the same row - any
      // animal at the shelter's own premises, not fostered - Postgres's
      // documented behaviour for two data-modifying WITH statements racing
      // the same row is "the results are unspecified": observed empirically
      // as `city_id` silently not moving while `everServedAt` still got set.
      // Merged into one UPDATE so a row is written at most once; each
      // column's own eligibility is re-checked independently with CASE, so a
      // row that qualifies for only one of the two still gets exactly that
      // one column touched.
      if (moved !== undefined || becomesVerified) {
        const movedCondition = moved !== undefined ? isNull(animals.publicLocation) : undefined;
        const servedCondition = becomesVerified
          ? and(
              inArray(animals.listingKind, [...DISCOVERABLE_LISTING_KINDS]),
              isNull(animals.everServedAt),
            )
          : undefined;
        const rowFilter =
          movedCondition !== undefined && servedCondition !== undefined
            ? or(movedCondition, servedCondition)
            : (movedCondition ?? servedCondition);
        if (rowFilter === undefined) {
          throw new Error("Unreachable: at least one of moved/becomesVerified is set");
        }
        extraWrites.push(
          db.$with("visibility").as(
            db
              .update(animals)
              .set({
                ...(moved === undefined
                  ? {}
                  : {
                      cityId: sql`CASE WHEN ${isNull(animals.publicLocation)} THEN ${moved.publicLocation.cityId} ELSE ${animals.cityId} END`,
                    }),
                ...(becomesVerified
                  ? {
                      everServedAt: sql`CASE WHEN ${inArray(animals.listingKind, [...DISCOVERABLE_LISTING_KINDS])} THEN COALESCE(${animals.everServedAt}, ${input.now.toISOString()}::timestamptz) ELSE ${animals.everServedAt} END`,
                    }
                  : {}),
              })
              .where(and(sql`${animals.shelterId} IN (SELECT "id" FROM "upd")`, rowFilter))
              .returning({ id: animals.id }),
          ),
        );
      }
      const withs = [upd, ...extraWrites];
      // One SELECT per entry, each reading `upd`: no update, no history.
      const rows = sql.join(
        input.entries.map(
          (row) => sql`SELECT ${historyRowSelect(row, sql`"upd"."id"`)} FROM "upd"`,
        ),
        sql` UNION ALL `,
      );
      const inserted = await db
        .with(...withs)
        .insert(shelterHistory)
        .select(rows)
        .returning({ id: shelterHistory.id });
      return inserted.length === input.entries.length ? { kind: "ok" } : { kind: "conflict" };
    },

    /**
     * A new shelter and its `shelter_created` entry, as one statement: a
     * shelter never exists without the line saying who brought it in.
     */
    async createWithHistory(shelter: Shelter, history: { id: string; entry: ShelterHistoryEntry }) {
      const created = db
        .$with("created")
        .as(db.insert(shelters).values(shelterToRow(shelter)).returning({ id: shelters.id }));
      await db
        .with(created)
        .insert(shelterHistory)
        .select(sql`SELECT ${historyRowSelect(history, sql`"created"."id"`)} FROM "created"`);
    },

    /** A history line for something that changes no shelter column (an admin invited or reminded). */
    async appendHistory(input: { id: string; shelterId: ShelterId; entry: ShelterHistoryEntry }) {
      await db.insert(shelterHistory).values({
        id: input.id,
        shelterId: input.shelterId,
        kind: input.entry.kind,
        at: historyEntryAt(input.entry),
        entry: input.entry,
      });
    },

    /**
     * A history line by id with its shelter, or null if none has that id. A queue decision's
     * idempotency key is the id of the line that records it, so a key here means it landed. The
     * entry is parsed (after the column's legacy fix-up): one that fails the schema is
     * `unreadable`, never a line a caller could take for a landed decision.
     */
    async historyLine(id: string): Promise<HistoryLineRead | null> {
      const [row] = await db
        .select({ shelterId: shelterHistory.shelterId, entry: shelterHistory.entry })
        .from(shelterHistory)
        .where(eq(shelterHistory.id, id))
        .limit(1);
      if (row === undefined) return null;
      const parsed = ShelterHistoryEntrySchema.safeParse(row.entry);
      return parsed.success
        ? { kind: "line", shelterId: row.shelterId, entry: parsed.data }
        : { kind: "unreadable", shelterId: row.shelterId };
    },

    /** How many periods the operator has allowed so far, for the two-period limit. */
    async earlyListingPeriodsUsed(shelterId: ShelterId): Promise<number> {
      const rows = await db
        .select({ n: sql<number>`count(*)`.mapWith(Number) })
        .from(shelterHistory)
        .where(
          and(
            eq(shelterHistory.shelterId, shelterId),
            eq(shelterHistory.kind, "early_listing_allowed"),
          ),
        );
      return rows[0]?.n ?? 0;
    },

    /**
     * One page of a shelter's history, newest first, keyset on `(at DESC, id
     * DESC)` (never OFFSET). Reads only: RS-Q1 keeps the shelter's history
     * read side-effect-free.
     */
    async historyPage(input: {
      shelterId: ShelterId;
      after: { at: Date; id: string } | null;
      limit: number;
    }): Promise<{ items: ShelterHistoryEntry[]; next: { at: Date; id: string } | null }> {
      const conditions = [eq(shelterHistory.shelterId, input.shelterId)];
      if (input.after !== null) {
        const keyset = or(
          lt(shelterHistory.at, input.after.at),
          and(eq(shelterHistory.at, input.after.at), lt(shelterHistory.id, input.after.id)),
        );
        if (keyset) conditions.push(keyset);
      }
      const rows = await db
        .select({ id: shelterHistory.id, at: shelterHistory.at, entry: shelterHistory.entry })
        .from(shelterHistory)
        .where(and(...conditions))
        .orderBy(desc(shelterHistory.at), desc(shelterHistory.id))
        .limit(input.limit + 1);
      const page = rows.slice(0, input.limit);
      const last = page.at(-1);
      return {
        items: page.map((row) => row.entry),
        next: rows.length > input.limit && last ? { at: last.at, id: last.id } : null,
      };
    },

    /** The history, newest first, for tests now and `registry.history.list` later. */
    async historyOf(shelterId: ShelterId): Promise<ShelterHistoryEntry[]> {
      const rows = await db
        .select({ entry: shelterHistory.entry })
        .from(shelterHistory)
        .where(eq(shelterHistory.shelterId, shelterId))
        .orderBy(sql`${shelterHistory.at} DESC, ${shelterHistory.id} DESC`);
      return rows.map((row) => row.entry);
    },
  };
  return repo;
}
