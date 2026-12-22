import type { GalleryOrganisationCounts } from "@opika/contracts";
import { pluralizeUk, type ShelterId } from "@opika/domain";
import { fillTemplate, uk } from "@opika/i18n";
import { WORDMARK } from "../../brand";

/** A piece of the sentence: running text, or an organisation's name that links to its page. */
export type CityOrganisationsPart =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "organisation"; readonly shelterId: ShelterId; readonly name: string };

const ORGANISATIONS_SLOT = "{organisations}";

/**
 * The city page's organisations sentence from its own animals: how many, from how many
 * organisations, and every one of them by name in the order given (most animals first, then by
 * name). `null` when nothing is listed: there is nothing true to say.
 */
export function cityOrganisationsParts(
  cityName: string,
  organisations: GalleryOrganisationCounts,
): CityOrganisationsPart[] | null {
  if (organisations.length === 0) return null;
  const count = organisations.reduce((sum, organisation) => sum + organisation.count, 0);
  const filled = fillTemplate(uk.cityPage.organisations, {
    city: cityName,
    site: WORDMARK,
    count: String(count),
    animalWord: pluralizeUk(count, uk.filters.animalWord),
    organisationCount: String(organisations.length),
    organisationWord: pluralizeUk(organisations.length, uk.cityPage.organisationWord),
  });
  const [before = "", after = ""] = filled.split(ORGANISATIONS_SLOT);
  const names = organisations.flatMap((organisation, index): CityOrganisationsPart[] => [
    ...(index > 0 ? [{ kind: "text", text: ", " } as const] : []),
    { kind: "organisation", shelterId: organisation.shelterId, name: organisation.displayName },
  ]);
  return [{ kind: "text", text: before }, ...names, { kind: "text", text: after }];
}
