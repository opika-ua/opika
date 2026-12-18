import type { Reasoned } from "./ratchet";

/**
 * Raw hex colours in code. Colour belongs in the tokens in `app/globals.css`; each entry here is
 * a value that has no token yet, with a ceiling that can only go down.
 */
export const RAW_HEX: Readonly<Record<string, Reasoned>> = {
  "kabinet/confirm-route.ts": {
    max: 5,
    reason:
      "Serves a standalone HTML page from a route handler: inline <style>, no Tailwind, no tokens.",
  },
  "features/seasonal/SantaHat.tsx": {
    max: 1,
    reason:
      "The seasonal Santa-hat red: not a brand colour (the palette has none), and it goes away with features/seasonal.",
  },
  "seo/og-image.tsx": {
    max: 7,
    reason:
      "The link-preview image is drawn by satori outside the DOM: no CSS variables, so the brand tokens are repeated as literals.",
  },
};

/**
 * Files outside the kabinet that may import kabinet modules (guard 8, `kabinet-entry.ts`); a key
 * ending in "/" covers a folder. Everything else imports only `KabinetEntryLink`.
 */
export const KABINET_IMPORTERS: Readonly<Record<string, string>> = {
  "app/api/":
    "Route handlers (auth, cron, the kabinet RPC): they answer requests and render no page.",
  "api/":
    "Server env checks, the session check and the public RPC's origin check: no page, no navigation.",
  "proxy.ts":
    "The request gate: the kabinet's page limits and the token pages' no-store; it renders nothing.",
  "security-headers.ts":
    "The response headers: hashes the email-link pages' inline script for the kabinet's CSP (audit B1); no page, no navigation.",
  "features/registration/register-shelter.ts":
    "The registration server action: creates the account with the kabinet's Better Auth, database and mail; it returns where to go and never navigates into /kabinet itself (the no-JS 303 aside).",
  "features/registration/registration-viewer.ts":
    "/prytulkam's card for someone signed in (A2–A4): reads the session and role, server-side and only with the cookie present; no navigation.",
  "features/chrome/kabinet-signed-in.ts":
    "The session cookie's name, read server-side for the header's signed-in hint; no navigation.",
};

/** Raw `<img>`. Photos go through `next/image` and its R2 loader (`ui/Photo` once it exists). */
export const RAW_IMG: Readonly<Record<string, Reasoned>> = {
  "seo/og-image.tsx": {
    max: 3,
    reason: "satori (next/og) renders plain img elements only; next/image does not exist there.",
  },
  "photo-picture.tsx": {
    max: 1,
    reason:
      "next/image renders no <picture>; the AVIF form's <img> spreads getImageProps, so the R2 loader and sizes still apply.",
  },
};
