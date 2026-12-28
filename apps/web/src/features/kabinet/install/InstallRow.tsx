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
 * can install the kabinet and hasn't. Android opens the browser's own dialog; Safari on iOS has none,
 * so the same button opens the three steps. The server renders nothing.
 */
export function InstallRow({ clock = () => new Date() }: { clock?: () => Date }) {
  const kind = useSyncExternalStore(
    subscribeToInstall,
    () => installRowKind(clock()),
    () => "hidden" as const,
  );
  const [stepsOpen, setStepsOpen] = useState(false);
  if (kind === "hidden") return null;

  const install = async () => {
    if (kind === "ios_steps") {
      setStepsOpen(true);
      return;
    }
    await openInstallPrompt();
    focusContent();
  };

  return (
    <section aria-labelledby="kabinet-install" className="flex items-center gap-1">
      <div className="min-w-0 flex-1">
        <Text look="label" id="kabinet-install">
          {t.title}
        </Text>
        <Text look="hint" className="hidden tablet:block">
          {t.body}
        </Text>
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
      {/* On a phone the label takes two lines inside the 48px pill, so the title keeps to two as well. */}
      <Button
        variant="secondary"
        size="compact"
        className="w-min tablet:w-auto"
        onClick={() => void install()}
      >
        {t.action}
      </Button>
      {kind === "ios_steps" ? (
        <Modal
          open={stepsOpen}
          onClose={() => setStepsOpen(false)}
          title={t.title}
          description={t.body}
          closeLabel={t.close}
        >
          <ol className="flex list-decimal flex-col gap-3 pl-5 text-body text-ink">
            <li>
              {t.iosSteps.share.before}{" "}
              <Icon name="share" size="md" className="inline-block align-text-bottom" />
              {t.iosSteps.share.after}
            </li>
            <li>{t.iosSteps.choose}</li>
            <li>{t.iosSteps.add}</li>
          </ol>
        </Modal>
      ) : null}
    </section>
  );
}
