import { type apiErrors, type RegistryShelterView, UNKNOWN_CITY_MESSAGE } from "@opika/contracts";
import { type AuditedShelterChange, cityRepo, kabinetShelterRepo } from "@opika/db/repos";
import {
  addEvidence,
  allowEarlyListing,
  approvalGaps,
  type CityId,
  DEFAULT_VERIFICATION_POLICY,
  type DonationRemovalCode,
  donationOnSuspension,
  donationUrlProblemOf,
  type EvidenceGap,
  type EvidenceInputResult,
  type EvidenceItemInput,
  type ExactAddress,
  earlyListingOf,
  holderNameOf,
  isDecidedInQueue,
  keepsEarlyListing,
  type LocalizedText,
  type LocationPrivacyPolicy,
  lapsedAtOf,
  legalEntityEditRefusalOf,
  MAX_EVIDENCE_ITEMS,
  type ModeratorId,
  type OngoingWorkMonthsCheck,
  ongoingWorkRefusalOf,
  premisesEditRefusalOf,
  premisesPublicLocationOf,
  type RecordedPremises,
  type RejectionCode,
  revokeEarlyListing,
  type Shelter,
  type ShelterActor,
  type ShelterContact,
  type ShelterHistoryEntry,
  type ShelterId,
  type ShelterLegalEntity,
  type SuspensionCode,
  toVerificationEvidence,
  transition,
  type VerificationEvent,
  type VerificationEvidence,
} from "@opika/domain";
import { ORPCError, type ORPCErrorConstructorMap } from "@orpc/server";
import { handOver } from "../notify/hand-over";
import { withEvidenceOnFile } from "./evidence-on-file";
import { loadShelterOr404, type RegistryDeps, registryShelterView } from "./registry-reads";
import { changesShowcaseGate } from "./showcase-gate";
import { optionalTextAfterEdit } from "./text-after-edit";

type E<K extends keyof typeof apiErrors> = ORPCErrorConstructorMap<
  Pick<typeof apiErrors, K | "NOT_FOUND">
>;

const moderatorActor = (moderatorId: ModeratorId): ShelterActor => ({
  kind: "moderator",
  moderatorId,
});

/** Structural equality for the snapshot values history records (no Dates inside these). */
export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

type Planned = {
  changes: AuditedShelterChange[];
  entries: ShelterHistoryEntry[];
};

/** Exported for the hand-over test: a lost compare-and-set must hand nothing over. */
export async function writePlanned(
  deps: RegistryDeps,
  shelter: Shelter,
  plan: Planned,
  /** A decision's idempotency key, stored as its recording line's id (`DecisionKeySchema`). */
  firstLineId?: string,
): Promise<"ok" | "conflict" | "no_change"> {
  if (plan.entries.length === 0) return "no_change";
  const lines = plan.entries.map((entry, index) => ({
    id: index === 0 && firstLineId !== undefined ? firstLineId : deps.newId(),
    entry,
  }));
  const result = await kabinetShelterRepo(deps.db).applyAuditedMany({
    shelterId: shelter.id,
    expectedVersion: shelter.version,
    changes: plan.changes,
    entries: lines,
    now: deps.now,
  });
  // A lost race recorded no history, so there is nothing to tell anyone.
  if (result.kind === "ok") {
    handOver(deps.notify, shelter, lines);
    if (changesShowcaseGate(plan.changes)) deps.showcaseChanged?.();
  }
  return result.kind;
}

/**
 * An edit of a form the operator read (S4): it sends the version it read,
 * and anything newer is CONFLICT, the same rule the shelter's own forms
 * follow. Checked before planning, so every entry's `previous` is the value
 * the write replaced. A form that changes nothing writes nothing.
 */
