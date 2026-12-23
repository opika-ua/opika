"use client";

import "../../../../zod-client-config";
import type { PendingDonationItemView } from "@opika/contracts";
import {
  APPLICATION_REJECTION_CODES,
  APPLICATION_REJECTION_NOTE_MAX_CHARACTERS,
  type ApplicationRejectionReason,
  type DonationUrlProblem,
  donationUrlProblemOf,
  type EmailStatus,
  type OrganisationKind,
  type ShelterId,
} from "@opika/domain";
import { fillTemplate, uk } from "@opika/i18n";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import {
  type KabinetBeaconProcedure,
  kabinetBeaconBody,
  kabinetBeaconPath,
} from "../../../../kabinet/beacon-paths";
import { Button } from "../../../../ui/Button";
import { Select, TextArea } from "../../../../ui/form";
import { Modal } from "../../../../ui/Modal";
import { Text } from "../../../../ui/Text";
import { TextLink } from "../../../../ui/TextLink";
import { type ToastHandle, useToast } from "../../../../ui/Toast";
import { actionFailureOf } from "../actions/action-result";
import { ACTIONS, NOTICE } from "../actions/styles";
import { holderMissingText, holderMissingTextFor } from "../donation-holder";
import { shelterPath } from "../list-params";
import { type ApplicationsClient, applicationsBrowserClient } from "./applications-client";
import { type QueueLegalForm, UNDO_WINDOW_MS, verifyButtonsOf } from "./queue-verify";

type RejectionCode = ApplicationRejectionReason["code"];
type Busy = "idle" | "waiting" | "accept" | "verify" | "reject";

/** What the card says after a decision; anything but `failed` re-reads the page. */
export type QueueNotice =
  | { kind: "none" }
  | { kind: "accepted" }
  | { kind: "rejected" }
  | { kind: "already_decided" }
  | { kind: "email_unconfirmed" }
  | { kind: "conflict" }
  | { kind: "no_answer" }
  | { kind: "failed" };

const op = uk.kabinet.operator;
const sent = uk.kabinet.applications.sent;

export function queueNoticeText(notice: QueueNotice): string | null {
  switch (notice.kind) {
    case "none":
      return null;
    case "accepted":
      return op.history.verification.accept_application;
    case "rejected":
      return uk.kabinet.profileStatus.rejected;
    case "already_decided":
      return op.errors.illegalTransition;
    case "email_unconfirmed":
      // A decision sent after its window, refused: said in the row with the reason (owner, 2026-12-22).
      return fillTemplate(sent.failed, { reason: uk.kabinet.applications.emailUnconfirmed });
    case "conflict":
      return op.errors.conflictReload;
    case "no_answer":
      return op.errors.lostAnswer;
    case "failed":
      return op.errors.failed;
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled notice; unreachable at runtime */
    default: {
      const unreachable: never = notice;
      return unreachable;
    }
  }
}

/** The A5 preset as the menu lists it; «Інше» alone, its text comes from the note. */
const codeLabel = (code: RejectionCode): string =>
  code === "other" ? op.codes.rejection.other : uk.registration.rejectionReasons[code];

/** A note is needed for «Інше» only (`ApplicationRejectionReasonSchema`). */
export function reasonOf(
  code: RejectionCode | "",
  note: string,
): ApplicationRejectionReason | null {
  if (code === "") return null;
  const trimmed = note.trim();
  if (code === "other" && trimmed === "") return null;
  return { code, note: trimmed === "" ? null : trimmed };
}

/** Re-renders the page on the server: the browser holds no registry read of its own. */
function useReread(): () => void {
  const router = useRouter();
  const [, startTransition] = useTransition();
  return () => startTransition(() => router.refresh());
}

/**
 * The request a deferred decision makes when the page goes away inside its window: a
 * `navigator.sendBeacon` with the same body, so the same idempotency key. A refused beacon falls
 * back to a keepalive fetch of the same envelope.
 */
function sendByBeacon(procedure: KabinetBeaconProcedure, input: Record<string, unknown>): void {
  const url = `${window.location.origin}${kabinetBeaconPath(procedure)}`;
  const body = kabinetBeaconBody(input);
  if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon(url, body)) return;
  void fetch(url, {
    method: "POST",
    keepalive: true,
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body,
  }).catch(() => {});
}

