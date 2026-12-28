import { uk } from "@opika/i18n";
import { titled } from "../../brand";
import { KABINET_PATH } from "../../features/chrome/analytics-url";
import { webManifest } from "../../pwa";

export const dynamic = "force-static";

/** The kabinet as its own app: another `id` than the public site's, so a phone can hold both. */
export function GET(): Response {
  const manifest = webManifest({
    id: KABINET_PATH,
    name: titled(uk.kabinet.install.appTitle),
    short_name: uk.kabinet.install.appName,
    start_url: KABINET_PATH,
    scope: KABINET_PATH,
  });
  return Response.json(manifest, { headers: { "content-type": "application/manifest+json" } });
}
