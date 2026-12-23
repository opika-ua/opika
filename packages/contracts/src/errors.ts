import {
  DONATION_URL_PROBLEMS,
  EvidenceGapSchema,
  LISTING_EVENT_TYPES,
  LISTING_KINDS,
  PHOTO_FRAME_REJECTION_REASONS,
  PHOTO_REJECTION_REASONS,
  PublishGapSchema,
  REPORT_EVENT_TYPES,
  VERIFICATION_EVENT_TYPES,
  VerificationStatusSchema,
  VerifiedDataGapSchema,
} from "@opika/domain";
import { z } from "zod";

/**
 * Which state machine refused, and from where. A union on `machine` rather
 * than one loose `{ from: string; event: string }`: the FSMs' states and
 * events are disjoint vocabularies, and a client rendering the refusal needs
 * to know which one it's reading.
 */
export const IllegalTransitionDataSchema = z.discriminatedUnion("machine", [
  z.object({
    machine: z.literal("listing"),
    from: z.enum(LISTING_KINDS),
    // `delete_draft` isn't a listing event (a deleted draft has no next
    // state), but deleting a non-draft is refused for the same reason a
    // transition is: the current state doesn't allow it.
    event: z.enum([...LISTING_EVENT_TYPES, "delete_draft"]),
  }),
  z.object({
    machine: z.literal("verification"),
    from: VerificationStatusSchema,
    event: z.enum(VERIFICATION_EVENT_TYPES),
  }),
  z.object({
    machine: z.literal("report"),
    // "open" is the only state that moves, so only decided ones can refuse.
    from: z.enum(["resolved", "dismissed"]),
    event: z.enum(REPORT_EVENT_TYPES),
  }),
]);

/**
 * Failure modes that are part of the API's contract rather than incidents.
 *
 * Codes only. Human-readable copy belongs to the translation layer, which also
 * means no product naming can leak into this package.
 *
 * **`status`, added 2026-09-10 (O-20) - the one place every one of these
 * codes' real HTTP status is declared.** Found by the reviewer, confirmed
 * against a real request: none of these codes are oRPC's own "common" error
 * codes (`BAD_REQUEST`, `UNAUTHORIZED`, `TOO_MANY_REQUESTS`, ...), and oRPC's
 * own `fallbackORPCErrorStatus` falls back to a bare `500` for any code it
 * doesn't recognise - so every `throw new ORPCError("RATE_LIMITED")` in this
 * codebase answered 500 over the wire, indistinguishable from a real server
 * failure, until now. (`NOT_FOUND` happened to already read 404, purely
 * because oRPC also has a *common* code spelled identically - coincidence,
 * not a fix.) Every procedure's own `.errors({...})` declaration in
 * `packages/contracts/src/procedures/*.ts` already references these objects
 * directly, and every handler now constructs its errors via the
 * `errors.<CODE>()` constructor oRPC injects from that same declaration
 * (`apps/web/src/api/handlers/*.ts`) rather than a raw `new ORPCError(code)`
 * - so a status set here is the status a real client receives, not merely
 * the status the server intended to send. Verified end to end in
 * `apps/web/src/api/api.test.ts`, which asserts the actual `Response.status`
 * a request receives (via the real `RPCHandler` pipeline in
 * `apps/web/src/api/test-harness.ts`), not the code the handler threw - "the
 * harness" elsewhere in this repo means the Playwright rendering gate
 * (`pnpm test:harness`), which this fix does not touch.
 */
