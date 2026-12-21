import { fillTemplate, uk } from "@opika/i18n";
import { withoutTrailingPeriod } from "../../seo-text";

/** A place name can end in «обл.»; the template's own full stop must not double it. */
export const cityPageIntro = (cityName: string): string =>
  fillTemplate(uk.cityPage.intro, { city: withoutTrailingPeriod(cityName) });