async function editFromForm(
  deps: RegistryDeps,
  shelterId: ShelterId,
  expectedVersion: number,
  plan: (shelter: Shelter) => Planned,
  errors: E<"CONFLICT">,
  idempotency?: { key: string; decision: QueueDecision },
): Promise<RegistryShelterView> {
  const view = async () =>
    registryShelterView(deps, await loadShelterOr404(deps, shelterId, errors));
  // Every write bumps the version, so a decision that landed earlier under this key (the timer,
  // then the tab-close beacon, or the two racing) shows as a stale form or a lost write: checked
  // there, before either is answered CONFLICT.
  const conflictUnlessLanded = async () => {
    if (
      idempotency !== undefined &&
      (await keyLanded(deps, shelterId, idempotency.key, idempotency.decision, errors))
    ) {
      return view();
    }
    throw errors.CONFLICT();
  };
  const shelter = await loadShelterOr404(deps, shelterId, errors);
  if (shelter.version !== expectedVersion) return conflictUnlessLanded();
  const written = await writePlanned(deps, shelter, plan(shelter), idempotency?.key);
  if (written === "conflict") return conflictUnlessLanded();
  return view();
}

/** The queue decisions that take an idempotency key, each stored as the id of its own line. */
export type QueueDecision = "accept" | "accept_and_verify" | "donation_approve";

/** The line that records each decision, the one whose id is the decision's key. */
export function recordsDecision(decision: QueueDecision, entry: ShelterHistoryEntry): boolean {
  switch (decision) {
    case "accept":
      return entry.kind === "verification" && entry.event.type === "accept_application";
    case "accept_and_verify":
      return entry.kind === "verification" && entry.event.type === "approve";
    case "donation_approve":
      return entry.kind === "donation_decided" && entry.decision === "approved";
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled decision; unreachable at runtime */
    default: {
      const unreachable: never = decision;
      return unreachable;
    }
  }
}

/**
 * Whether this decision already landed under its key: the key is the id of this shelter's line
 * recording this decision. A key on another shelter's line, on a line recording another
 * decision, or on a line whose entry can't be read, is never a landing: answered CONFLICT.
 */
export async function keyLanded(
  deps: Pick<RegistryDeps, "db">,
  shelterId: ShelterId,
  key: string,
  decision: QueueDecision,
  errors: E<"CONFLICT">,
): Promise<boolean> {
  const line = await kabinetShelterRepo(deps.db).historyLine(key);
  if (line === null) return false;
  if (
    line.kind === "unreadable" ||
    line.shelterId !== shelterId ||
    !recordsDecision(decision, line.entry)
  ) {
    throw errors.CONFLICT();
  }
  return true;
}

const MAX_ATTEMPTS = 3;

/**
 * A single tap with no version in its input (a verification move). A lost race re-reads and re-plans on what's there now, so a
 * move that became illegal in the meantime is refused, never applied to a
 * state the operator didn't see. Bounded, like the shelter side's.
 */
async function tapWithRetry(
  deps: RegistryDeps,
  shelterId: ShelterId,
  plan: (shelter: Shelter) => Planned | Promise<Planned>,
  errors: E<never>,
): Promise<RegistryShelterView> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const shelter = await loadShelterOr404(deps, shelterId, errors);
    if ((await writePlanned(deps, shelter, await plan(shelter))) !== "conflict") {
      return registryShelterView(deps, await loadShelterOr404(deps, shelterId, errors));
    }
  }
  throw new Error(`Shelter ${shelterId}: lost ${MAX_ATTEMPTS} races in a row`);
}

// ─── shelters.updateVerifiedData / updateProfile ────────────────────────────

/**
 * The locked fields, one per call (S4). A premises change recomputes the public location with the
 * configured key (`premisesPublicLocationOf`: an address through `publicLocationOf`, foster homes as
 * the city alone) and moves it with them. Foster homes need an initiative (D3); leaving the
 * initiative form while in foster homes is `PREMISES_NEEDS_ADDRESS` (D5).
 */