type Deferred = {
  /** The toast's line while «Скасувати» is offered. */
  message: string;
  /** The ordinary send, after the window; its answer is the row's to show. */
  send: () => Promise<void>;
  beacon: { procedure: KabinetBeaconProcedure; input: Record<string, unknown> };
  /** «Скасувати»: nothing was sent and nothing will be. */
  onCancel: () => void;
};

/**
 * Owner, 2026-12-22: a queue decision sends nothing for 10 s, while its toast offers «Скасувати».
 * The toast leaving on its own (or by its ✕) sends through the ordinary call, whose answer the row
 * shows; «Скасувати» sends nothing, ever. A tab that is merely hidden (the operator checking the
 * open sources elsewhere) keeps its window and its undo. Only the page going away (`pagehide`) or
 * this row leaving it sends by beacon instead. Each decision is sent at most once.
 */
function useDeferredSend(): (deferred: Deferred) => void {
  const { show } = useToast();
  const waiting = useRef(new Map<number, (via: "fetch" | "beacon") => void>());
  const nextId = useRef(0);

  useEffect(() => {
    const pending = waiting.current;
    const leave = () => {
      for (const commit of [...pending.values()]) commit("beacon");
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  return (deferred) => {
    nextId.current += 1;
    const id = nextId.current;
    let settled = false;
    let toast: ToastHandle | null = null;
    const commit = (via: "fetch" | "beacon") => {
      if (settled) return;
      settled = true;
      waiting.current.delete(id);
      // Its `onClose` runs again on this dismiss; `settled` makes that a no-op.
      toast?.dismiss();
      if (via === "beacon") sendByBeacon(deferred.beacon.procedure, deferred.beacon.input);
      else void deferred.send();
    };
    waiting.current.set(id, commit);
    toast = show(deferred.message, "success", {
      durationMs: UNDO_WINDOW_MS,
      action: {
        label: sent.undo,
        onAction: () => {
          if (settled) return;
          settled = true;
          waiting.current.delete(id);
          deferred.onCancel();
        },
      },
      onClose: (reason) => {
        if (reason !== "action") commit("fetch");
      },
    });
  };
}

/** One key per decision the row can make, kept across «Скасувати» so a re-click is the same one. */
function useDecisionKeys(version: number): (decision: string) => string {
  const keys = useRef(new Map<string, string>());
  return (decision) => {
    const slot = `${decision}:${version}`;
    const existing = keys.current.get(slot);
    if (existing !== undefined) return existing;
    const key = crypto.randomUUID();
    keys.current.set(slot, key);
    return key;
  };
}

/**
 * «Схвалити», the one-click verify and «Відхилити» on one application card. The approvals stay
 * focusable but do nothing until the email is confirmed (the server refuses them too). Each
 * carries the version the card was read at, so an applicant's edit since is CONFLICT and the page
 * is read again. The approvals wait 10 s for «Скасувати» before anything is sent. The verify
 * buttons come from «Хто ви» (`verifyButtonsOf`, owner, 2026-12-23): one, or ГО/фонд and ФОП side
 * by side when the kind can't tell them apart.
 */
export function ApplicationDecision({
  shelterId,
  version,
  name,
  emailStatus,
  organisationKind,
  hasLink,
  client = applicationsBrowserClient,
}: {
  shelterId: ShelterId;
  version: number;
  name: string;
  emailStatus: EmailStatus;
  organisationKind: OrganisationKind | null;
  /** Whether the application gave a link: the open-sources check the click records is made on it. */
  hasLink: boolean;
  client?: ApplicationsClient;
}) {
  const [busy, setBusy] = useState<Busy>("idle");
  const [notice, setNotice] = useState<QueueNotice>({ kind: "none" });
  const [rejecting, setRejecting] = useState(false);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const inFlight = useRef(false);
  const reread = useReread();
  const defer = useDeferredSend();
  const keyOf = useDecisionKeys(version);
  const t = uk.kabinet.applications;
  const confirmed = emailStatus === "confirmed";

  const settle = (next: QueueNotice) => {
    setNotice(next);
    if (next.kind !== "failed" && next.kind !== "email_unconfirmed") reread();
  };

  const run = async (
    which: "accept" | "verify" | "reject",
    call: () => Promise<{ kind: "decided" | "already_decided" | "email_unconfirmed" }>,
  ): Promise<boolean> => {
    // A ref, not the state: two taps in one tick both read the state as idle.
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(which);
    setNotice({ kind: "none" });
    try {
      const result = await call();
      settle(
        result.kind === "decided"
          ? { kind: which === "reject" ? "rejected" : "accepted" }
          : { kind: result.kind },
      );
      return true;
    } catch (error) {
      const failure = actionFailureOf(error);
      settle(
        failure.kind === "conflict" || failure.kind === "no_answer"
          ? { kind: failure.kind }
          : { kind: "failed" },
      );
      return failure.kind !== "failed";
    } finally {
      inFlight.current = false;
      setBusy("idle");
    }
  };

  const deferDecision = (
    which: "accept" | "verify",
    message: string,
    input: Record<string, unknown>,
    call: () => Promise<{ kind: "decided" | "already_decided" | "email_unconfirmed" }>,
  ) => {
    setBusy("waiting");
    setNotice({ kind: "none" });
    defer({
      message,
      send: async () => {
        await run(which, call);
      },
      beacon: {
        procedure:
          which === "accept"
            ? "registry/applications/accept"
            : "registry/applications/acceptAndVerify",
        input,
      },
      onCancel: () => setBusy("idle"),
    });
  };

  const accept = () => {
    if (!confirmed || busy !== "idle") return;
    const input = { shelterId, expectedVersion: version, idempotencyKey: keyOf("accept") };
    deferDecision("accept", sent.accepted, input, () => client.registry.applications.accept(input));
  };

  const verify = (legalForm: QueueLegalForm) => {
    if (!confirmed || !hasLink || busy !== "idle") return;
    // One key per form: «Скасувати» then the other button is a different decision.
    const input = {
      shelterId,
      expectedVersion: version,
      idempotencyKey: keyOf(`verify:${legalForm}`),
      legalForm,
    };
    deferDecision("verify", sent.verified, input, () =>
      client.registry.applications.acceptAndVerify(input),
    );
  };

  const idle = busy === "idle";
  const buttons = verifyButtonsOf(organisationKind);
  const verifyOptions: readonly { legalForm: QueueLegalForm; label: string }[] =
    buttons.kind === "one"
      ? [{ legalForm: buttons.legalForm, label: t.verify.confirm }]
      : [
          { legalForm: "registered_ngo", label: t.verify.asNgo },
          { legalForm: "sole_proprietor", label: t.verify.asFop },
        ];
  // Why the verify buttons are inert: the email (D1), and no link to check (review, 2026-12-23).
  const verifyHints = [
    ...(confirmed ? [] : [`${shelterId}-email`]),
    ...(hasLink ? [] : [`${shelterId}-no-link`]),
  ];
  const text = queueNoticeText(notice);
  const failedAfterWindow = notice.kind === "failed" || notice.kind === "email_unconfirmed";
  return (
    <div className="flex flex-col gap-2">
      <div className={ACTIONS}>
        <Button
          aria-disabled={!confirmed || !idle || undefined}
          aria-busy={busy === "accept" || undefined}
          aria-describedby={confirmed ? undefined : `${shelterId}-email`}
          onClick={accept}
        >
          {t.accept}
        </Button>
        {verifyOptions.map((option) => (
          <Button
            key={option.legalForm}
            variant="secondary"
            aria-disabled={!confirmed || !hasLink || !idle || undefined}
            aria-busy={busy === "verify" || undefined}
            aria-describedby={verifyHints.length === 0 ? undefined : verifyHints.join(" ")}
            onClick={() => verify(option.legalForm)}
          >
            {option.label}
          </Button>
        ))}
        <Button
          variant="secondary"
          aria-disabled={!idle || undefined}
          onClick={(event) => {
            if (!idle) return;
            openerRef.current = event.currentTarget;
            setRejecting(true);
          }}
        >
          {t.reject}
        </Button>
      </div>
      {hasLink ? null : (
        <div className="flex flex-col gap-1">
          <Text id={`${shelterId}-no-link`}>{t.verify.noLink}</Text>
          <TextLink href={shelterPath(shelterId)} placement="standalone">
            {t.verify.openCard}
          </TextLink>
        </div>
      )}
      <p role="status" className={NOTICE}>
        {failedAfterWindow ? null : text}
      </p>
      {/* While the reject dialog is open it carries its own alert; one announcement, not two. */}
      {failedAfterWindow && !rejecting ? (
        <p role="alert" className={NOTICE}>
          {text}
        </p>
      ) : null}
      {rejecting ? (
        <RejectApplicationDialog
          name={name}
          busy={busy === "reject"}
          failed={notice.kind === "failed"}
          onClose={() => {
            setRejecting(false);
            const opener = openerRef.current;
            requestAnimationFrame(() => opener?.focus());
          }}
          onConfirm={async (reason) => {
            const done = await run("reject", () =>
              client.registry.applications.reject({ shelterId, expectedVersion: version, reason }),
            );
            if (done) setRejecting(false);
          }}
        />
      ) : null}
    </div>
  );
}

/** «Відхилити» with an A5 preset; the note is optional except for «Інше». */
function RejectApplicationDialog({
  name,
  busy,
  failed,
  onClose,
  onConfirm,
}: {
  name: string;
  busy: boolean;
  /** The last try was refused: the dialog stays open with the reason as chosen. */
  failed: boolean;
  onClose: () => void;
  onConfirm: (reason: ApplicationRejectionReason) => Promise<void>;
}) {
  const id = useId();
  const t = op.reasonDialog;
  const pause = uk.kabinet.profileEdit.pause;
  const [code, setCode] = useState<RejectionCode | "">("");
  const [note, setNote] = useState("");
  const reason = reasonOf(code, note);
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <Modal
      open
      title={fillTemplate(t.rejectTitle, { shelter: name })}
      closeLabel={pause.close}
      locked={busy}
      onClose={close}
    >
      <Select
        id={`${id}-code`}
        label={t.codeLabel}
        value={code}
        required
        onChange={(event) => setCode(event.target.value as RejectionCode | "")}
      >
        <option value="" disabled>
          {pause.reasonPlaceholder}
        </option>
        {APPLICATION_REJECTION_CODES.map((option) => (
          <option key={option} value={option}>
            {codeLabel(option)}
          </option>
        ))}
      </Select>
      <TextArea
        id={`${id}-note`}
        label={t.reasonLabel}
        value={note}
        required={code === "other"}
        maxLength={APPLICATION_REJECTION_NOTE_MAX_CHARACTERS}
        onChange={(event) => setNote(event.target.value)}
      />
      {failed ? (
        <p role="alert" className={NOTICE}>
          {op.errors.failed}
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-2 tablet:flex-row tablet:justify-end">
        <Button variant="secondary" onClick={close}>
          {pause.cancel}
        </Button>
        <Button
          aria-disabled={reason === null || busy || undefined}
          aria-busy={busy || undefined}
          onClick={() => {
            if (reason !== null && !busy) void onConfirm(reason);
          }}
        >
          {t.confirmReject}
        </Button>
      </div>
    </Modal>
  );
}

type DonationNotice =
  | { kind: "none" }
  | { kind: "decided"; decision: "approve" | "reject" }
  | { kind: "conflict" }
  | { kind: "link_refused"; problem: DonationUrlProblem }
  | { kind: "legal_name_missing" }
  | { kind: "no_answer" }
  | { kind: "failed" };

/**
 * A proposed donation link in the queue, decided through the existing `registry.donation.*` with
 * the version read. A link a new proposal could not be is not offered for approval (as on S4).
 * With no holder name on file «Схвалити» waits for it (owner, 2026-12-23; the server refuses too).
 * «Схвалити» waits 10 s for «Скасувати» before it is sent; «Відхилити» goes at once.
 */
export function DonationQueueDecision({
  shelterId,
  version,
  proposedUrl,
  holder,
  client = applicationsBrowserClient,
}: {
  shelterId: ShelterId;
  version: number;
  proposedUrl: string;
  holder: PendingDonationItemView["legalEntity"];
  client?: ApplicationsClient;
}) {
  const [busy, setBusy] = useState<"idle" | "waiting" | "approve" | "reject">("idle");
  const [notice, setNotice] = useState<DonationNotice>({ kind: "none" });
  const inFlight = useRef(false);
  const reread = useReread();
  const defer = useDeferredSend();
  const keyOf = useDecisionKeys(version);
  const t = op.donation;
  const problem = donationUrlProblemOf(proposedUrl);
  const missingName = holderMissingText(holder);
  const hintId = `${shelterId}-holder-missing`;

  const decide = async (decision: "approve" | "reject", idempotencyKey?: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(decision);
    setNotice({ kind: "none" });
    const input = { shelterId, expectedVersion: version };
    try {
      await (decision === "approve"
        ? client.registry.donation.approve({ ...input, idempotencyKey })
        : client.registry.donation.reject(input));
      setNotice({ kind: "decided", decision });
      reread();
    } catch (error) {
      const failure = actionFailureOf(error);
      if (failure.kind === "donation_link_refused") {
        setNotice({ kind: "link_refused", problem: failure.problem });
      } else if (failure.kind === "legal_name_missing") {
        setNotice({ kind: "legal_name_missing" });
      } else if (failure.kind === "conflict" || failure.kind === "no_answer") {
        setNotice({ kind: failure.kind });
        reread();
      } else {
        setNotice({ kind: "failed" });
      }
    } finally {
      inFlight.current = false;
      setBusy("idle");
    }
  };

  const approve = () => {
    if (busy !== "idle" || missingName !== null) return;
    const idempotencyKey = keyOf("approve");
    setBusy("waiting");
    setNotice({ kind: "none" });
    defer({
      message: uk.kabinet.applications.sent.donationApproved,
      send: () => decide("approve", idempotencyKey),
      beacon: {
        procedure: "registry/donation/approve",
        input: { shelterId, expectedVersion: version, idempotencyKey },
      },
      onCancel: () => setBusy("idle"),
    });
  };

  const status =
    notice.kind === "decided"
      ? notice.decision === "approve"
        ? t.approved
        : t.rejected
      : notice.kind === "conflict"
        ? t.conflict
        : notice.kind === "no_answer"
          ? op.errors.lostAnswer
          : null;
  const alert =
    notice.kind === "link_refused"
      ? t.cannotApprove[notice.problem]
      : notice.kind === "legal_name_missing"
        ? holderMissingTextFor(holder?.kind ?? null)
        : notice.kind === "failed"
          ? op.errors.failed
          : null;
  return (
    <div className="flex flex-col gap-2">
      {problem !== null ? <Text>{t.cannotApprove[problem]}</Text> : null}
      {problem === null && missingName !== null ? (
        <div className="flex flex-col gap-1">
          <Text id={hintId}>{missingName}</Text>
          <TextLink href={shelterPath(shelterId)} placement="standalone">
            {uk.kabinet.applications.verify.openCard}
          </TextLink>
        </div>
      ) : null}
      <div className={ACTIONS}>
        {problem === null ? (
          <Button
            aria-disabled={busy !== "idle" || missingName !== null || undefined}
            aria-busy={busy === "approve" || undefined}
            aria-describedby={missingName === null ? undefined : hintId}
            onClick={approve}
          >
            {t.approve}
          </Button>
        ) : null}
        <Button
          variant="secondary"
          aria-disabled={busy !== "idle" || undefined}
          aria-busy={busy === "reject" || undefined}
          onClick={() => {
            if (busy === "idle") void decide("reject");
          }}
        >
          {t.reject}
        </Button>
      </div>
      <p role="status" className={NOTICE}>
        {status}
      </p>
      {alert !== null ? (
        <p role="alert" className={NOTICE}>
          {alert}
        </p>
      ) : null}
    </div>
  );
}
