/** What the install row on the shelter's list shows, decided without a browser (owner, 2026-12-28). */

/** `ios_safari` alone has fixed steps to describe; other mobile browsers get the row only with a prompt. */
export type InstallPlatform = "ios_safari" | "android" | "other";

export type InstallMemory =
  | { kind: "none" }
  | { kind: "dismissed"; at: Date }
  | { kind: "installed" };

export type InstallRow = { kind: "hidden" } | { kind: "prompt" } | { kind: "ios_steps" };

export const INSTALL_DISMISSED_FOR_DAYS = 30;
const DAY_MS = 86_400_000;

/** iPadOS Safari calls itself a Mac; only its touch points give it away. */
export function installPlatformOf(userAgent: string, maxTouchPoints: number): InstallPlatform {
  if (/Android/.test(userAgent)) return "android";
  const ios =
    /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  // In-app browsers carry no `Version/… Safari/…`; Chrome, Edge and Firefox on iOS carry no `Version/`.
  return ios && /Version\/\S+.*Safari\//.test(userAgent) ? "ios_safari" : "other";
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
      return { kind: "ios_steps" };
    case "android":
      return input.promptReady ? { kind: "prompt" } : { kind: "hidden" };
    case "other":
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
