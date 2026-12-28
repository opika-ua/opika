import { INSTALL_PROMPT_READY } from "./capture-script";
import {
  type InstallMemory,
  type InstallRow,
  installPlatformOf,
  installRowOf,
  parseInstallMemory,
  storedInstallMemory,
} from "./install-state";

/** Chromium's event; not in TypeScript's DOM library. */
export type InstallPromptEvent = Event & {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    kabinetInstallPrompt?: InstallPromptEvent | undefined;
  }
}

export const INSTALL_STORAGE_KEY = "kabinet-install";

/** The prompt the row offers. One that arrives after a tap waits for the next visit (`subscribe`). */
let offered: InstallPromptEvent | null = null;
/** What was remembered while storage is blocked; lasts as long as the page. */
let unsaved: InstallMemory = { kind: "none" };
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};

function readMemory(now: Date): InstallMemory {
  if (unsaved.kind !== "none") return unsaved;
  try {
    return parseInstallMemory(window.localStorage.getItem(INSTALL_STORAGE_KEY), now);
  } catch {
    return { kind: "none" };
  }
}

export function rememberInstall(memory: Exclude<InstallMemory, { kind: "none" }>): void {
  try {
    window.localStorage.setItem(INSTALL_STORAGE_KEY, storedInstallMemory(memory));
  } catch {
    unsaved = memory;
  }
  changed();
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** A plain string, so `useSyncExternalStore` can compare snapshots. */
export function installRowKind(now: Date): InstallRow["kind"] {
  return installRowOf({
    platform: installPlatformOf({
      userAgent: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints,
      telegram: "TelegramWebviewProxy" in window,
    }),
    standalone: isStandalone(),
    promptReady: offered !== null,
    memory: readMemory(now),
    now,
  }).kind;
}

export function subscribeToInstall(listener: () => void): () => void {
  listeners.add(listener);
  // Once the shelter has touched the page, a late prompt must not push the list from under a finger.
  let touched = false;
  const touch = () => {
    touched = true;
  };
  const adopt = () => {
    if (touched) return;
    offered = window.kabinetInstallPrompt ?? null;
    changed();
  };
  adopt();
  window.addEventListener(INSTALL_PROMPT_READY, adopt);
  window.addEventListener("pointerdown", touch, true);
  window.addEventListener("keydown", touch, true);
  return () => {
    listeners.delete(listener);
    window.removeEventListener(INSTALL_PROMPT_READY, adopt);
    window.removeEventListener("pointerdown", touch, true);
    window.removeEventListener("keydown", touch, true);
  };
}

/** Opens the browser's install dialog. A prompt works once, so the row goes whatever the answer. */
export async function openInstallPrompt(): Promise<void> {
  const event = offered;
  if (event === null) return;
  try {
    await event.prompt();
    await event.userChoice;
  } catch {
    // Already used, or refused by the browser: nothing left to offer either way.
  }
  offered = null;
  window.kabinetInstallPrompt = undefined;
  changed();
}
