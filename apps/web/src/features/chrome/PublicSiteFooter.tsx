import { ShowcaseFooterLink } from "../showcase/ShowcaseFooterLink";
import { SiteFooter } from "./SiteFooter";

/**
 * The public pages' footer: `SiteFooter` plus «Уже вдома» while that page has an animal. Its own
 * component because the check reads the public database client, which the kabinet's sign-in
 * pages must not reach (`kabinet-db-scan.test.ts`); they keep the plain `SiteFooter`.
 */
export function PublicSiteFooter() {
  return <SiteFooter extraSection={<ShowcaseFooterLink className="footer-section" />} />;
}
