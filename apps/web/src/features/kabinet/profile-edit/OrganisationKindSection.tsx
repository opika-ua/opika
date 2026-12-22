"use client";

import "../../../zod-client-config";
import type { KabinetShelterView } from "@opika/contracts";
import { ORGANISATION_KINDS, type OrganisationKind } from "@opika/domain";
import { uk } from "@opika/i18n";
import { useId, useState } from "react";
import { FormSection } from "../../../ui/FormSection";
import { Select } from "../../../ui/form";
import { type SectionResult, useSectionControls } from "../shared/page-save";
import { useUnsavedChanges } from "../shared/unsaved-changes";
import type { WriteResult } from "../shared/write-result";

const isKind = (value: string): value is OrganisationKind =>
  (ORGANISATION_KINDS as readonly string[]).includes(value);

/**
 * «Хто ви» (owner, 2026-12-22): instant on save and logged in the operator's history. Once chosen
 * it can be changed but not cleared, so «Оберіть» is offered only while nothing is chosen.
 */
export function OrganisationKindSection({
  organisationKind,
  save,
  reload,
}: {
  organisationKind: OrganisationKind | null;
  save: (next: OrganisationKind) => Promise<WriteResult>;
  reload: () => Promise<KabinetShelterView | null>;
}) {
  const id = useId();
  const fieldId = `${id}-organisation-kind`;
  const [base, setBase] = useState(organisationKind);
  const [value, setValue] = useState<OrganisationKind | null>(organisationKind);
  const dirty = value !== null && value !== base;
  useUnsavedChanges("organisationKind", dirty);

  const reset = (to: OrganisationKind | null) => {
    setBase(to);
    setValue(to);
  };
  const focusField = () => document.getElementById(fieldId)?.focus();

  const onSave = async (): Promise<SectionResult> => {
    if (value === null) return { kind: "ok" };
    const result = await save(value);
    if (result.kind === "ok") {
      reset(result.view.organisationKind);
      return { kind: "ok" };
    }
    if (result.kind === "no_answer") {
      // The answer was lost; the stored kind says whether it landed (inbox K4-T16).
      const view = await reload();
      if (view !== null && view.organisationKind === value) {
        reset(view.organisationKind);
        return { kind: "ok" };
      }
      return { kind: "failed" };
    }
    return result.kind === "conflict" ? { kind: "conflict" } : { kind: "failed" };
  };

  const onReload = async () => {
    const view = await reload();
    if (view !== null) reset(view.organisationKind);
  };
  useSectionControls("organisationKind", dirty, {
    save: onSave,
    cancel: () => reset(base),
    reload: () => void onReload(),
    focusProblem: focusField,
  });

  const t = uk.kabinet.organisationKind;
  return (
    <FormSection id="organisationKind" title={t.label} titleless>
      <Select
        id={fieldId}
        label={t.label}
        value={value ?? ""}
        onChange={(event) => {
          const next = event.target.value;
          if (isKind(next)) setValue(next);
        }}
      >
        {base === null ? (
          <option value="" disabled>
            {t.empty}
          </option>
        ) : null}
        {ORGANISATION_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {t.options[kind]}
          </option>
        ))}
      </Select>
    </FormSection>
  );
}
