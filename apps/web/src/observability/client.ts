import * as Sentry from "@sentry/nextjs";
import { coarseUserAgentIntegration } from "./coarse-context";
import { baseSentryOptions, type SentryTestKnobs, TUNNEL_PATH } from "./options";

/**
 * The browser SDK, loaded by `load-client.ts` after load, interaction or error, and only when a DSN exists. Its integration
 * list is explicit (no default list): no tracing, no replay, no feedback, no breadcrumb sources, no
 * session tracking. Events go through our own tunnel, never straight to Sentry.
 */
export function initClientSentry(
  dsn: string,
  test: SentryTestKnobs & { transport?: Sentry.BrowserOptions["transport"] } = {},
) {
  // The idle load and an error boundary can both get here; a second init would stack handlers.
  const existing = Sentry.getClient();
  if (existing !== undefined) return existing;
  return Sentry.init({
    ...baseSentryOptions(dsn, test),
    tunnel: TUNNEL_PATH,
    defaultIntegrations: false,
    integrations: [
      // Not ours: the Facebook/Instagram in-app browser's script (164064616) and a cross-origin
      // bare «Script error.» with no frame (WEB-9, Sentry's own two patterns). Sentry's full list
      // stays off: it would also drop real minified Safari errors (#596).
      Sentry.eventFiltersIntegration({
        disableErrorDefaults: true,
        denyUrls: [/^iabjs:\/\//],
        ignoreErrors: [
          /Java object is gone/,
          /^Script error\.?$/,
          /^Javascript error: Script error\.? on line 0$/,
        ],
      }),
      Sentry.globalHandlersIntegration(),
      Sentry.linkedErrorsIntegration(),
      Sentry.dedupeIntegration(),
      Sentry.httpContextIntegration(),
      coarseUserAgentIntegration(),
    ],
    ...(test.transport === undefined ? {} : { transport: test.transport }),
  });
}

/** Starts the SDK if the idle load hasn't yet (an error boundary can fire first), then captures. */
export function captureClientError(error: unknown, dsn: string): void {
  if (Sentry.getClient() === undefined) initClientSentry(dsn);
  Sentry.captureException(error);
}
