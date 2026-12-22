import { z } from "zod";
import { ORGANISATION_KINDS, type OrganisationKind } from "../core";

export { ORGANISATION_KINDS, type OrganisationKind };
export const OrganisationKindSchema = z.enum(ORGANISATION_KINDS);
