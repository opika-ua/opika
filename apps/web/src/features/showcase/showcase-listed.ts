import { unstable_cache } from "next/cache";
import { anonymousRouterClient } from "../../api/server-client";

/** The data-cache tag the footer's check carries; `invalidateShowcase` expires it. */
export const SHOWCASE_CACHE_TAG = "showcase";

/**
 * How long the footer may trust its answer. Moves that change it expire it at once (adoption,
 * show or hide, a shelter's verification, pause or early listing); a trial period ending by
 * itself is the one change left to this (owner, 2026-11-30).
 */
export const SHOWCASE_LISTED_TTL_SECONDS = 300;

/** Whether the page has any animal: one cached read for every footer, not a query per page view. */
export const showcaseListed = unstable_cache(
  async (): Promise<boolean> =>
    (await anonymousRouterClient().showcase.list({ page: 1, pageSize: 1 })).kind === "listed",
  ["showcase-listed"],
  { revalidate: SHOWCASE_LISTED_TTL_SECONDS, tags: [SHOWCASE_CACHE_TAG] },
);
