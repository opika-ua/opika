import { registryContract } from "@opika/contracts";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";

const { applications, donation } = registryContract.registry;

/**
 * What the «Заявки» block may call from the browser: the two queue decisions and the existing
 * donation decisions, picked, never the whole registry (as `registry-actions-client.ts` does). Each
 * is the contract's own object, so each keeps its `registry` access meta: operator only.
 */
export const applicationsBrowserContract = {
  registry: {
    applications: {
      accept: applications.accept,
      acceptAndVerify: applications.acceptAndVerify,
      reject: applications.reject,
    },
    donation: { approve: donation.approve, reject: donation.reject },
  },
} as const;

export type ApplicationsClient = ContractRouterClient<typeof applicationsBrowserContract>;

/**
 * Keepalive, so a decision sent when its 10 s window ends still lands if the tab closes right
 * after (each body is a few hundred bytes, far under keepalive's 64 KB).
 */
const link = new RPCLink<Record<never, never>>({
  url: () => `${window.location.origin}/api/kabinet`,
  fetch: (request, init) => fetch(request, { ...init, keepalive: true }),
});

export const applicationsBrowserClient: ApplicationsClient = createORPCClient(link);
