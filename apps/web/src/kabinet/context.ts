import type { Database } from "@opika/db";
import type { LocationPrivacyPolicy } from "@opika/domain";
import type { RateLimiter } from "../api/rate-limit";
import type { ShelterWritePolicy } from "./access";
import type { KabinetPrincipal } from "./actor";
import type { InvitationSender } from "./email-senders";
import type { InvitePasswords } from "./invite-password";
import type { ShelterNotifier } from "./notify/intents";
import type { PhotoUploads } from "./photo-uploads";
import type { TransactionalMail } from "./registration/registration-mail";

/**
 * What every kabinet request starts with, before access is decided. `now`
 * and `newId` are injected so handlers stay deterministic under test, the
 * same "`now` is a parameter" rule the domain follows.
 */
export type KabinetContext = {
  db: Database;
  now: Date;
  newId: () => string;
  principal: KabinetPrincipal;
  /** `CURSOR_HMAC_SECRET`, injected rather than read in a handler. */
  cursorSecret: string;
  /** The history actor label for the operator (`operatorDisplayName`, RS-Q2). */
  operatorDisplayName: string;
  /**
   * The keyed location policy (`LOCATION_HMAC_SECRET`), or null when the key
   * isn't configured. The route answers 503 to every `registry.*` call then
   * (RG-Q10), so a registry handler never sees null.
   */
  locationPolicy: LocationPrivacyPolicy | null;
  /** Set-Cookie values the route appends to the response (support mode's cookie). */
  setCookies: string[];
  /** The request's Cookie header, for leaving support mode. */
  cookieHeader: string | null;
  /** `__Host-` cookies and Secure only in production. */
  production: boolean;
  /** How an invitee hears of an invitation (IN-Q3); its outcome goes back to the operator (IN-E7). */
  invites: InvitationSender;
  /** The origin emailed links point at (`BETTER_AUTH_URL`), the same one the magic link uses. */
  linkBaseURL: string;
  /** `SHELTER_WRITE_POLICY`, on the served route, the `/kabinet` pages and every test. */
  shelterWrites: ShelterWritePolicy;
  /** Where `shelter.photos.add` stores, or why it can't on this deployment (P-Q10). */
  photoUploads: PhotoUploads;
  /**
   * `shelter.cities.search`'s own per-person limit (`CITY_SEARCH_RATE_LIMITS`). The served route
   * always sets it; an in-process page client, which never searches, leaves it out and is refused.
   */
  citySearchLimiter?: RateLimiter;
  /**
   * What the invitation link's «Створіть пароль» needs (PW-2): on for the served route, off
   * (`INVITE_PASSWORDS_OFF`) for in-process page clients, which never call it.
   */
  invitePasswords: InvitePasswords;
  /**
   * Hands a committed write's history lines to the notification mails (`notify/`). Only the
   * served route sets it, so in-process page clients and tests send nothing unless they ask to.
   */
  notify?: ShelterNotifier;
  /**
   * Expires the «Уже вдома» footer check after a write that can change who the page shows. Only
   * the served route sets it (`revalidateTag`); in-process page clients and tests leave it out.
   */
  showcaseChanged?: () => void;
  /**
   * The queue's decision emails, through the same sender as registration's. Its own field, not
   * implied by `notify`: the served route passes it; null (page clients, most tests) mails nobody.
   */
  transactionalMail: TransactionalMail | null;
};