export const apiErrors = {
  NOT_FOUND: {
    status: 404,
    message: "The requested resource does not exist or is not visible.",
  },
  ANIMAL_NOT_AVAILABLE: {
    status: 404,
    message: "The animal is no longer listed for adoption.",
  },
  /**
   * Only ever declared where the caller has already been shown the shelter, so
   * that it explains a refusal rather than revealing one. Declaring it beside
   * NOT_FOUND on a lookup would turn it into a moderation oracle: shelter ids
   * are public on every feed card, so an id answering "not visible" rather than
   * "not found" would identify a shelter a moderator had suspended or rejected.
   * Same status as NOT_FOUND, deliberately - the point is that a client can't
   * tell the two apart from the status alone, only from the code.
   * A pause is the exception: the pages of a paused shelter are public, so it has
   * its own code (SHELTER_PAUSED) and never travels as this one.
   */
  SHELTER_NOT_VISIBLE: {
    status: 404,
    message: "The shelter is not currently verified.",
  },
  /**
   * A paused shelter's contact reveal. Safe to name because the shelter and animal pages show the
   * pause; a suspended shelter (even one suspended mid-pause) still answers SHELTER_NOT_VISIBLE.
   */
  SHELTER_PAUSED: {
    status: 409,
    message: "The shelter is not taking requests right now.",
  },
  /**
   * The session cookie is absent, expired, or was not issued by this server.
   * Distinct from NOT_FOUND so the client can restore a session rather than
   * rendering a dead end.
   */
  UNAUTHENTICATED: {
    status: 401,
    message: "No valid session.",
  },
  INVALID_CURSOR: {
    status: 400,
    message: "The pagination cursor is malformed or no longer valid.",
  },
  RATE_LIMITED: {
    status: 429,
    message: "Too many requests.",
  },
  /**
   * The rate limiter's store could not be asked, so the request was refused without a limit being
   * reached: the form says to try again in a few minutes, never that there were too many tries.
   */
  RATE_LIMITER_UNAVAILABLE: {
    status: 429,
    message: "Rate limiting is unavailable.",
  },
  /**
   * H2 kabinet. Authenticated, but not as an actor this procedure accepts,
   * by role, never by resource: another shelter's animal id is NOT_FOUND, the
   * same as a missing one (QA-2026-10-29; S3-Q2 had it FORBIDDEN).
   */
  FORBIDDEN: {
    status: 403,
    message: "Not permitted for this account.",
  },
  /** A compare-and-set lost: someone else changed the record first. Reload and try again. */
  CONFLICT: {
    status: 409,
    message: "The record changed since it was read.",
  },
  /** Either state machine refused the move (`data` names the state and the event). */
  ILLEGAL_TRANSITION: {
    status: 409,
    message: "That change isn't possible from the current state.",
    data: IllegalTransitionDataSchema,
  },
  /**
   * Approve while the form or the premises the form needs is missing (`data.missing`: `legal_form`,
   * `exact_address` or `premises`, `approvalGaps`). Checked before `EVIDENCE_INSUFFICIENT`.
   */
  VERIFIED_DATA_MISSING: {
    status: 422,
    message: "The shelter's verified data is incomplete.",
    data: z.object({ missing: z.array(VerifiedDataGapSchema).min(1).readonly() }),
  },
  /**
   * A legal form other than an initiative while the premises are foster homes (D5): an address
   * comes first. Foster homes are an initiative's only.
   */
  PREMISES_NEEDS_ADDRESS: {
    status: 409,
    message: "Add the premises address before choosing a registered form.",
  },
  /** Approve with evidence short of `DEFAULT_VERIFICATION_POLICY` (`data.gaps` says what's missing). */
  EVIDENCE_INSUFFICIENT: {
    status: 422,
    message: "The evidence doesn't meet the verification policy yet.",
    data: z.object({ gaps: z.array(EvidenceGapSchema).min(1).readonly() }),
  },
  /**
   * Publish with something missing (`data.gaps`, in form order: size, age,
   * description, photo; K-Q5). Widened from photo-only by K3 and still
   * accepting every value it did, so an older client reading `photo` keeps
   * working.
   */
  PUBLISH_REQUIREMENTS_UNMET: {
    status: 422,
    message: "The listing isn't ready to publish.",
    data: z.object({ gaps: z.array(PublishGapSchema).min(1).readonly() }),
  },
  /**
   * A save that would clear a listing fact on an animal that has been
   * published (F-B1): only a draft may lack one. The enum names every
   * listing fact so the answer stays exact as more become gated – `sex`
   * joined description/size/age (SF-F1): an already-listed animal's sex
   * may not drift back to "unknown", the same way its description may
   * not drift back to null.
   */
  LISTING_FACT_REQUIRED: {
    status: 422,
    message: "A listing that was published must keep this field.",
    data: z.object({ field: z.enum(["size", "age", "description", "sex"]) }),
  },
  /**
   * A birth date or «as of» date the server refuses (D3, Oleksii: "Refuse a
   * date in the future (Kyiv) or older than 30 years."). The form checks the
   * same rule first (`ageDateProblem`), so this reaches a shelter only when
   * the device's calendar disagrees with the server's.
   */
  AGE_DATE_OUT_OF_RANGE: {
    status: 422,
    message: "That date is in the future or too far back.",
    data: z.object({ problem: z.enum(["future", "too_old"]) }),
  },
  /**
   * A shelter's declaration would overwrite a fact the registry confirmed
   * (proposal §1.7). Its own code, not FORBIDDEN (HS-T6, Oleksii): 403 is
   * reserved for access and tenant violations, so the cross-tenant suite
   * can't pass on a 403 that meant something else.
   */
  REGISTRY_CONFIRMED: {
    status: 409,
    message: "That fact is confirmed by the registry and can't be changed here.",
  },
  /**
   * A draft that can't be deleted, only withdrawn (HS-Q9, Oleksii). One
   * refusal for both causes, with no data (K-Q9, Oleksii: "one refusal for
   * both cases"): it has been public before (`first_published_at` set), or a
   * reveal still references it (the database's own refusal). Telling
   * the two apart would tell a shelter that an adopter acted on its animal
   * (commitment #2). Merging them is truthful because activity implies
   * publication: a reveal needs a discoverable animal (DR-F1), so a
   * never-published draft collects none.
   */
  WAS_PUBLISHED: {
    status: 409,
    message: "This listing can be withdrawn but not deleted.",
  },
  /**
   * The address already has a role, so it can't be invited (RG-T10, IN-Q7,
   * IN-Q8): it administers a shelter (one person, one shelter:
   * `auth_member_user_id_unique`), it is an operator (one person is never
   * both: `conflicting_roles`), or it holds a live invitation to another
   * shelter (accepting both would hit the one-membership index). A typed
   * refusal, never the database's error; the reason lets S2/S4 say which.
   */
  ADDRESS_HAS_A_ROLE: {
    status: 409,
    message: "That address already has a role in the registry.",
    data: z.object({
      reason: z.enum(["shelter_admin", "operator", "invited_elsewhere"]),
    }),
  },
  /**
   * An invitation link that can't set a password (PW-2): unknown, expired, already used, withdrawn,
   * or naming an address that can't hold a password through it (the operator's, one that already
   * has a password or a membership). One answer for all of them, as the link's page shows one
   * page for all of them (Oleksii, PW-2 Q1).
   */
  INVITE_UNUSABLE: {
    status: 410,
    message: "This invitation link no longer works.",
  },
  /** The password policy refused the new password (`data.reason`, `docs/shelter-passwords.md` §3). */
  PASSWORD_REJECTED: {
    status: 422,
    message: "That password can't be used.",
    data: z.object({ reason: z.enum(["too_short", "too_long", "contains_personal", "common"]) }),
  },
  /** An undo past its window, or after a newer write (H2-16). */
  UNDO_EXPIRED: {
    status: 409,
    message: "That confirmation can no longer be undone.",
  },
  /**
   * Evidence input refused (`data.reason`): a site visit or an open-sources
   * check dated in the future, an ongoing-work record from fewer than two months or with a month
   * in the future or past the 12-month cap (`toVerificationEvidence`), or a
   * `documentKey` before the private evidence bucket exists (RG-Q5,
   * `document_not_supported_yet`).
   */
  INVALID_EVIDENCE: {
    status: 422,
    message: "The evidence couldn't be accepted.",
    data: z.object({
      reason: z.enum([
        "site_visit_in_future",
        "open_sources_check_in_future",
        "ongoing_work_too_few_months",
        "ongoing_work_month_in_future",
        "ongoing_work_month_too_old",
        "document_not_supported_yet",
      ]),
    }),
  },
  /**
   * Evidence can be added only while the shelter is pending or under review
   * (`data.from` is the status it is in now). Not ILLEGAL_TRANSITION: adding
   * evidence is not a verification event.
   */
  EVIDENCE_NOT_EDITABLE: {
    status: 409,
    message: "Evidence can't be added to this shelter in its current status.",
    data: z.object({ from: VerificationStatusSchema }),
  },
  /**
   * The operator's allow or revoke of listing before verification was refused (`data.reason`).
   * Not ILLEGAL_TRANSITION: it is not a verification event.
   */
  EARLY_LISTING_REFUSED: {
    status: 409,
    message: "Listing before verification can't be changed this way.",
    data: z.object({
      reason: z.enum([
        "wrong_status",
        "already_running",
        "not_running",
        "evidence_below_minimum",
        "note_required",
        "limit_reached",
      ]),
    }),
  },
  /**
   * Approving a proposed donation link that a new proposal could not be (`data.problem`, from
   * `donationUrlProblemOf`): a proposal sent before a rule existed never goes live unchecked.
   */
  DONATION_LINK_REFUSED: {
    status: 422,
    message: "That donation link can't be approved.",
    data: z.object({ problem: z.enum(DONATION_URL_PROBLEMS) }),
  },
  /**
   * Approving a donation link while the shelter has no holder name on file (owner, 2026-12-23): a
   * registered form's legal name, an initiative's contact person (`holderNameOf`). The holder check
   * needs a name to compare the account with; it is recorded in S4 first. One code for both forms:
   * the screen already knows the form and says which name to record.
   */
  LEGAL_NAME_MISSING: {
    status: 409,
    message:
      "Record the shelter's legal name or contact person before approving its donation link.",
  },
  /** The evidence list would pass the most a shelter can hold (`data.limit`). */
  EVIDENCE_LIMIT_REACHED: {
    status: 422,
    message: "The shelter already holds the most evidence it can.",
    data: z.object({ limit: z.int().positive() }),
  },
  /**
   * Photo uploads are switched off on this deployment (P-Q10): only
   * Production holds the upload token, so a Preview, or a local run without
   * one, refuses every `shelter.photos.add` with this rather than failing
   * somewhere inside the storage call. 503: the request was fine, the
   * deployment can't serve it.
   */
  PHOTO_UPLOADS_UNAVAILABLE: {
    status: 503,
    message: "Photo uploads are not available on this deployment.",
  },
  /** The uploaded file isn't a photo the registry stores (`data.reason`, decided by its bytes). */
  PHOTO_REJECTED: {
    status: 422,
    message: "That file can't be used as a photo.",
    data: z.object({ reason: z.enum(PHOTO_REJECTION_REASONS) }),
  },
  /**
   * A crop frame the server can't cut from this photo (`data.reason`, `frameBoxOf`): not 4:5,
   * narrower than the minimum, or outside the photo. The cropper keeps to all three, so this
   * reaches a shelter only from a client that doesn't.
   */
  PHOTO_FRAME_REJECTED: {
    status: 422,
    message: "That crop frame can't be used for this photo.",
    data: z.object({ reason: z.enum(PHOTO_FRAME_REJECTION_REASONS) }),
  },
  /** The animal already has the most photos it can have (K-Q11; `data.max`). */
  PHOTO_LIMIT_REACHED: {
    status: 409,
    message: "This animal already has the most photos it can have.",
    data: z.object({ max: z.int().positive() }),
  },
  /**
   * Removing the last photo of a published or reserved animal (P-Q8): a card
   * adopters can see must keep a photo, the same rule that refuses to publish
   * a draft without one. Withdraw it first, or add another photo.
   */
  PHOTOS_REQUIRED_WHILE_VISIBLE: {
    status: 409,
    message: "A listing adopters can see must keep at least one photo.",
  },
  /**
   * Self-registration (D2, §5): the shelter is still an application the operator hasn't approved,
   * so nothing of it may go public yet (`publishGateOf`, `donationProposalGateOf`).
   */
  AWAITING_APPROVAL: {
    status: 409,
    message: "This shelter is awaiting approval.",
    data: z.object({ action: z.enum(["publish", "propose_donation"]) }),
  },
  /**
   * The shelter has no adopter contact yet (it registered without one), so nothing of it may go
   * public: nobody could write to it (`publishGateOf`, owner 2026-11-19).
   */
  CONTACT_REQUIRED: {
    status: 409,
    message: "This shelter has no contact for adopters yet.",
  },
  /** An application already holds the most drafts it may before approval (D5; `data.max`). */
  DRAFT_LIMIT_REACHED: {
    status: 409,
    message: "This shelter already holds the most drafts it can before approval.",
    data: z.object({ max: z.int().positive() }),
  },
  /**
   * The shelter's city was confirmed in its verification (owner, 2026-12-23: locked by status, not
   * by recorded premises), so only the operator moves it. The rest of the request is refused too.
   */
  CITY_LOCKED: {
    status: 409,
    message: "This shelter's city was confirmed in its verification.",
  },
} as const;

export type ApiErrorCode = keyof typeof apiErrors;

/**
 * The message of the registry's one undeclared refusal: a `cityId` that
 * resolves to no city, answered BAD_REQUEST 400 by `registry.shelters.create`
 * and by an address change, never the foreign key's 500 (RG-T5: the form
 * offers known cities only, so it is a client fault, not a typed refusal).
 * S2 tells it apart from oRPC's own input-validation 400 by this message,
 * shared here so the handler and the screen can't drift apart.
 */
export const UNKNOWN_CITY_MESSAGE = "Unknown city";
