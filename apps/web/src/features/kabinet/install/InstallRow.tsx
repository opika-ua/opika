"use client";

import { uk } from "@opika/i18n";
import { useState, useSyncExternalStore } from "react";
import { Button } from "../../../ui/Button";
import { Icon } from "../../../ui/Icon";
import { MAIN_CONTENT_ID } from "../../../ui/landmark";
import { Modal } from "../../../ui/Modal";
import { Text } from "../../../ui/Text";
import {
  installRowKind,
  openInstallPrompt,
  rememberInstall,
  subscribeToInstall,
} from "./install-store";

const t = uk.kabinet.install;

/** The row goes with the button that was pressed, so focus moves to the page's content. */
const focusContent = () => document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });

/**
 * «Кабінет на екрані телефона»: one compact line above the shelter's list, on a phone or tablet that
 * hasn't installed the kabinet. Chromium on Android opens its own dialog; elsewhere the same button
 * opens the steps. An app's built-in browser can't add an icon, so its row only says where to go.
 * The server renders nothing.
 */
export function InstallRow({ clock = () => new Date() }: { clock?: () => Date }) {
  const kind = useSyncExternalStore(
    subscribeToInstall,
    () => installRowKind(clock()),
    () => "hidden" as const,
  );
  const [helpOpen, setHelpOpen] = useState(false);
  if (kind === "hidden") return null;

  const install = async () => {
    if (kind !== "prompt") {
      setHelpOpen(true);
      return;
    }
    await openInstallPrompt();
    focusContent();
  };
  const inApp = kind === "open_in_browser";

  return (
    <section aria-labelledby="kabinet-install" className="flex items-center gap-1">
      <div className="min-w-0 flex-1">
        <Text look="label" id="kabinet-install">
          {inApp ? t.openInBrowser : t.title}
        </Text>
        {inApp ? null : (
          <Text look="hint" className="hidden tablet:block">
            {t.body}
          </Text>
        )}
      </div>
      <Button
        variant="ghost"
        size="compact"
        onClick={() => {
          rememberInstall({ kind: "dismissed", at: clock() });
          focusContent();
        }}
      >
        {t.notNow}
      </Button>
      {inApp ? null : (
        // On a phone the label takes two lines inside the 48px pill, so the title keeps to two as well.
        <Button
          variant="secondary"
          size="compact"
          className="w-min tablet:w-auto"
          onClick={() => void install()}
        >
          {t.action}
        </Button>
      )}
      {inApp || kind === "prompt" ? null : (
        <Modal
          open={helpOpen}
          onClose={() => setHelpOpen(false)}
          title={t.title}
          description={t.body}
          closeLabel={t.close}
        >
          {kind === "menu_hint" ? (
            <Text>{t.menuHint}</Text>
          ) : (
            <ol className="flex list-decimal flex-col gap-3 pl-5 text-body text-ink">
              <li>{kind === "chrome_steps" ? <ChromeShareStep /> : <SafariShareStep />}</li>
              <li>{t.iosSteps.choose}</li>
              <li>{t.iosSteps.add}</li>
            </ol>
          )}
        </Modal>
      )}
    </section>
  );
}

const SafariShareStep = () => (
  <>
    {t.iosSteps.share.before}{" "}
    <Icon name="share" size="md" className="inline-block align-text-bottom" />
    {t.iosSteps.share.after}
  </>
);

/** Chrome's icon has no caption, so here it carries the name VoiceOver reads on Chrome's own button. */
const ChromeShareStep = () => (
  <>
    {t.iosSteps.chromeShare.before}{" "}
    <Icon
      name="share"
      size="md"
      className="inline-block align-text-bottom"
      label={t.iosSteps.chromeShare.icon}
    />{" "}
    {t.iosSteps.chromeShare.after}
  </>
);
