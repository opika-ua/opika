import type { OrganisationKind, ShelterId } from "@opika/domain";
import { EMPTY_DATE } from "../../../../ui/date-field";
import {
  type CreateField,
  type CreateFieldError,
  type LegalForm,
  type LegalKind,
  legalEntityOf,
} from "../create/create-input";
import { trimmedOrNull } from "../evidence-editor/evidence-rows";
import type { ApplicationsClient } from "./applications-client";

/** How long a queue decision waits for «Скасувати» before anything is sent (owner, 2026-12-22). */
export const UNDO_WINDOW_MS = 10_000;

/**
 * The legal form the row starts with, from «Хто ви» (owner, 2026-12-22): a fund or a public
 * organisation is a registered NGO, either kind of volunteer an initiative; «Притулок» or nothing
 * chosen starts with no form, so the operator picks one.
 */
export function legalKindOfOrganisation(kind: OrganisationKind | null): LegalKind | null {
  switch (kind) {
    case "charity_fund":
    case "public_organisation":
      return "registered_ngo";
    case "volunteer_initiative":
    case "individual_volunteer":
      return "unregistered_initiative";
    case "shelter":
    case null:
      return null;
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled kind; unreachable at runtime */
    default: {
      const unreachable: never = kind;
      return unreachable;
    }
  }
}

/** The row's form: S2's legal fields, the street, and the open-sources tick. */
export type VerifyForm = {
  legal: LegalForm;
  street: string;
  openSourcesChecked: boolean;
};

export const verifyFormOf = (kind: OrganisationKind | null, name: string): VerifyForm => ({
  legal: {
    kind: legalKindOfOrganisation(kind),
    legalName: name,
    edrpou: "",
    registeredAt: EMPTY_DATE,
    contactPersonName: "",
  },
  street: "",
  openSourcesChecked: false,
});

export type VerifyInput = Parameters<
  ApplicationsClient["registry"]["applications"]["acceptAndVerify"]
>[0];

export type VerifyFieldErrors = Partial<Record<CreateField | "street", CreateFieldError>>;

/**
 * The form as `acceptAndVerify`'s input, or each field's message code (S2's own checks). An
 * initiative has no input: it is verified on the card. The tick is the submit's own gate.
 */
export function verifyInputOf(
  form: VerifyForm,
  ref: { shelterId: ShelterId; expectedVersion: number; idempotencyKey: string },
):
  | { kind: "ok"; input: VerifyInput }
  | { kind: "invalid"; errors: VerifyFieldErrors }
  | { kind: "initiative" } {
  if (form.legal.kind === "unregistered_initiative") return { kind: "initiative" };
  const errors: VerifyFieldErrors = {};
  const legal = legalEntityOf(form.legal, errors);
  const street = trimmedOrNull(form.street);
  if (street === null) errors.street = "required";
  if (legal.kind !== "ok" || street === null) return { kind: "invalid", errors };
  const entity = legal.legalEntity;
  const base = { ...ref, street, openSourcesChecked: form.openSourcesChecked };
  switch (entity.kind) {
    case "registered_ngo":
      // `legalEntityOf` took the date from a complete one, so the field holds it.
      if (form.legal.registeredAt.kind !== "date") return { kind: "invalid", errors };
      return {
        kind: "ok",
        input: {
          ...base,
          legalEntity: {
            kind: entity.kind,
            legalName: entity.legalName,
            edrpou: entity.edrpou,
            registeredOn: form.legal.registeredAt.date,
          },
        },
      };
    case "sole_proprietor":
      return {
        kind: "ok",
        input: {
          ...base,
          legalEntity: { kind: entity.kind, legalName: entity.legalName, edrpou: entity.edrpou },
        },
      };
    case "unregistered_initiative":
      return { kind: "initiative" };
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled kind; unreachable at runtime */
    default: {
      const unreachable: never = entity;
      return unreachable;
    }
  }
}
