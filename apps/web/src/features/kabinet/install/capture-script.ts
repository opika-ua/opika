/** Fired on `window` once the captured prompt is there to read. */
export const INSTALL_PROMPT_READY = "kabinet-install-prompt";

/**
 * Inline script of the kabinet layout: Chrome can fire `beforeinstallprompt` before React hydrates
 * and never repeats it, so the event is kept on `window`. The kabinet CSP allows it by its hash.
 */
export const INSTALL_CAPTURE_SCRIPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.kabinetInstallPrompt=e;dispatchEvent(new Event(${JSON.stringify(INSTALL_PROMPT_READY)}))})`;
