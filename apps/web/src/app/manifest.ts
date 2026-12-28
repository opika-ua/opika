import type { MetadataRoute } from "next";
import { GALLERY_PATH } from "../features/chrome/gallery-path";
import { PWA_NAMES, webManifest } from "../pwa";

export default function manifest(): MetadataRoute.Manifest {
  return webManifest({
    name: PWA_NAMES.name,
    short_name: PWA_NAMES.shortName,
    start_url: GALLERY_PATH,
    scope: "/",
  });
}
