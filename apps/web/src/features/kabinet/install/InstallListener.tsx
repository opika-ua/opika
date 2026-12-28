"use client";

import { track } from "@vercel/analytics";
import { useEffect } from "react";
import { rememberInstall } from "./install-store";

/** The Vercel Analytics event (owner, 2026-12-28, variant B): its name only, no properties. */
export const KABINET_INSTALLED_EVENT = "kabinet_installed";

/** In the kabinet layout, so an install from the browser's own menu counts on any kabinet page. */
export function InstallListener() {
  useEffect(() => {
    const installed = () => {
      rememberInstall({ kind: "installed" });
      track(KABINET_INSTALLED_EVENT);
    };
    window.addEventListener("appinstalled", installed);
    return () => window.removeEventListener("appinstalled", installed);
  }, []);
  return null;
}
