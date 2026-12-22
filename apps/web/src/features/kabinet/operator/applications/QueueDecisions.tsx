"use client";

import "../../../../zod-client-config";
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
import { DateField } from "../../../../ui/DateField";
import { Checkbox, FieldError, Radio, Select, TextArea, TextField } from "../../../../ui/form";
import { Modal } from "../../../../ui/Modal";
import { Text } from "../../../../ui/Text";
import { TextLink } from "../../../../ui/TextLink";
import { type ToastHandle, useToast } from "../../../../ui/Toast";
import { DATE_FIELD_LABELS, typedDateMessage } from "../../shared/kabinet-date";
import { actionFailureOf } from "../actions/action-result";
import { ACTIONS, NOTICE } from "../actions/styles";
import { type CreateFieldError, LEGAL_KINDS, type LegalForm } from "../create/create-input";
import { shelterPath } from "../list-params";
import { type ApplicationsClient, applicationsBrowserClient } from "./applications-client";
import {
  UNDO_WINDOW_MS,
  type VerifyFieldErrors,
  type VerifyForm,
  verifyFormOf,
  verifyInputOf,
} from "./queue-verify";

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
 * The request a deferred decision makes, once. A tab that closes or hides sends it with
 * `navigator.sendBeacon` (the same body, so the same idempotency key); a refused beacon falls back
 * to a keepalive fetch of the same envelope.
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
 * The toast leaving on its own (or by its ✕) sends; «Скасувати» sends nothing, ever. A tab that
 * hides or closes in the window, or this row leaving the page, sends by beacon instead. Each
 * decision is sent at most once, by whichever comes first.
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
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leave();
    };
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", onVisibility);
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
 * «Схвалити», «Схвалити й підтвердити» and «Відхилити» on one application card. Both approvals
 * stay focusable but do nothing until the email is confirmed (the server refuses them too). Each
 * carries the version the card was read at, so an applicant's edit since is CONFLICT and the page
 * is read again. The two approvals wait 10 s for «Скасувати» before anything is sent.
 */