export async function registryUpdateVerifiedData(
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  policy: LocationPrivacyPolicy,
  input: {
    shelterId: ShelterId;
    expectedVersion: number;
    change:
      | { field: "legal_entity"; next: ShelterLegalEntity }
      | {
          field: "premises";
          next:
            | { kind: "address"; address: Omit<ExactAddress, "coordinates"> }
            | { kind: "foster_homes" };
        };
  },
  errors: E<"CONFLICT" | "PREMISES_NEEDS_ADDRESS">,
): Promise<RegistryShelterView> {
  const { change } = input;
  if (
    change.field === "premises" &&
    change.next.kind === "address" &&
    (await cityRepo(deps.db).findCurrentById(change.next.address.cityId as CityId)) === null
  ) {
    // As on create (RG-T5): a client fault, answered 400, never the FK's 500.
    throw new ORPCError("BAD_REQUEST", { status: 400, message: UNKNOWN_CITY_MESSAGE });
  }
  return editFromForm(
    deps,
    input.shelterId,
    input.expectedVersion,
    (shelter): Planned => {
      if (change.field === "legal_entity") {
        if (same(shelter.legalEntity, change.next)) return { changes: [], entries: [] };
        if (legalEntityEditRefusalOf(shelter.premises, change.next) !== null) {
          throw errors.PREMISES_NEEDS_ADDRESS();
        }
        return {
          changes: [{ kind: "legal_entity", legalEntity: change.next }],
          entries: [
            {
              kind: "verified_data_changed",
              at: deps.now,
              moderatorId,
              change: { field: "legal_entity", previous: shelter.legalEntity, next: change.next },
            },
          ],
        };
      }
      // Never a point (P0-6): a stored one is nulled by this save.
      const next: RecordedPremises =
        change.next.kind === "address"
          ? { kind: "address", address: { ...change.next.address, coordinates: null } }
          : { kind: "foster_homes" };
      if (premisesEditRefusalOf(shelter.legalEntity, next) !== null) {
        // The editor offers foster homes to an initiative only, and a form change since the read
        // conflicts first: a client fault, like an unknown city.
        throw new ORPCError("BAD_REQUEST", {
          status: 400,
          message: "Foster homes are for an unregistered initiative only.",
        });
      }
      if (same(shelter.premises, next)) return { changes: [], entries: [] };
      return {
        changes: [
          {
            kind: "premises",
            premises: next,
            publicLocation: premisesPublicLocationOf(
              shelter.id,
              next,
              shelter.publicLocation.cityId,
              policy,
            ),
          },
        ],
        entries: [
          {
            kind: "premises_changed",
            at: deps.now,
            moderatorId,
            previous: shelter.premises,
            next,
          },
        ],
      };
    },
    errors,
  );
}

/**
 * The profile fields, written by the operator: the display name (R-UI 4; a shelter renames itself
 * through `updateIdentity` since self-registration, D4) and the ones the shelter can also edit. Each
 * changed field is its own history line with the operator as actor, which is
 * what the shelter later reads in its own history (RG-Q8). An unchanged field
 * records nothing; the contract has already trimmed the name, so a rename to
 * the same name with spaces around it is unchanged too.
 */
