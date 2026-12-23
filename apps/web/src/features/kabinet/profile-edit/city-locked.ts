import { uk } from "@opika/i18n";

/**
 * What a shelter reads when its city is locked (CITY_LOCKED): by status once verified (owner,
 * 2026-12-23), and by recorded premises before that (D4). One sentence for both; the operator's
 * contact link follows it wherever it is shown.
 */
export const cityLockedMessage = (): string => uk.kabinet.profileEdit.identity.cityLocked;
