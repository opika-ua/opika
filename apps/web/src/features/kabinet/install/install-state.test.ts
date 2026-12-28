import { describe, expect, it } from "vitest";
import {
  type InstallMemory,
  installPlatformOf,
  installRowOf,
  parseInstallMemory,
  storedInstallMemory,
} from "./install-state";

const NOW = new Date("2026-12-28T10:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const NONE: InstallMemory = { kind: "none" };

const row = (over: Partial<Parameters<typeof installRowOf>[0]>) =>
  installRowOf({
    platform: "android",
    standalone: false,
    promptReady: true,
    memory: NONE,
    now: NOW,
    ...over,
  }).kind;

describe("installRowOf", () => {
  it.each([
    ["Android with the browser's prompt", {}, "prompt"],
    ["Android without a prompt (installed already, say)", { promptReady: false }, "hidden"],
    [
      "Safari on iOS, which has no prompt",
      { platform: "ios_safari", promptReady: false },
      "safari_steps",
    ],
    ["Chrome on iOS", { platform: "ios_chrome", promptReady: false }, "chrome_steps"],
    ["any other mobile browser", { platform: "other_mobile", promptReady: false }, "menu_hint"],
    ["an app's own browser", { platform: "in_app", promptReady: false }, "open_in_browser"],
    ["desktop, even with a prompt", { platform: "desktop" }, "hidden"],
    ["Android, already in the app's own window", { standalone: true }, "hidden"],
    [
      "iOS, already in the app's own window",
      { platform: "ios_safari", standalone: true },
      "hidden",
    ],
    ["installed before", { memory: { kind: "installed" } }, "hidden"],
    ["«Не зараз» today", { memory: { kind: "dismissed", at: NOW } }, "hidden"],
    ["«Не зараз» 29 days ago", { memory: { kind: "dismissed", at: daysAgo(29) } }, "hidden"],
    ["«Не зараз» 30 days ago", { memory: { kind: "dismissed", at: daysAgo(30) } }, "prompt"],
    [
      "«Не зараз» on iOS 31 days ago",
      { platform: "ios_safari", memory: { kind: "dismissed", at: daysAgo(31) } },
      "safari_steps",
    ],
    [
      "«Не зараз» today, in an app's own browser",
      { platform: "in_app", memory: { kind: "dismissed", at: NOW } },
      "hidden",
    ],
  ] as const)("%s: %s", (_, over, expected) => {
    expect(row(over)).toBe(expected);
  });
});

describe("installPlatformOf", () => {
  const IPHONE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
  const MAC =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
  const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)";
  const WEBVIEW =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.58 Mobile Safari/537.36";
  const SAFARI = `${IPHONE} Version/26.0 Mobile/15E148 Safari/604.1`;
  const CHROME_ANDROID = `${ANDROID} Chrome/143.0.0.0 Mobile Safari/537.36`;

  it.each([
    ["Safari on iPhone", SAFARI, 5, "ios_safari"],
    [
      "Safari on iPad, which says Macintosh",
      `${MAC} Version/26.0 Safari/605.1.15`,
      5,
      "ios_safari",
    ],
    ["Safari on a Mac", `${MAC} Version/26.0 Safari/605.1.15`, 0, "desktop"],
    ["Chrome on iPhone", `${IPHONE} CriOS/160.0.0.0 Mobile/15E148 Safari/604.1`, 5, "ios_chrome"],
    [
      "Chrome on iPad, asking for the desktop site",
      `${MAC} CriOS/160 Version/11.1.1 Safari/605.1.15`,
      5,
      "ios_chrome",
    ],
    [
      "Edge on iPhone",
      `${IPHONE} EdgiOS/128.0.2739.82 Version/18.0 Mobile/15E148 Safari/604.1`,
      5,
      "other_mobile",
    ],
    ["Opera on iPhone", `${SAFARI} OPT/5.0.7`, 5, "other_mobile"],
    [
      "Firefox on iPhone",
      `${IPHONE} FxiOS/130.1  Mobile/15E148 Safari/605.1.15`,
      5,
      "other_mobile",
    ],
    [
      "Firefox on Android",
      "Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0",
      5,
      "other_mobile",
    ],
    ["Chrome on Android", CHROME_ANDROID, 5, "android"],
    [
      "Instagram on iPhone",
      `${IPHONE} Mobile/22B83 Instagram 354.0.0.29.90 (iPhone12,8; iOS 18_1; en_US)`,
      5,
      "in_app",
    ],
    [
      "Instagram on iPhone, in the versions that add Safari/",
      `${IPHONE} Mobile/22F76 Instagram 393.1.0.36.70 (iPhone15,3; iOS 18_5; en_US) Safari/604.1`,
      5,
      "in_app",
    ],
    [
      "Facebook on iPhone",
      `${IPHONE} Mobile/15E148 [FBAN/FBIOS;FBAV/482.2.0.68.110;FBDV/iPhone12,8]`,
      5,
      "in_app",
    ],
    ["an unnamed web view on iPhone", `${IPHONE} Mobile/15E148`, 5, "in_app"],
    [
      "Messenger on an old Android, without the web view mark",
      `${ANDROID} Version/4.0 Chrome/30.0.0.0 Mobile Safari/537.36 {useragents: [FB_IAB/MESSENGER;]`,
      5,
      "in_app",
    ],
    [
      "a Facebook app on an old Android, without either mark",
      `${ANDROID} Version/4.0 Chrome/30.0.0.0 Mobile Safari/537.36{useragents: [FBAN/EMA;FBAV/42.0.0.3.64;]`,
      5,
      "in_app",
    ],
    ["an unnamed web view on Android", WEBVIEW, 5, "in_app"],
    [
      "Chrome on a touch-screen Windows laptop",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
      10,
      "desktop",
    ],
  ])("%s", (_, userAgent, maxTouchPoints, expected) => {
    expect(installPlatformOf({ userAgent, maxTouchPoints, telegram: false })).toBe(expected);
  });

  it("knows Telegram by its object alone: its user agent is Safari's or Chrome's", () => {
    for (const userAgent of [SAFARI, CHROME_ANDROID]) {
      expect(installPlatformOf({ userAgent, maxTouchPoints: 5, telegram: true })).toBe("in_app");
    }
  });
});

describe("parseInstallMemory", () => {
  it("reads back what was stored", () => {
    for (const memory of [{ kind: "installed" }, { kind: "dismissed", at: daysAgo(3) }] as const) {
      expect(parseInstallMemory(storedInstallMemory(memory), NOW)).toEqual(memory);
    }
  });

  it.each([null, "", "nonsense", "2027-06-01T00:00:00.000Z"])(
    "takes %s as no memory, so a broken value never hides the row for good",
    (stored) => {
      expect(parseInstallMemory(stored, NOW)).toEqual(NONE);
    },
  );
});