export const registryUpdateProfile = (
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: {
    shelterId: ShelterId;
    expectedVersion: number;
    displayName?: string | undefined;
    contact?: ShelterContact | undefined;
    description?: LocalizedText | null | undefined;
    weeklyReminder?: "on" | "off" | undefined;
  },
  errors: E<"CONFLICT">,
) =>
  editFromForm(
    deps,
    input.shelterId,
    input.expectedVersion,
    (shelter): Planned => {
      const actor = moderatorActor(moderatorId);
      const plan: Planned = { changes: [], entries: [] };
      if (input.displayName !== undefined && input.displayName !== shelter.displayName) {
        plan.changes.push({ kind: "display_name", displayName: input.displayName });
        plan.entries.push({
          kind: "display_name_changed",
          at: deps.now,
          actor,
          from: shelter.displayName,
          to: input.displayName,
        });
      }
      if (input.contact !== undefined && !same(shelter.contact, input.contact)) {
        plan.changes.push({ kind: "contact", contact: input.contact });
        plan.entries.push({
          kind: "contact_changed",
          at: deps.now,
          actor,
          previous: shelter.contact,
          next: input.contact,
        });
      }
      if (input.description !== undefined) {
        const next = optionalTextAfterEdit(shelter.description, input.description);
        if (!same(shelter.description, next)) {
          plan.changes.push({ kind: "description", description: next });
          plan.entries.push({
            kind: "description_changed",
            at: deps.now,
            actor,
            previous: shelter.description,
            next,
          });
        }
      }
      // Only a real change is written: asking for the state it is already in records nothing.
      if (input.weeklyReminder !== undefined) {
        const off = input.weeklyReminder === "off";
        if (off !== (shelter.freshnessReminderOffAt !== null)) {
          plan.changes.push({ kind: "freshness_reminder", offAt: off ? deps.now : null });
          plan.entries.push({
            kind: "freshness_reminder_changed",
            at: deps.now,
            moderatorId,
            off,
          });
        }
      }
      return plan;
    },
    errors,
  );

// ─── verification ───────────────────────────────────────────────────────────

/**
 * Evidence the operator records (S2 create, S3 resubmit). A `documentKey`
 * points at nothing this system issued until the private bucket exists
 * (H2-6), so any item carrying one is refused (RG-Q5). A site visit is
 * attributed to the operator recording it, never typed. On resubmit, what
 * this refuses to take from input is put back from the record on file
 * (`withEvidenceOnFile`): documents, and the recorder of an unchanged visit.
 */
export function acceptEvidence(
  inputs: readonly EvidenceItemInput[],
  by: { moderatorId: ModeratorId; now: Date },
  months: OngoingWorkMonthsCheck = "on_recording",
):
  | { kind: "ok"; evidence: VerificationEvidence }
  | {
      kind: "refused";
      reason: Exclude<EvidenceInputResult, { kind: "ok" }>["kind"] | "document_not_supported_yet";
    } {
  const carriesDocument = inputs.some(
    (input) =>
      input.kind === "supporting_document" ||
      ((input.kind === "edrpou_registration" || input.kind === "bank_account_holder") &&
        input.documentKey !== null),
  );
  if (carriesDocument) return { kind: "refused", reason: "document_not_supported_yet" };
  const result = toVerificationEvidence(
    inputs,
    { recordedBy: by.moderatorId, recordedAt: by.now },
    months,
  );
  if (result.kind !== "ok") return { kind: "refused", reason: result.kind };
  return { kind: "ok", evidence: result.evidence };
}

type MoveErrors = E<"ILLEGAL_TRANSITION">;

function verificationMove(
  deps: RegistryDeps,
  shelterId: ShelterId,
  eventOf: (shelter: Shelter) => VerificationEvent,
  errors: MoveErrors,
  precheck: (shelter: Shelter) => void = () => {},
  alongside: (shelter: Shelter) => Planned = () => ({ changes: [], entries: [] }),
): Promise<RegistryShelterView> {
  return tapWithRetry(
    deps,
    shelterId,
    (shelter) => {
      const event = eventOf(shelter);
      if (isDecidedInQueue(shelter.verification)) {
        throw errors.ILLEGAL_TRANSITION({
          data: { machine: "verification", from: shelter.verification.status, event: event.type },
        });
      }
      const result = transition(shelter.verification, event);
      if (result.kind === "illegal") {
        throw errors.ILLEGAL_TRANSITION({
          data: { machine: "verification", from: result.from, event: result.event },
        });
      }
      if (result.kind === "non_monotonic") {
        // The server stamps `at`, so this is its own clock behind the last
        // write: a deployment fault, never something the operator did.
        throw new Error(
          `Verification event at ${result.eventTimestamp.toISOString()} precedes state at ${result.stateTimestamp.toISOString()}`,
        );
      }
      precheck(shelter);
      const extra = alongside(shelter);
      return {
        changes: [{ kind: "verification", verification: result.next }, ...extra.changes],
        entries: [
          {
            kind: "verification",
            event,
            from: shelter.verification.status,
            to: result.next.status,
          },
          // The write clears an expired permission (approve, reject); the lapse is recorded then,
          // dated at its expiry. `start_review` keeps the permission, so records nothing.
          ...(keepsEarlyListing(shelter.verification.status, result.next.status)
            ? []
            : lapsedEntries(shelter, deps.now)),
          ...extra.entries,
        ],
      };
    },
    errors,
  );
}

