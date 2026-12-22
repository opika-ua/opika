import type { Database } from "@opika/db";
import { createRouterClient } from "@orpc/server";
import type { AppContext } from "./context";
import { router } from "./router";

/**
 * The subset of the router a Server Component may call, built by `pick`.
 *
 * Not the whole `router`, and not `Omit<typeof router, "session">`, for the
 * same reason public views are picked rather than omitted: an omission is
 * allow-by-default, so a procedure added to the router later would become
 * callable on this path silently.
 *
 * What makes that unsafe here specifically: this path discards `setCookies`.
 * A Server Component cannot write a cookie, so any procedure that queues one
 * would appear to succeed while its Set-Cookie was dropped on the floor.
 * `session.bootstrap` is that procedure today - it inserts an adopter row and
 * a session row *before* queueing the cookie, so calling it from a Server
 * Component would mint an orphan adopter on every render and report success.
 * docs/gallery-contract-decisions.md §5 asserts "nothing on this path mints or
 * reads a session"; leaving it out of this object is what makes that a fact
 * about the type rather than a convention someone has to remember.
 *
 * Read-only by construction as a consequence: `animals.reveal` needs
 * an `adopterId` this path never has, so it does not belong here either.
 *
 * Trimmed to what a real Server Component actually calls today - `cities.byIds` and
 * `cities.resolveTokens` (place names and URL tokens, never the full list), `regions.list`, `gallery.list` (the E1 grid), `gallery.relaxationCounts`
 * (V2's no-match state, `apps/web/src/features/gallery/NoMatch.tsx`),
 * `animals.byId` and `shelters.byId` (F1's detail page, both read-only with
 * no `adopterId` involved) - not to what a later phase will eventually want.
 * `animals.byId`/`shelters.byId` land here
 * instead, in the same commit that starts calling them, because the detail
 * page genuinely is server-rendered.
 *
 * `relaxationCounts` is safe on this path for the same reason `gallery.list`
 * is: read-only, filters-only input, no `adopterId` or cookie involved.
 * `animals.byId`/`shelters.byId` are the same shape of safe: public
 * projections, no `adopterId` read or written. `animals.reveal` is not
 * here and must not be - it needs a real `adopterId` this path never has
 * (see `apps/web/src/api/browser-client.ts` for where the reveal flow's
 * client-side caller lives).
 *
 * `animals.neighbours` (pet card PR 5, built server-side in PR #217 but
 * never exposed on any client until now) joins the list for the gallery's
 * animal overlay (`app/tvaryny/@preview/(.)[animalId]/page.tsx`, itself a
 * Server Component): the same shape of safe as `byId`/`relaxationCounts` -
 * filters/sort input only, no `adopterId`, nothing written.
 *
 * `gallery.facetCounts` (the filter selectors' counts) is the same shape of
 * safe as `relaxationCounts`: filters-only input, read-only, no cookie.
 * `gallery.organisationCounts` (a city page's intro) too: the same input, shelter names and counts out.
 * `cities.withPages` (which cities have a landing page) too: city ids in, nothing written.
 * `shelters.listed` (the `/prytulky` list) too: no input, public projections, nothing written.
 * `showcase.list` (the «Уже вдома» page) too: a page number in, the month never the date out.
 */
const serverComponentRouter = {
  cities: {
    byIds: router.cities.byIds,
    resolveTokens: router.cities.resolveTokens,
    withPages: router.cities.withPages,
  },
  regions: { list: router.regions.list },
  gallery: {
    list: router.gallery.list,
    relaxationCounts: router.gallery.relaxationCounts,
    facetCounts: router.gallery.facetCounts,
    organisationCounts: router.gallery.organisationCounts,
  },
  animals: { byId: router.animals.byId, neighbours: router.animals.neighbours },
  shelters: { byId: router.shelters.byId, listed: router.shelters.listed },
  showcase: { list: router.showcase.list },
} as const;

/**
 * In-process router client for Server Components - no HTTP hop, but every
 * procedure still runs through `implement(contract)`'s output-schema
 * validation and stripping, because these are the same procedure objects the
 * HTTP route serves. See docs/gallery-contract-decisions.md §5 for the full
 * argument - this mechanism was decided for the gallery, and `gallery.list`
 * below is its first real use.
 *
 * Anonymous only: no adopterId or tokenHash, since nothing calling this way
 * carries a session - there's no cookie to read and none can be written back.
 * A caller that needs a real adopter session belongs on the HTTP path.
 *
 * The context is a factory, not a value, because oRPC resolves it per call.
 * `now` therefore reads the clock at the moment the procedure runs, matching
 * the HTTP route's per-request read. A captured `new Date()` would be frozen
 * for the lifetime of the client, which is invisible while every caller
 * builds one per request and silently wrong the first time someone hoists a
 * client to module scope.
 *
 * `db` is a required parameter, with no default: a caller passes the handle it
 * holds (a kabinet page passes `kabinetDb()`, whose query errors are cleaned,
 * F8-F1), and a module that imports this one reaches no raw database by doing
 * so. The public pages' default, the served connection, is
 * `anonymousRouterClient` in `server-client.ts`.
 */
export function routerClientOver(db: Database) {
  return createRouterClient(serverComponentRouter, {
    context: (): AppContext => ({
      db,
      adopterId: null,
      tokenHash: null,
      now: new Date(),
      caller: { kind: "in_process" },
      setCookies: [],
    }),
  });
}
