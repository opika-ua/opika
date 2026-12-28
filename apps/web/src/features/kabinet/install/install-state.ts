/** What the install row on the shelter's list shows, decided without a browser (owner, 2026-12-28). */

/**
 * `android` is Chromium there, which offers its own prompt. `other_mobile` can add an icon from a menu
 * whose words differ; `in_app` (Instagram, Telegram) can't add one at all.
 */
export type InstallPlatform =
  | "ios_safari"
  | "ios_chrome"
  | "android"
  | "other_mobile"
  | "in_app"
  | "desktop";

export type InstallMemory =
  | { kind: "none" }
  | { kind: "dismissed"; at: Date }
  | { kind: "installed" };

export type InstallRow = {
  kind: "hidden" | "prompt" | "safari_steps" | "chrome_steps" | "menu_hint" | "open_in_browser";
};

export const INSTALL_DISMISSED_FOR_DAYS = 30;
const DAY_MS = 86_400_000;

/** Instagram, Facebook and Messenger, then any Android WebView that says so. */
const IN_APP = /Instagram|FBA[NV]|FB_IAB|; wv\)/;
/** Safari's own string, whole: Edge, Opera and DuckDuckGo on iOS add a word to the same one. */
const SAFARI = /\(KHTML, like Gecko\) Version\/\S+ (?:Mobile\/\S+ )?Safari\/\S+$/;

export function installPlatformOf(browser: {
  userAgent: string;
  maxTouchPoints: number;
  /** Telegram's browser sends Safari's or Chrome's user agent; only its object on the page tells. */
  telegram: boolean;
}): InstallPlatform {
  const { userAgent, maxTouchPoints, telegram } = browser;
  const android = /Android/.test(userAgent);
  // iPadOS calls itself a Mac; only its touch points give it away.
  const ios =
    /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (!android && !ios) return "desktop";
  // An iOS web view without a name of its own sends no `Safari/`.
  if (telegram || IN_APP.test(userAgent) || (ios && !/Safari\//.test(userAgent))) return "in_app";
  if (android) return /Chrome\//.test(userAgent) ? "android" : "other_mobile";
  if (/CriOS\//.test(userAgent)) return "ios_chrome";
  return SAFARI.test(userAgent) ? "ios_safari" : "other_mobile";
}

export function installRowOf(input: {
  platform: InstallPlatform;
  standalone: boolean;
  promptReady: boolean;
  memory: InstallMemory;
  now: Date;
}): InstallRow {
  if (input.standalone || isQuiet(input.memory, input.now)) return { kind: "hidden" };
  switch (input.platform) {
    case "ios_safari":
      return { kind: "safari_steps" };
    case "ios_chrome":
      return { kind: "chrome_steps" };
    case "android":
      // No prompt can also mean the kabinet is installed already.
      return input.promptReady ? { kind: "prompt" } : { kind: "hidden" };
    case "other_mobile":
      return { kind: "menu_hint" };
    case "in_app":
      return { kind: "open_in_browser" };
    case "desktop":
      return { kind: "hidden" };
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled platform; unreachable at runtime */
    default: {
      const unreachable: never = input.platform;
      return unreachable;
    }
  }
}

function isQuiet(memory: InstallMemory, now: Date): boolean {
  switch (memory.kind) {
    case "none":
      return false;
    case "installed":
      return true;
    case "dismissed":
      return now.getTime() - memory.at.getTime() < INSTALL_DISMISSED_FOR_DAYS * DAY_MS;
    /* v8 ignore next 4 -- exists so the compiler rejects an unhandled memory; unreachable at runtime */
    default: {
      const unreachable: never = memory;
      return unreachable;
    }
  }
}

const INSTALLED = "installed";

export const storedInstallMemory = (memory: Exclude<InstallMemory, { kind: "none" }>): string =>
  memory.kind === "installed" ? INSTALLED : memory.at.toISOString();

/** Anything unreadable, a date from the future included, counts as no memory. */
export function parseInstallMemory(stored: string | null, now: Date): InstallMemory {
  if (stored === null) return { kind: "none" };
  if (stored === INSTALLED) return { kind: "installed" };
  const at = new Date(stored);
  return Number.isNaN(at.getTime()) || at > now ? { kind: "none" } : { kind: "dismissed", at };
}
