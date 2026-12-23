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
  type EvidenceItemInput,
  EvidenceItemInputSchema,
  kyivCalendarDateOf,
  type ModeratorId,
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
import { landedResult, verificationLine } from "./applications";
import { acceptEvidence, keyLanded, refuseApprovalGaps, same } from "./registry-writes";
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
  legalForm: ShelterLegalEntity["kind"];
};

type Planned = { changes: AuditedShelterChange[]; entries: ShelterHistoryEntry[] };

/**
 * The form alone (owner, 2026-12-23): name, ЄДРПОУ, date or contact person are written in S4 when
 * known. A form already on file of the same kind is kept as it is; one of another kind is the
 * caller's CONFLICT, so nothing recorded is ever replaced by an empty form.
 */
function legalEntityOf(
  form: AcceptAndVerifyInput["legalForm"],
  onFile: ShelterLegalEntity | null,
): ShelterLegalEntity {
  if (onFile?.kind === form) return onFile;
  switch (form) {
    case "registered_ngo":
      return { kind: form, legalName: null, edrpou: null, registeredAt: null };
    case "sole_proprietor":
      return { kind: form, legalName: null, edrpou: null };
    case "unregistered_initiative":
      return { kind: form, contactPersonName: null };
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled form; unreachable at runtime */
    default: {
      const unreachable: never = form;
      return unreachable;
    }
  }
}

const applicationLinkOf = (verification: ShelterVerification): string | null =>
  verification.evidence.items.find((item) => item.kind === "public_link")?.url ?? null;

/**
 * The one evidence item the click records: the operator's open-sources check on the application's
 * own link, dated today, no ЄДР part. Without a usable https link there is none, so `approvalGaps`
 * refuses the approval rather than this code deciding it.
 */
function evidenceInputsOf(link: string | null, now: Date): EvidenceItemInput[] {
  if (link === null) return [];
  const openSources = EvidenceItemInputSchema.safeParse({
    kind: "open_sources_review",
    registry: null,
    pages: [link],
    reviews: null,
    notes: uk.kabinet.applications.verify.openSourcesChecked,
    checkedOn: kyivCalendarDateOf(now),
  });
  return openSources.success ? [openSources.data] : [];
}

/** `transition` on a move the steps above made legal; anything else is a fault in this file. */
function moved(state: ShelterVerification, event: VerificationEvent): ShelterVerification {
  const result = transition(state, event);
  if (result.kind !== "ok") {
    throw new Error(`acceptAndVerify: ${event.type} from ${state.status} is ${result.kind}`);
  }
  return result.next;
}

/**
 * The separate steps (accept, start the review, the legal form, the evidence, approve) planned on
 * one read, each line as that step writes it, except the accept's early-listing allow: nothing is
 * listed early on this path (owner, 2026-12-22). The premises stay as registered. Each step is a
 * millisecond after the one before, so the history reads in the order they happened.
 */
function planAcceptAndVerify(
  shelter: Shelter,
  accepted: { event: VerificationEvent; next: ShelterVerification },
  input: AcceptAndVerifyInput,
  moderatorId: ModeratorId,
  now: Date,
  errors: AcceptAndVerifyErrors,
): Planned {
  const at = (step: number) => new Date(now.getTime() + step);
  const entries: ShelterHistoryEntry[] = [
    verificationLine(shelter.verification, accepted.event, accepted.next),
  ];
  const changes: AuditedShelterChange[] = [];

  const startReview: VerificationEvent = {
    type: "start_review",
    at: at(1),
    reviewerId: moderatorId,
  };
  const underReview = moved(accepted.next, startReview);
  entries.push(verificationLine(accepted.next, startReview, underReview));

  // Another form already on file (an operator's S4 edit): the click is not the place to change it.
  if (shelter.legalEntity !== null && shelter.legalEntity.kind !== input.legalForm) {
    throw errors.CONFLICT();
  }
  const legalEntity = legalEntityOf(input.legalForm, shelter.legalEntity);
  if (!same(shelter.legalEntity, legalEntity)) {
    changes.push({ kind: "legal_entity", legalEntity });
    entries.push({
      kind: "verified_data_changed",
      at: at(2),
      moderatorId,
      change: { field: "legal_entity", previous: shelter.legalEntity, next: legalEntity },
    });
  }

  const evidence = acceptEvidence(evidenceInputsOf(applicationLinkOf(shelter.verification), now), {
    moderatorId,
    now: at(3),
  });
  if (evidence.kind !== "ok") throw new Error(`acceptAndVerify: evidence ${evidence.reason}`);
  const added = addEvidence(underReview, evidence.evidence.items);
  let withEvidence = underReview;
  switch (added.kind) {
    case "ok":
      withEvidence = added.next;
      entries.push({
        kind: "evidence_added",
        at: at(3),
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
  refuseApprovalGaps({ legalEntity }, withEvidence.evidence, errors);
  const approve: VerificationEvent = { type: "approve", at: at(4), moderatorId };
  const verified = moved(withEvidence, approve);
  entries.push(verificationLine(withEvidence, approve, verified));
  // Leaving the open statuses writes `early_listing_since` NULL (`columnsOf`); it is never set here.
  changes.unshift({ kind: "verification", verification: verified });
  return { changes, entries };
}

/**
 * The queue's one click (owner, 2026-12-22, made one click 2026-12-23): from an application
 * straight to `verified` in one compare-and-set write, through `pending` and `under_review` as the
 * FSM requires. D1 holds (an unconfirmed email is refused), `approvalGaps` must pass, and the only
 * mail is the «verified» one: the accept's own «pending» mail is not sent, and no early listing is
 * allowed on this path.
 */
export async function applicationsAcceptAndVerify(
  deps: AcceptAndVerifyDeps,
  moderatorId: ModeratorId,
  input: AcceptAndVerifyInput,
  errors: AcceptAndVerifyErrors,
): Promise<ApplicationDecisionResult> {
  const key = input.idempotencyKey;
  if (await keyLanded(deps, input.shelterId, key, "accept_and_verify", errors)) {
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
  const plan = planAcceptAndVerify(shelter, accepted, input, moderatorId, deps.now, errors);
  // The key is the approve line's id: the line that records this decision (`recordsDecision`).
  const last = plan.entries.length - 1;
  const lines = plan.entries.map((entry, index) => ({
    id: index === last ? key : deps.newId(),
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
    if (await keyLanded(deps, shelter.id, key, "accept_and_verify", errors)) {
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
  // Of these lines only the approve plans a mail (`intents.ts`): the «verified» one.
  handOver(deps.notify, shelter, lines);
  if (changesShowcaseGate(plan.changes)) deps.showcaseChanged?.();
  return { kind: "decided", status: "verified" };
}
