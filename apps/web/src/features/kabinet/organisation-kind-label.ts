import type { OrganisationKind } from "@opika/domain";
import { uk } from "@opika/i18n";

const t = uk.kabinet.organisationKind;

/** «Хто ви» as the kabinet and the operator read it; «Не вказано» while none is chosen. */
export const organisationKindLabel = (kind: OrganisationKind | null): string =>
  kind === null ? t.notChosen : t.options[kind];

/** The operator's read-only line: «Тип організації: …». */
export const operatorOrganisationKindLine = (kind: OrganisationKind | null): string =>
  `${uk.kabinet.operator.organisationKind}: ${organisationKindLabel(kind)}`;