export const registryStartReview = (
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: { shelterId: ShelterId },
  errors: MoveErrors,
) =>
  verificationMove(
    deps,
    input.shelterId,
    () => ({ type: "start_review", at: deps.now, reviewerId: moderatorId }),
    errors,
  );

/**
 * Approval is refused while the form, or the premises the form needs, is missing
 * (VERIFIED_DATA_MISSING, checked first), then while the evidence misses the
 * policy for the shelter's legal form (EVIDENCE_INSUFFICIENT), each with the
 * gaps as data. Checked after legality, so an approve on the wrong state is
 * ILLEGAL_TRANSITION whatever the data.
 */
export const registryApprove = (
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: { shelterId: ShelterId },
  errors: E<"ILLEGAL_TRANSITION" | "VERIFIED_DATA_MISSING" | "EVIDENCE_INSUFFICIENT">,
) =>
  verificationMove(
    deps,
    input.shelterId,
    () => ({ type: "approve", at: deps.now, moderatorId }),
    errors,
    (shelter) => refuseApprovalGaps(shelter, shelter.verification.evidence, errors),
  );

/**
 * Approval's one gate, shared with the queue's «Схвалити й підтвердити»: the verified data first
 * (VERIFIED_DATA_MISSING), then the evidence against the legal form's policy (EVIDENCE_INSUFFICIENT).
 */
export function refuseApprovalGaps(
  shelter: Pick<Shelter, "legalEntity">,
  evidence: VerificationEvidence,
  errors: E<"VERIFIED_DATA_MISSING" | "EVIDENCE_INSUFFICIENT">,
): void {
  const gaps = approvalGaps(shelter, evidence, DEFAULT_VERIFICATION_POLICY);
  const [missing, ...moreMissing] = gaps.flatMap((gap) =>
    gap.on === "verified_data" ? [gap.field] : [],
  );
  if (missing !== undefined)
    throw errors.VERIFIED_DATA_MISSING({ data: { missing: [missing, ...moreMissing] } });
  const [first, ...rest] = gaps.flatMap((gap): EvidenceGap[] => {
    if (gap.on !== "evidence") return [];
    const { on: _on, ...evidenceGap } = gap;
    return [evidenceGap];
  });
  if (first !== undefined) throw errors.EVIDENCE_INSUFFICIENT({ data: { gaps: [first, ...rest] } });
}

export const registryReinstate = (
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: { shelterId: ShelterId },
  errors: MoveErrors,
) =>
  verificationMove(
    deps,
    input.shelterId,
    () => ({ type: "reinstate", at: deps.now, moderatorId }),
    errors,
  );

export const registryReject = (
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: { shelterId: ShelterId; reason: { code: RejectionCode; note: string } },
  errors: MoveErrors,
) =>
  verificationMove(
    deps,
    input.shelterId,
    () => ({ type: "reject", at: deps.now, moderatorId, reason: input.reason }),
    errors,
  );