export function ApplicationDecision({
  shelterId,
  version,
  name,
  emailStatus,
  organisationKind,
  link,
  cityName,
  today,
  client = applicationsBrowserClient,
}: {
  shelterId: ShelterId;
  version: number;
  name: string;
  emailStatus: EmailStatus;
  organisationKind: OrganisationKind | null;
  /** The application's own link, the page the open-sources tick vouches for; null if none. */
  link: string | null;
  cityName: string | null;
  /** Today's Kyiv calendar date, the registration date's upper bound. */
  today: string;
  client?: ApplicationsClient;
}) {
  const [busy, setBusy] = useState<Busy>("idle");
  const [notice, setNotice] = useState<QueueNotice>({ kind: "none" });
  const [rejecting, setRejecting] = useState(false);
  const [verifying, setVerifying] = useState(false);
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

  const idle = busy === "idle";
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
        <Button
          variant="secondary"
          aria-expanded={verifying}
          aria-controls={`${shelterId}-verify`}
          aria-disabled={!confirmed || undefined}
          aria-describedby={confirmed ? undefined : `${shelterId}-email`}
          onClick={() => {
            if (confirmed) setVerifying((open) => !open);
          }}
        >
          {t.verify.open}
        </Button>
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
      {verifying && confirmed ? (
        <VerifyApplicationForm
          id={`${shelterId}-verify`}
          shelterId={shelterId}
          name={name}
          organisationKind={organisationKind}
          link={link}
          cityName={cityName}
          today={today}
          busy={!idle}
          sending={busy === "verify"}
          onSubmit={(form) => {
            if (!idle) return;
            const checked = verifyInputOf(form, {
              shelterId,
              expectedVersion: version,
              idempotencyKey: keyOf("verify"),
            });
            if (checked.kind !== "ok") return checked;
            const input = checked.input;
            deferDecision("verify", sent.verified, input, () =>
              client.registry.applications.acceptAndVerify(input),
            );
            return checked;
          }}
        />
      ) : null}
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

const fieldMessage = (error: CreateFieldError | undefined): string | null => {
  if (error === undefined) return null;
  if (error === "dateIncomplete" || error === "dateNoSuchDate") return typedDateMessage(error);
  return error === "nameTooLong" || error === "emailFormat" || error === "descriptionTooLong"
    ? null
    : op.create.errors[error];
};

/**
 * The row's verify form (owner, 2026-12-22), opened below the buttons with no card or dialog. The
 * submit is last, so a phone never scrolls up to reach it, and stays inert until the open sources
 * are ticked. An initiative gets the note and the card link instead: it needs a reference or an
 * ongoing-work record (§6 a′), which the row does not take.
 */
function VerifyApplicationForm({
  id,
  shelterId,
  name,
  organisationKind,
  link,
  cityName,
  today,
  busy,
  sending,
  onSubmit,
}: {
  id: string;
  shelterId: ShelterId;
  name: string;
  organisationKind: OrganisationKind | null;
  link: string | null;
  cityName: string | null;
  today: string;
  busy: boolean;
  sending: boolean;
  onSubmit: (form: VerifyForm) => ReturnType<typeof verifyInputOf> | undefined;
}) {
  const t = uk.kabinet.applications.verify;
  const create = op.create;
  const profile = uk.kabinet.profile;
  const [form, setForm] = useState<VerifyForm>(() => verifyFormOf(organisationKind, name));
  const [errors, setErrors] = useState<VerifyFieldErrors>({});
  const setLegal = (patch: Partial<LegalForm>) =>
    setForm((current) => ({ ...current, legal: { ...current.legal, ...patch } }));
  const legalKind = form.legal.kind;
  const ready = form.openSourcesChecked && link !== null && !busy;

  return (
    <form
      id={id}
      noValidate
      aria-labelledby={`${id}-legal`}
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) return;
        const checked = onSubmit(form);
        setErrors(checked?.kind === "invalid" ? checked.errors : {});
      }}
    >
      <Text look="label" id={`${id}-legal`}>
        {create.legalTitle}
      </Text>
      <div
        role="radiogroup"
        aria-labelledby={`${id}-legal`}
        className="flex min-w-0 flex-col gap-2"
      >
        {LEGAL_KINDS.map((kind) => (
          <Radio
            key={kind}
            label={create.legalKind[kind]}
            name={`${id}-legal-kind`}
            value={kind}
            checked={legalKind === kind}
            onChange={() => setLegal({ kind })}
            aria-invalid={errors.legalKind !== undefined ? true : undefined}
          />
        ))}
      </div>
      {errors.legalKind !== undefined ? (
        <FieldError id={`${id}-legal-error`}>{create.errors.required}</FieldError>
      ) : null}
      {legalKind === "unregistered_initiative" ? (
        <div className="flex flex-col gap-2">
          <Text>{t.initiativeNote}</Text>
          <TextLink href={shelterPath(shelterId)} placement="standalone">
            {t.openCard}
          </TextLink>
        </div>
      ) : (
        <>
          <TextField
            id={`${id}-legal-name`}
            label={profile.legalName}
            type="text"
            autoComplete="off"
            required
            value={form.legal.legalName}
            onChange={(event) => setLegal({ legalName: event.target.value })}
            error={fieldMessage(errors.legalName)}
          />
          <TextField
            id={`${id}-edrpou`}
            label={profile.edrpou}
            hint={create.errors.edrpouFormat}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            required
            value={form.legal.edrpou}
            onChange={(event) => setLegal({ edrpou: event.target.value })}
            error={fieldMessage(errors.edrpou)}
          />
          {legalKind === "registered_ngo" ? (
            <DateField
              id={`${id}-registered-at`}
              legend={create.registeredAt}
              labels={DATE_FIELD_LABELS}
              today={today}
              required
              value={form.legal.registeredAt}
              onChange={(registeredAt) => setLegal({ registeredAt })}
              error={fieldMessage(errors.registeredAt)}
            />
          ) : null}
          <div className="flex flex-col gap-1">
            <Text look="label">{create.city}</Text>
            <Text>{cityName ?? uk.kabinet.profileNotRecorded}</Text>
          </div>
          <TextField
            id={`${id}-street`}
            label={create.address.line1}
            type="text"
            autoComplete="off"
            required
            value={form.street}
            onChange={(event) => setForm((current) => ({ ...current, street: event.target.value }))}
            error={fieldMessage(errors.street)}
          />
          <div className="flex flex-col gap-1">
            <Checkbox
              label={t.openSourcesChecked}
              checked={form.openSourcesChecked}
              disabled={link === null}
              onChange={(event) =>
                setForm((current) => ({ ...current, openSourcesChecked: event.target.checked }))
              }
            />
            {link === null ? (
              <Text look="label">
                {uk.registration.link.label}: {uk.kabinet.profileNotRecorded}
              </Text>
            ) : (
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="w-fit break-all text-label text-ink underline underline-offset-4 focus-ring"
              >
                {link}
              </a>
            )}
          </div>
          <Button
            type="submit"
            aria-disabled={!ready || undefined}
            aria-busy={sending || undefined}
          >
            {t.submit}
          </Button>
        </>
      )}
    </form>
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
  | { kind: "no_answer" }
  | { kind: "failed" };

/**
 * A proposed donation link in the queue, decided through the existing `registry.donation.*` with
 * the version read. A link a new proposal could not be is not offered for approval (as on S4).
 * «Схвалити» waits 10 s for «Скасувати» before it is sent; «Відхилити» goes at once.
 */
export function DonationQueueDecision({
  shelterId,
  version,
  proposedUrl,
  client = applicationsBrowserClient,
}: {
  shelterId: ShelterId;
  version: number;
  proposedUrl: string;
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
    if (busy !== "idle") return;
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
      : notice.kind === "failed"
        ? op.errors.failed
        : null;
  return (
    <div className="flex flex-col gap-2">
      {problem !== null ? <Text>{t.cannotApprove[problem]}</Text> : null}
      <div className={ACTIONS}>
        {problem === null ? (
          <Button
            aria-disabled={busy !== "idle" || undefined}
            aria-busy={busy === "approve" || undefined}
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
