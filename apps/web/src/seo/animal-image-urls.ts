import { isRealPhotoKey, r2PublicUrl } from "@opika/db/image-pipeline";

/**
 * The `detail` WebP of each real photo, in stored order: the address the animal page's own
 * `<img src>` carries, for the image sitemap and the page's JSON-LD. Seed keys have no R2 object,
 * so they are left out; without a base URL there is nothing to point at.
 */
export function animalImageUrls(
  photos: readonly { readonly storageKey: string }[],
  photoBaseUrl: string | undefined,
): readonly string[] {
  if (!photoBaseUrl) return [];
  return photos
    .filter((photo) => isRealPhotoKey(photo.storageKey))
    .map((photo) => r2PublicUrl(photoBaseUrl, photo.storageKey, "detail", "webp"));
}