export const registrySuspend = (
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: { shelterId: ShelterId; reason: { code: SuspensionCode; note: string } },
  errors: MoveErrors,
) =>
  verificationMove(
    deps,
    input.shelterId,
    () => ({ type: "suspend", at: deps.now, moderatorId, reason: input.reason }),
    errors,
    undefined,
    // Planned from the same read the transition is, and written in the same compare-and-set
    // statement: a link that stops being live can never outlive the suspension that ended it.
    (shelter) => {
      const outcome = donationOnSuspension(shelter, deps.now);
      if (outcome.kind === "nothing_live") return { changes: [], entries: [] };
      return {
        changes: [
          {
            kind: "donation_state",
            donation: null,
            pendingDonation:
              outcome.kind === "moved_to_pending"
                ? outcome.pendingDonation
                : shelter.pendingDonation,
          },
        ],
        entries: [
          {
            kind: "donation_suspended",
            at: deps.now,
            moderatorId,
            previousLive: outcome.previousLive,
            outcome: outcome.kind,
          },
        ],
      };
    },
  );

/**
 * The operator amends the evidence and sends it back for review (H2-2's
 * operator side). What the input can't carry (documents, who made a visit)
 * comes from the record on file as it is read for this write
 * (`withEvidenceOnFile`), so a resubmit never drops it.
 *
 * The history entry is the event itself, so it holds the whole list the
 * shelter has from then on, carried items included: the same list the record
 * holds, as the shelter's own request for another look records it
 * (`verificationRequestReview`). It doesn't mark which items were typed and
 * which carried; the entry before it holds the list it replaced, except after
 * `shelter_created`, which holds none.
 */
export function registryResubmit(
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: { shelterId: ShelterId; evidence: readonly EvidenceItemInput[] },
  errors: E<"ILLEGAL_TRANSITION" | "INVALID_EVIDENCE" | "EVIDENCE_LIMIT_REACHED">,
): Promise<RegistryShelterView> {
  // Before validating any item: an oversized list is refused on its length alone, as at creation.
  if (input.evidence.length > MAX_EVIDENCE_ITEMS) {
    throw errors.EVIDENCE_LIMIT_REACHED({ data: { limit: MAX_EVIDENCE_ITEMS } });
  }
  // An ongoing-work record's months are checked once the unchanged ones are put back (D3 (a)).
  const accepted = acceptEvidence(input.evidence, { moderatorId, now: deps.now }, "by_caller");
  if (accepted.kind === "refused")
    throw errors.INVALID_EVIDENCE({ data: { reason: accepted.reason } });
  return verificationMove(
    deps,
    input.shelterId,
    (shelter) => {
      const evidence = withEvidenceOnFile(shelter.verification.evidence, accepted.evidence);
      // Counted after the carried documents are put back: that is the list the shelter will hold.
      if (evidence.items.length > MAX_EVIDENCE_ITEMS) {
        throw errors.EVIDENCE_LIMIT_REACHED({ data: { limit: MAX_EVIDENCE_ITEMS } });
      }
      // Each record at its own date: a new or edited one now, one on file unchanged when it was made.
      const refusal = ongoingWorkRefusalOf(evidence.items);
      if (refusal !== null) throw errors.INVALID_EVIDENCE({ data: { reason: refusal.kind } });
      return { type: "resubmit", at: deps.now, actor: moderatorActor(moderatorId), evidence };
    },
    errors,
  );
}

// ─── earlyListing.allow / revoke ────────────────────────────────────────────

/** The lapse line for a permission that ran out on its own, dated at its expiry, or nothing. */
const lapsedEntries = (shelter: Shelter, now: Date): ShelterHistoryEntry[] => {
  const at = lapsedAtOf(earlyListingOf(shelter.earlyListingSince), now);
  return at === null ? [] : [{ kind: "early_listing_lapsed", at }];
};

/**
 * Operator only (the registry matrix). Not a verification move: the FSM, the evidence and the
 * reviewer are untouched. Re-read on a lost race, so an approval that lands meanwhile answers
 * wrong_status instead of leaving a permission on a verified shelter. A re-allow after a lapse
 * writes the lapse line first, then the allow; the note is operator-only history.
 */
