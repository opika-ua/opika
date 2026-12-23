import { holderNameOf, type ShelterLegalEntity } from "@opika/domain";
import { uk } from "@opika/i18n";

const t = uk.kabinet.operator.donation;

type Kind = ShelterLegalEntity["kind"];

/** The name to record first, by form: the server's `LEGAL_NAME_MISSING` reads the same. */
export const holderMissingTextFor = (kind: Kind | null): string =>
  kind === "unregistered_initiative" ? t.contactPersonMissing : t.legalNameMissing;

/**
 * What a donation link waits for before it can be approved (owner, 2026-12-23): a registered
 * form's legal name, an initiative's contact person. Null when the name is on file.
 */
export function holderMissingText(
  holder: { kind: Kind; name: string | null } | null,
): string | null {
  if (holder !== null && holder.name !== null) return null;
  return holderMissingTextFor(holder?.kind ?? null);
}

/** The same, from the stored legal entity S4 reads. */
export const holderMissingTextOf = (legalEntity: ShelterLegalEntity | null): string | null =>
  holderMissingText(
    legalEntity === null ? null : { kind: legalEntity.kind, name: holderNameOf(legalEntity) },
  );
