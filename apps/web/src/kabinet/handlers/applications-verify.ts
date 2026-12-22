import type { ApplicationDecisionResult, apiErrors } from "@opika/contracts";
import type { AuditedShelterChange } from "@opika/db/repos";
import {
  funnelRepo,
  kabinetShelterRepo,
  registrationFactsRepo,
  shelterRepo,
} from "@opika/db/repos";
import {
  acceptApplication,
  addEvidence,
  type Edrpou,
  type EvidenceItemInput,
  EvidenceItemInputSchema,
  instantOfCalendarDate,
  kyivCalendarDateOf,
  type LocationPrivacyPolicy,
  type ModeratorId,
  premisesPublicLocationOf,
  type RecordedPremises,
  type Shelter,
  type ShelterHistoryEntry,
  type ShelterId,
  type ShelterLegalEntity,
  type ShelterVerification,
  transition,
  type VerificationEvent,
} from "@opika/domain";
import { uk } from "@opika/i18n";
import type { ORPCErrorConstructorMap } from "@orpc/server";
import type { KabinetContext } from "../context";
import { handOver } from "../notify/hand-over";
import { landedResult } from "./applications";
import { acceptEvidence, keyLanded, refuseApprovalGaps } from "./registry-writes";
import { changesShowcaseGate } from "./showcase-gate";

export type AcceptAndVerifyDeps = Pick<
  KabinetContext,
  "db" | "now" | "newId" | "notify" | "showcaseChanged"
>;

type AcceptAndVerifyErrors = ORPCErrorConstructorMap<
  Pick<
    typeof apiErrors,
    "CONFLICT" | "NOT_FOUND" | "VERIFIED_DATA_MISSING" | "EVIDENCE_INSUFFICIENT"
  >
>;

export type AcceptAndVerifyInput = {
  shelterId: ShelterId;
  expectedVersion: number;
  idempotencyKey: string;
  legalEntity:
    | { kind: "registered_ngo"; legalName: string; edrpou: Edrpou; registeredOn: string }
    | { kind: "sole_proprietor"; legalName: string; edrpou: Edrpou };
  street: string;
  openSourcesChecked: boolean;
};

type Planned = { changes: AuditedShelterChange[]; entries: ShelterHistoryEntry[] };

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const legalEntityOf = (input: AcceptAndVerifyInput["legalEntity"]): ShelterLegalEntity =>
  input.kind === "registered_ngo"
    ? {
        kind: input.kind,
        legalName: input.legalName,
        edrpou: input.edrpou,
        // A calendar day, stored as UTC midnight like every stored day.
        registeredAt: instantOfCalendarDate(input.registeredOn),
      }
    : { kind: input.kind, legalName: input.legalName, edrpou: input.edrpou };

const applicationLinkOf = (verification: ShelterVerification): string | null =>
  verification.evidence.items.find((item) => item.kind === "public_link")?.url ?? null;

/**
 * The two evidence items the row records: the ЄДР entry as typed, and the open-sources check on
 * the application's own link, dated today. Without the tick or a usable https link the check is
 * left out, so `approvalGaps` refuses the approval rather than this code deciding it.
 */
function evidenceInputsOf(
  input: AcceptAndVerifyInput,
  link: string | null,
  now: Date,
): EvidenceItemInput[] {
  const registration: EvidenceItemInput = {
    kind: "edrpou_registration",
    edrpou: input.legalEntity.edrpou,
    registeredName: input.legalEntity.legalName,
    documentKey: null,
  };
  if (!input.openSourcesChecked || link === null) return [registration];
  const openSources = EvidenceItemInputSchema.safeParse({
    kind: "open_sources_review",
    registry: null,
    pages: [link],
    reviews: null,
    notes: uk.kabinet.applications.verify.openSourcesChecked,
    checkedOn: kyivCalendarDateOf(now),
  });
  return openSources.success ? [registration, openSources.data] : [registration];
}

const verificationLine = (
  from: ShelterVerification,
  event: VerificationEvent,
  next: ShelterVerification,
): ShelterHistoryEntry => ({ kind: "verification", event, from: from.status, to: next.status });

/** `transition` on a move the steps above made legal; anything else is a fault in this file. */
function moved(state: ShelterVerification, event: VerificationEvent): ShelterVerification {
  const result = transition(state, event);
  if (result.kind !== "ok") {
    throw new Error(`acceptAndVerify: ${event.type} from ${state.status} is ${result.kind}`);
  }
  return result.next;
}

/**
 * The separate steps (accept, start the review, the legal data, the premises, the evidence,
 * approve) planned on one read, each line as that step writes it. Each step is a millisecond after
 * the one before, so the history reads in the order they happened rather than by random id.
 */
