/**
 * The product's name, in one place. App-level config, not `packages/i18n`/domain/contracts:
 * it is the same in every locale (CLAUDE.md, "the name is final: keep it out of the domain").
 */
export const WORDMARK = "Opika";

/** The Cyrillic spelling people also search for: `alternateName` of WebSite (Google site names) and Organization. */
export const WORDMARK_CYRILLIC = "Опіка";

/**
 * The fixed public domain for `metadataBase` and canonicals. A literal, never `VERCEL_URL`
 * (owner, 2026-10-26): a canonical must name the real domain on every deploy, preview included.
 */
export const SITE_ORIGIN = "https://opika.org.ua";

/**
 * The subject only, no brand: the root layout's default title (a route with no title of its own,
 * all noindex) and, through `titled()`, the default link preview and the PWA name.
 */
export const SITE_TITLE = "Собаки й коти з притулків України";

/**
 * Where a shelter reaches the operator (handoff §11.10): the registration form's «Хочете, щоб я
 * допоміг?» line, «Це не я»'s answer, and the new-application email's recipient.
 */
export const OPERATOR_CONTACT = {
  email: "hello@opika.org.ua",
  telegram: "@oleshaz",
  telegramUrl: "https://t.me/oleshaz",
} as const;

/** The project's own Instagram (owner, 2026-11-20), linked from the site footer. A proper name, not copy. */
export const INSTAGRAM = {
  label: "Instagram",
  url: "https://www.instagram.com/opika.ua/",
} as const;

/** The separator is an en dash (owner, 2026-10-26), pinned by `no-em-en-dash.test.ts`. */
export const TITLE_TEMPLATE = `%s – ${WORDMARK}`;

/** `openGraph.title` is never auto-templated by Next, unlike the HTML `<title>` tag. */
export function titled(subject: string): string {
  return TITLE_TEMPLATE.replace("%s", subject);
}
