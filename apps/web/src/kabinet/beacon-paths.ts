/**
 * The queue decisions a closing tab may still send (owner, 2026-12-22). `navigator.sendBeacon` can
 * send a string only as `text/plain`, which oRPC reads as text rather than its JSON envelope, so
 * the route relabels that one content type as JSON for these paths alone. Each takes the decision's
 * idempotency key, so a beacon after a timer's send writes nothing twice. No other path changes:
 * the Origin check, the session cookie and the limits run before the relabel as for any call.
 */
export const KABINET_BEACON_PROCEDURES = [
  "registry/applications/accept",
  "registry/applications/acceptAndVerify",
  "registry/donation/approve",
] as const;

export type KabinetBeaconProcedure = (typeof KABINET_BEACON_PROCEDURES)[number];

export const kabinetBeaconPath = (procedure: KabinetBeaconProcedure): string =>
  `/api/kabinet/${procedure}`;

/** The oRPC RPC envelope for an input with no dates or other non-JSON values. */
export const kabinetBeaconBody = (input: Record<string, unknown>): string =>
  JSON.stringify({ json: input });
