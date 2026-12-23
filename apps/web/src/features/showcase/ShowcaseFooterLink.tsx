import { uk } from "@opika/i18n";
import Link from "next/link";
import { Suspense } from "react";
import { showcaseListed } from "./showcase-listed";
import { SHOWCASE_PATH } from "./showcase-path";

/** The footer's «Уже вдома» item, drawn by `SiteFooter` with the same class as its other sections. */
export function ShowcaseFooterLinkView({ className }: { className: string }) {
  return (
    <li>
      <Link href={SHOWCASE_PATH} prefetch={false} className={className}>
        {/* Its own mark: streamed, so the server HTML carries it outside the footer. */}
        <span data-nosnippet="">{uk.showcase.footerLink}</span>
      </Link>
    </li>
  );
}

/**
 * Only while the page has an animal (owner, 2026-11-30). Server-only: a client render (the screens'
 * unit tests) has no data cache, so it draws nothing there. A failed check leaves the link out
 * rather than failing the page; streamed, so the cached read never holds the footer back.
 */
export function ShowcaseFooterLink({ className }: { className: string }) {
  if (typeof window !== "undefined") return null;
  return (
    <Suspense fallback={null}>
      <ListedOnly className={className} />
    </Suspense>
  );
}

/** Exported for its test, which passes the check: the data cache exists only inside Next. */
export async function ListedOnly({
  className,
  check = showcaseListed,
}: {
  className: string;
  check?: () => Promise<boolean>;
}) {
  const listed = await check().catch(() => false);
  return listed ? <ShowcaseFooterLinkView className={className} /> : null;
}