export function registryAllowEarlyListing(
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: { shelterId: ShelterId; note?: string | undefined },
  errors: E<"EARLY_LISTING_REFUSED">,
): Promise<RegistryShelterView> {
  return tapWithRetry(
    deps,
    input.shelterId,
    async (shelter) => {
      const result = allowEarlyListing({
        verification: shelter.verification,
        early: earlyListingOf(shelter.earlyListingSince),
        periodsUsed: await kabinetShelterRepo(deps.db).earlyListingPeriodsUsed(shelter.id),
        note: input.note ?? null,
        now: deps.now,
      });
      if (result.kind !== "ok") {
        throw errors.EARLY_LISTING_REFUSED({ data: { reason: result.kind } });
      }
      return {
        changes: [{ kind: "early_listing_allowed", since: result.since }],
        entries: [
          ...lapsedEntries(shelter, deps.now),
          {
            kind: "early_listing_allowed",
            at: deps.now,
            moderatorId,
            period: result.period,
            note: input.note ?? null,
          },
        ],
      };
    },
    errors,
  );
}

export function registryRevokeEarlyListing(
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: { shelterId: ShelterId },
  errors: E<"EARLY_LISTING_REFUSED">,
): Promise<RegistryShelterView> {
  return tapWithRetry(
    deps,
    input.shelterId,
    (shelter) => {
      const result = revokeEarlyListing(
        shelter.verification,
        earlyListingOf(shelter.earlyListingSince),
        deps.now,
      );
      if (result.kind !== "ok") {
        throw errors.EARLY_LISTING_REFUSED({ data: { reason: "not_running" } });
      }
      return {
        changes: [{ kind: "early_listing_revoked" }],
        entries: [{ kind: "early_listing_revoked", at: deps.now, moderatorId }],
      };
    },
    errors,
  );
}

// ─── verification.addEvidence ───────────────────────────────────────────────

/**
 * The operator appends evidence while the shelter is pending or under review.
 * Not a verification move: status, timestamps and reviewer are untouched and
 * the shelter is not told (its history projection omits `evidence_added`). The
 * entry names the kinds only, never contents. Duplicates (same kind and key
 * field, see `evidenceDuplicateKey`) are dropped, so a repeat writes nothing.
 * No version in the input: appends commute, and a lost race re-plans on what is
 * there now, so a shelter approved or rejected meanwhile answers
 * EVIDENCE_NOT_EDITABLE rather than taking the item. Approval re-reads the
 * list at approve time, so the new items count with no extra code.
 */
export function registryAddEvidence(
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: { shelterId: ShelterId; evidence: readonly EvidenceItemInput[] },
  errors: E<"INVALID_EVIDENCE" | "EVIDENCE_NOT_EDITABLE" | "EVIDENCE_LIMIT_REACHED">,
): Promise<RegistryShelterView> {
  const accepted = acceptEvidence(input.evidence, { moderatorId, now: deps.now });
  if (accepted.kind === "refused")
    throw errors.INVALID_EVIDENCE({ data: { reason: accepted.reason } });
  return tapWithRetry(
    deps,
    input.shelterId,
    (shelter) => {
      const result = addEvidence(shelter.verification, accepted.evidence.items);
      switch (result.kind) {
        case "not_open":
          throw errors.EVIDENCE_NOT_EDITABLE({ data: { from: result.from } });
        case "too_many":
          throw errors.EVIDENCE_LIMIT_REACHED({ data: { limit: result.limit } });
        case "nothing_new":
          return { changes: [], entries: [] };
        case "ok": {
          const statusAt = shelter.verification.status;
          if (statusAt !== "pending" && statusAt !== "under_review") {
            throw new Error("addEvidence returned ok from a closed status");
          }
          return {
            changes: [{ kind: "verification", verification: result.next }],
            entries: [
              {
                kind: "evidence_added",
                at: deps.now,
                moderatorId,
                items: result.added.map((item) => ({ kind: item.kind })),
                statusAt,
              },
            ],
          };
        }
        /* v8 ignore next 4 -- exists so the compiler rejects an unhandled result; unreachable at runtime */
        default: {
          const unreachable: never = result;
          return unreachable;
        }
      }
    },
    errors,
  );
}

