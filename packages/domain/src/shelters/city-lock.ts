import type { ShelterPremises } from "./premises";
import type { VerificationStatus } from "./verification/state";

/** The statuses that come from approval, so the city was confirmed then (`hasBeenVerified`). */
const CONFIRMED_CITY_STATUSES: readonly VerificationStatus[] = ["verified", "paused", "suspended"];

/**
 * Whether only the operator may move the shelter's own city: once approved, by status (owner,
 * 2026-12-23: a one-click verify records no premises, so they can't be what locks it), and
 * before that once the operator has recorded premises of either kind (D4, 2026-11-24). An
 * animal's own foster city is never locked by this.
 */
export const isCityLocked = (shelter: {
  verification: { status: VerificationStatus };
  premises: ShelterPremises;
}): boolean =>
  CONFIRMED_CITY_STATUSES.includes(shelter.verification.status) ||
  shelter.premises.kind !== "not_recorded";
