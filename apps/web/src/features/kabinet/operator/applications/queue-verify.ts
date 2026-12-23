import type { OrganisationKind, ShelterLegalEntity } from "@opika/domain";

/** How long a queue decision waits for «Скасувати» before anything is sent (owner, 2026-12-22). */
export const UNDO_WINDOW_MS = 10_000;

export type QueueLegalForm = ShelterLegalEntity["kind"];

/**
 * The one-click verify buttons a row offers, from «Хто ви» (owner, 2026-12-23): a fund or a public
 * organisation is a registered NGO and either kind of volunteer an initiative, one button each;
 * «Притулок» or nothing chosen could be an NGO or a ФОП (there is no ФОП kind), so both are
 * offered side by side and the click is the choice.
 */
export type VerifyButtons = { kind: "one"; legalForm: QueueLegalForm } | { kind: "ngo_or_fop" };

export function verifyButtonsOf(kind: OrganisationKind | null): VerifyButtons {
  switch (kind) {
    case "charity_fund":
    case "public_organisation":
      return { kind: "one", legalForm: "registered_ngo" };
    case "volunteer_initiative":
    case "individual_volunteer":
      return { kind: "one", legalForm: "unregistered_initiative" };
    case "shelter":
    case null:
      return { kind: "ngo_or_fop" };
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled kind; unreachable at runtime */
    default: {
      const unreachable: never = kind;
      return unreachable;
    }
  }
}
