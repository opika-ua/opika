import { GALLERY_PARAM } from "../gallery/filter-url";

/** The «Уже вдома» page (owner, 2026-11-30: `/uzhe-vdoma`, matching the page's name). */
export const SHOWCASE_PATH = "/uzhe-vdoma";

/** A page of it: `?stor=` as in the gallery, none for page 1, so page 1 has one address. */
export const showcasePageHref = (page: number): string =>
  page > 1 ? `${SHOWCASE_PATH}?${GALLERY_PARAM.page}=${page}` : SHOWCASE_PATH;
