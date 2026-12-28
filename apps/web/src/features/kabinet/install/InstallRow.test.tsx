import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MAIN_LANDMARK } from "../../../ui/landmark";

const track = vi.hoisted(() => vi.fn());
vi.mock("@vercel/analytics", () => ({ track }));

const ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";

/** The layout's inline script, run once per file as the browser does. */
const { INSTALL_CAPTURE_SCRIPT } = await import("./capture-script");
new Function(INSTALL_CAPTURE_SCRIPT)();

const fresh = async () => {
  vi.resetModules();
  const [{ InstallRow }, { InstallListener }] = await Promise.all([
    import("./InstallRow"),
    import("./InstallListener"),
  ]);
  return { InstallRow, InstallListener };
};

const promptEvent = () => {
  const prompt = vi.fn(async () => ({}));
  return Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome: "accepted" as const }),
  });
};
const browserOffers = () => {
  const event = promptEvent();
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
};
const region = () => screen.queryByRole("region", { name: "Кабінет на екрані телефона" });

beforeEach(() => {
  localStorage.clear();
  window.kabinetInstallPrompt = undefined;
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID);
});
afterEach(() => {
  vi.restoreAllMocks();
  track.mockClear();
});

describe("InstallRow", () => {
  it("offers a prompt that came before the row was there, and opens the browser's dialog", async () => {
    const event = browserOffers();
    expect(event.defaultPrevented).toBe(true);
    const { InstallRow } = await fresh();
    render(<InstallRow />);
    await userEvent.click(screen.getByRole("button", { name: "Додати іконку" }));
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(region()).toBeNull();
  });

  it("appears when the prompt comes late, but not once the page has been touched", async () => {
    const { InstallRow } = await fresh();
    const first = render(<InstallRow />);
    expect(region()).toBeNull();
    browserOffers();
    expect(region()).not.toBeNull();
    first.unmount();

    window.kabinetInstallPrompt = undefined;
    const next = await fresh();
    render(<next.InstallRow />);
    await userEvent.click(document.body);
    browserOffers();
    expect(region()).toBeNull();
  });

  it("shows the three steps in Safari on iOS", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
    const { InstallRow } = await fresh();
    render(<InstallRow />);
    await userEvent.click(screen.getByRole("button", { name: "Додати іконку" }));
    expect(screen.getAllByRole("listitem").map((step) => step.textContent)).toEqual([
      "Натисніть «Поширити» . Якщо її не видно, спершу натисніть «…».",
      "Прокрутіть список і виберіть «На Початковий екран».",
      "Натисніть «Додати».",
    ]);
  });

  it("offers nothing inside the app itself, which iOS tells only through navigator.standalone", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    try {
      const { InstallRow } = await fresh();
      render(<InstallRow />);
      expect(region()).toBeNull();
    } finally {
      Reflect.deleteProperty(navigator, "standalone");
    }
  });

  it("moves focus to the page's content when the row goes with the pressed button", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
    const { InstallRow } = await fresh();
    render(
      <main {...MAIN_LANDMARK}>
        <InstallRow />
      </main>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Не зараз" }));
    expect(document.activeElement).toBe(screen.getByRole("main"));
  });

  it("«Не зараз» hides it for 30 days, also when storage is blocked", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
    let now = new Date("2026-12-28T10:00:00Z");
    const clock = () => now;
    const { InstallRow } = await fresh();
    const first = render(<InstallRow clock={clock} />);
    await userEvent.click(screen.getByRole("button", { name: "Не зараз" }));
    expect(region()).toBeNull();
    first.unmount();

    now = new Date("2027-01-28T10:00:00Z");
    const later = render(<InstallRow clock={clock} />);
    expect(region()).not.toBeNull();
    later.unmount();

    localStorage.clear();
    // A browser that blocks storage throws on the property itself.
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    const blocked = await fresh();
    render(<blocked.InstallRow clock={clock} />);
    await userEvent.click(screen.getByRole("button", { name: "Не зараз" }));
    expect(region()).toBeNull();
  });
});

describe("InstallListener", () => {
  it("on appinstalled: hides the row for good and sends one event with a name and nothing else", async () => {
    const { InstallRow, InstallListener } = await fresh();
    browserOffers();
    const page = render(
      <>
        <InstallListener />
        <InstallRow clock={() => new Date("2026-12-28T10:00:00Z")} />
      </>,
    );
    expect(region()).not.toBeNull();
    act(() => {
      window.dispatchEvent(new Event("appinstalled"));
    });
    expect(region()).toBeNull();
    expect(track.mock.calls).toEqual([["kabinet_installed"]]);
    page.unmount();

    render(<InstallRow clock={() => new Date("2036-12-28T10:00:00Z")} />);
    expect(region()).toBeNull();
  });
});
