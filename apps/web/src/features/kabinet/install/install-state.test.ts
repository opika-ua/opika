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
    ["Android without a prompt (Firefox, or installed already)", { promptReady: false }, "hidden"],
    [
      "Safari on iOS, which has no prompt",
      { platform: "ios_safari", promptReady: false },
      "ios_steps",
    ],
    ["desktop, even with a prompt", { platform: "other" }, "hidden"],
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
      "ios_steps",
    ],
  ] as const)("%s: %s", (_, over, expected) => {
    expect(row(over)).toBe(expected);
  });
});

describe("installPlatformOf", () => {
  const IPHONE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
  const MAC =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
  it.each([
    ["Safari on iPhone", `${IPHONE} Version/26.0 Mobile/15E148 Safari/604.1`, 5, "ios_safari"],
    ["Safari on iPad, which says Macintosh", MAC, 5, "ios_safari"],
    ["Safari on a Mac", MAC, 0, "other"],
    ["Chrome on iPhone", `${IPHONE} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, 5, "other"],
    ["Instagram's browser on iPhone", `${IPHONE} Mobile/15E148 Instagram 400.0`, 5, "other"],
    [
      "Chrome on Android",
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
      5,
      "android",
    ],
    [
      "Chrome on a touch-screen Windows laptop",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
      10,
      "other",
    ],
  ])("%s", (_, userAgent, touchPoints, expected) => {
    expect(installPlatformOf(userAgent, touchPoints)).toBe(expected);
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