// ─── donation ───────────────────────────────────────────────────────────────

/**
 * Approve or reject the proposed link (N20) the operator read: the version
 * they read comes with the decision (RG-Q12, Oleksii), and anything newer is
 * CONFLICT, never retried. A re-proposal or cancellation in between moves
 * the version (pinned by the shelter side's tests), so a decision can only
 * land on the proposal the operator saw. With nothing pending at that
 * version there is nothing to decide; that is answered with the current view.
 */
const donationDecisionPlan =
  (moderatorId: ModeratorId, decision: "approved" | "rejected", now: Date) =>
  (shelter: Shelter): Planned => {
    const pending = shelter.pendingDonation;
    if (pending === null) return { changes: [], entries: [] };
    // Approving while suspended would let a reinstatement publish the link with no decision after
    // it; rejecting stays possible. Nothing is written, as with nothing pending.
    if (decision === "approved" && shelter.verification.status === "suspended") {
      return { changes: [], entries: [] };
    }
    return {
      changes: [
        decision === "approved"
          ? { kind: "donation_approved", donation: pending.link }
          : { kind: "pending_donation", pendingDonation: null },
      ],
      entries: [
        {
          kind: "donation_decided",
          at: now,
          moderatorId,
          decision,
          link: pending.link,
          previousLive: shelter.donation,
        },
      ],
    };
  };

type DonationDecisionInput = { shelterId: ShelterId; expectedVersion: number };

export const registryDonationApprove = (
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: DonationDecisionInput & { idempotencyKey?: string | undefined },
  errors: E<"CONFLICT" | "DONATION_LINK_REFUSED" | "LEGAL_NAME_MISSING">,
) =>
  editFromForm(
    deps,
    input.shelterId,
    input.expectedVersion,
    (shelter) => {
      // The proposal's own rules again: one sent before a rule existed must not go live.
      const url = shelter.pendingDonation?.link.url;
      const problem = url === undefined ? null : donationUrlProblemOf(url);
      if (problem !== null) throw errors.DONATION_LINK_REFUSED({ data: { problem } });
      // The holder check needs a name to compare the account with: a registered form's legal name,
      // an initiative's contact person (owner, 2026-12-23).
      if (url !== undefined && holderNameOf(shelter.legalEntity) === null) {
        throw errors.LEGAL_NAME_MISSING();
      }
      return donationDecisionPlan(moderatorId, "approved", deps.now)(shelter);
    },
    errors,
    input.idempotencyKey === undefined
      ? undefined
      : { key: input.idempotencyKey, decision: "donation_approve" },
  );

export const registryDonationReject = (
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: DonationDecisionInput,
  errors: E<"CONFLICT">,
) =>
  editFromForm(
    deps,
    input.shelterId,
    input.expectedVersion,
    donationDecisionPlan(moderatorId, "rejected", deps.now),
    errors,
  );

/**
 * Takes the live link away for good and clears a waiting proposal with it, for a reason the
 * shelter reads. Versioned: the operator removes the link they read, anything newer is CONFLICT.
 * With no live link there is nothing to remove, so nothing is written.
 */
export const registryDonationRemove = (
  deps: RegistryDeps,
  moderatorId: ModeratorId,
  input: {
    shelterId: ShelterId;
    expectedVersion: number;
    reason: { code: DonationRemovalCode; note: string };
  },
  errors: E<"CONFLICT">,
) =>
  editFromForm(
    deps,
    input.shelterId,
    input.expectedVersion,
    (shelter) =>
      shelter.donation === null
        ? { changes: [], entries: [] }
        : {
            changes: [{ kind: "donation_state", donation: null, pendingDonation: null }],
            entries: [
              {
                kind: "donation_removed",
                at: deps.now,
                moderatorId,
                previousLive: shelter.donation,
                clearedPending: shelter.pendingDonation !== null,
                reason: input.reason,
              },
            ],
          },
    errors,
  );
