import type { GalleryOrganisationCounts } from "@opika/contracts";
import { pluralizeUk, type ShelterId } from "@opika/domain";
import { fillTemplate, uk } from "@opika/i18n";
import { WORDMARK } from "../../brand";

/** The intro names this many organisations; the rest are «та ще {k}» (owner, 2026-12-21). */
export const INTRO_NAMED_ORGANISATIONS = 5;

/** A piece of the intro: running text, or an organisation's name that links to its page. */
export type CityIntroPart =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "organisation"; readonly shelterId: ShelterId; readonly name: string };

const ORGANISATIONS_SLOT = "{organisations}";

/**
 * The city page's intro from its own animals: how many, from how many organisations, and the
 * first five of those by name, in the order given (most animals first, then by name). `null`
 * when nothing is listed: there is nothing true to say.
 */
export function cityIntroParts(
  cityName: string,
  organisations: GalleryOrganisationCounts,
): CityIntroPart[] | null {
  if (organisations.length === 0) return null;
  const count = organisations.reduce((sum, organisation) => sum + organisation.count, 0);
  const filled = fillTemplate(uk.cityPage.intro, {
    city: cityName,
    site: WORDMARK,
    count: String(count),
    animalWord: pluralizeUk(count, uk.filters.animalWord),
    organisationCount: String(organisations.length),
    organisationWord: pluralizeUk(organisations.length, uk.cityPage.organisationWord),
  });
  const [before = "", after = ""] = filled.split(ORGANISATIONS_SLOT);
  const named = organisations.slice(0, INTRO_NAMED_ORGANISATIONS);
  const rest = organisations.length - named.length;
  const names = named.flatMap((organisation, index): CityIntroPart[] => [
    ...(index > 0 ? [{ kind: "text", text: ", " } as const] : []),
    { kind: "organisation", shelterId: organisation.shelterId, name: organisation.displayName },
  ]);
  const more: CityIntroPart[] =
    rest > 0
      ? [{ kind: "text", text: ` ${fillTemplate(uk.cityPage.more, { count: String(rest) })}` }]
      : [];
  return [{ kind: "text", text: before }, ...names, ...more, { kind: "text", text: after }];
}
