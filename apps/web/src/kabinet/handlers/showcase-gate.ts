import type { AuditedShelterChange } from "@opika/db/repos";

/**
 * Whether a committed shelter write can change who the «Уже вдома» page shows: the page uses the
 * gallery's gate, which reads the verification status (pause included) and early listing.
 */
export const changesShowcaseGate = (changes: readonly AuditedShelterChange[]): boolean =>
  changes.some(
    (change) =>
      change.kind === "verification" ||
      change.kind === "early_listing_allowed" ||
      change.kind === "early_listing_revoked",
  );
