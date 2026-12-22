import { pluralizeUk } from "@opika/domain/core";
import { ukPublic as uk } from "@opika/i18n/public";

/**
 * Composes the two result-count sentences `packages/i18n`'s templates
 * cannot finish on their own - a template can hold static text around a
 * slot, but only code can pick which Ukrainian noun form belongs in it.
 * Two functions, not one, because the sheet and the rail use genuinely
 * different sentences (`docs/design/README.md`, "03 · Фільтри" vs "Rail,
 * count, sort"), not the same one reused at two widths.
 */

/** Both sentences open with «Знайдено», which governs the accusative. Agrees for 1, 2, 5, 11, 21 and 22 (`gallery-copy.test.ts`). */
const animalWordAccusative = (count: number) => pluralizeUk(count, uk.filters.animalWordAccusative);
const organisationWordLocative = (count: number) =>
  pluralizeUk(count, uk.filters.organisationWordLocative);

/**
 * «Знайдено {count} тварин. Організацій у цьому місті: {n}.» with a city selected. With none
 * («Усі міста», the sheet's default) the count spans every city, so the rail's wording instead.
 */
export function sheetResultCount(
  count: number,
  organisationCount: number,
  cityConstrained: boolean,
): string {
  const template = cityConstrained ? uk.filters.resultCount : uk.filters.resultCountAnyCity;
  return template
    .replace("{count}", String(count))
    .replace("{animalWord}", animalWordAccusative(count))
    .replace("{organisationCount}", String(organisationCount))
    .replace("{organisationWord}", organisationWordLocative(organisationCount));
}

/** «Знайдено {count} тварин у {n} організаціях» */
export function railResultCount(count: number, organisationCount: number): string {
  return uk.filters.resultCountRail
    .replace("{count}", String(count))
    .replace("{animalWord}", animalWordAccusative(count))
    .replace("{organisationCount}", String(organisationCount))
    .replace("{organisationWord}", organisationWordLocative(organisationCount));
}

/** "Показати {count}" */
export function showCountLabel(count: number): string {
  return uk.filters.showCount.replace("{count}", String(count));
}

/** "Показати 14 тварин": the sheet's apply button; `{animalWord}` is the accusative the sentences above use. */
export function showAnimalsLabel(count: number): string {
  return uk.filters.showAnimals
    .replace("{count}", String(count))
    .replace("{animalWord}", animalWordAccusative(count));
}