function planAcceptAndVerify(
  shelter: Shelter,
  accepted: { event: VerificationEvent; next: ShelterVerification },
  input: AcceptAndVerifyInput,
  moderatorId: ModeratorId,
  policy: LocationPrivacyPolicy,
  now: Date,
  errors: AcceptAndVerifyErrors,
): Planned {
  const at = (step: number) => new Date(now.getTime() + step);
  const entries: ShelterHistoryEntry[] = [
    verificationLine(shelter.verification, accepted.event, accepted.next),
    // As the plain accept writes it: an application has never been listed (P0-1).
    { kind: "early_listing_allowed", at: now, moderatorId, period: 1, note: null },
  ];
  const changes: AuditedShelterChange[] = [];

  const startReview: VerificationEvent = {
    type: "start_review",
    at: at(1),
    reviewerId: moderatorId,
  };
  const underReview = moved(accepted.next, startReview);
  entries.push(verificationLine(accepted.next, startReview, underReview));

  const legalEntity = legalEntityOf(input.legalEntity);
  if (!same(shelter.legalEntity, legalEntity)) {
    changes.push({ kind: "legal_entity", legalEntity });
    entries.push({
      kind: "verified_data_changed",
      at: at(2),
      moderatorId,
      change: { field: "legal_entity", previous: shelter.legalEntity, next: legalEntity },
    });
  }

  // One street for the premises; the city is the application's own (owner, 2026-12-22).
  const cityId = shelter.publicLocation.cityId;
  const premises: RecordedPremises = {
    kind: "address",
    address: {
      line1: input.street,
      line2: null,
      postalCode: null,
      cityId,
      district: null,
      coordinates: null,
    },
  };
  if (!same(shelter.premises, premises)) {
    changes.push({
      kind: "premises",
      premises,
      publicLocation: premisesPublicLocationOf(shelter.id, premises, cityId, policy),
    });
    entries.push({
      kind: "premises_changed",
      at: at(3),
      moderatorId,
      previous: shelter.premises,
      next: premises,
    });
  }

  const evidence = acceptEvidence(
    evidenceInputsOf(input, applicationLinkOf(shelter.verification), now),
    { moderatorId, now: at(4) },
  );
  if (evidence.kind !== "ok") throw new Error(`acceptAndVerify: evidence ${evidence.reason}`);
  const added = addEvidence(underReview, evidence.evidence.items);
  let withEvidence = underReview;
  switch (added.kind) {
    case "ok":
      withEvidence = added.next;
      entries.push({
        kind: "evidence_added",
        at: at(4),
        moderatorId,
        items: added.added.map((item) => ({ kind: item.kind })),
        statusAt: "under_review",
      });
      break;
    case "nothing_new":
      break;
    case "not_open":
    case "too_many":
      throw new Error(`acceptAndVerify: evidence add is ${added.kind}`);
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled result; unreachable at runtime */
    default: {
      const unreachable: never = added;
      return unreachable;
    }
  }

  // The approve step's own gate, on the data and evidence this write would leave.
  refuseApprovalGaps({ legalEntity, premises }, withEvidence.evidence, errors);
  const approve: VerificationEvent = { type: "approve", at: at(5), moderatorId };
  const verified = moved(withEvidence, approve);
  entries.push(verificationLine(withEvidence, approve, verified));
  // Approval clears the early listing in the same statement (`columnsOf`), as S4's approve does.
  changes.unshift({ kind: "verification", verification: verified });
  return { changes, entries };
}

/**
 * «Схвалити й підтвердити» (owner, 2026-12-22): from an application straight to `verified` in one
 * compare-and-set write, through `pending` and `under_review` as the FSM requires. D1 holds (an
 * unconfirmed email is refused), `approvalGaps` must pass, and the only mail is the «verified» one:
 * the accept's own «pending» mail and the early-listing mail are not sent on this path.
 */
export async function applicationsAcceptAndVerify(
  deps: AcceptAndVerifyDeps,
  moderatorId: ModeratorId,
  policy: LocationPrivacyPolicy,
  input: AcceptAndVerifyInput,
  errors: AcceptAndVerifyErrors,
): Promise<ApplicationDecisionResult> {
  const key = input.idempotencyKey;
  if (await keyLanded(deps, input.shelterId, key, errors)) {
    return landedResult(deps, input.shelterId, errors);
  }
  const shelter = await shelterRepo(deps.db).findById(input.shelterId);
  if (shelter === null) throw errors.NOT_FOUND();
  const facts = await registrationFactsRepo(deps.db).of(shelter.id);
  const accepted = acceptApplication({
    verification: shelter.verification,
    email: facts?.source === "self_registration" ? facts.email : "unconfirmed",
    moderatorId,
    now: deps.now,
  });
  switch (accepted.kind) {
    case "already_decided":
      return { kind: "already_decided", status: accepted.status };
    case "email_unconfirmed":
      return { kind: "email_unconfirmed" };
    case "non_monotonic":
      throw new Error(`Shelter ${shelter.id}: the decision precedes its current state`);
    case "ok":
      break;
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled variant; unreachable at runtime */
    default: {
      const unreachable: never = accepted;
      return unreachable;
    }
  }
  const plan = planAcceptAndVerify(shelter, accepted, input, moderatorId, policy, deps.now, errors);
  const lines = plan.entries.map((entry, index) => ({
    id: index === 0 ? key : deps.newId(),
    entry,
  }));
  const result = await kabinetShelterRepo(deps.db).applyAuditedMany({
    shelterId: shelter.id,
    expectedVersion: input.expectedVersion,
    changes: plan.changes,
    entries: lines,
    now: deps.now,
    whileStatus: "application",
  });
  if (result.kind === "conflict") {
    if (await keyLanded(deps, shelter.id, key, errors)) {
      return landedResult(deps, shelter.id, errors);
    }
    const current = await shelterRepo(deps.db).findById(shelter.id);
    if (current === null) throw errors.NOT_FOUND();
    if (current.verification.status !== "application") {
      return { kind: "already_decided", status: current.verification.status };
    }
    throw errors.CONFLICT();
  }
  await funnelRepo(deps.db)
    .record("approved", shelter.id, deps.now)
    .catch(() =>
      // biome-ignore lint/suspicious/noConsole: a reason code and an id, never applicant text
      console.warn(`[applications] ${shelter.id}: funnel_not_recorded`),
    );
  // The approve line's mail only: the early-listing line plans a mail of its own (`intents.ts`).
  handOver(
    deps.notify,
    shelter,
    lines.filter((line) => line.entry.kind !== "early_listing_allowed"),
  );
  if (changesShowcaseGate(plan.changes)) deps.showcaseChanged?.();
  return { kind: "decided", status: "verified" };
}
