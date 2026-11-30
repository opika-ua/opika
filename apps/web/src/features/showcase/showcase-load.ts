import type { ShowcaseListOutputSchema } from "@opika/contracts";
import type { z } from "zod";
import { pageRefusalOf } from "../../api/page-refusal";
import { anonymousRouterClient } from "../../api/server-client";

type RouterClient = ReturnType<typeof anonymousRouterClient>;

/** The one procedure the page reads; a test passes a stub of just this. */
export type ShowcaseClient = { readonly showcase: Pick<RouterClient["showcase"], "list"> };

export type ShowcaseListed = Extract<z.infer<typeof ShowcaseListOutputSchema>, { kind: "listed" }>;

/**
 * `not_found`: nothing is shown, so the page is Next's 404 (owner, 2026-11-30). `rate_limited` is a
 * refusal to answer, never the 404 (RL-F1).
 */
export type ShowcaseLoad =
  | { kind: "listed"; listed: ShowcaseListed }
  | { kind: "not_found" }
  | { kind: "rate_limited" };

export async function loadShowcase(
  page: number,
  client: ShowcaseClient = anonymousRouterClient(),
): Promise<ShowcaseLoad> {
  try {
    const answer = await client.showcase.list({ page });
    return answer.kind === "empty" ? { kind: "not_found" } : { kind: "listed", listed: answer };
  } catch (error) {
    const refusal = pageRefusalOf(error);
    if (refusal) return { kind: refusal };
    throw error;
  }
}
