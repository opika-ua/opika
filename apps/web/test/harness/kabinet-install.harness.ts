/**
 * The kabinet as an app on a phone: its own manifest, and the install row above the shelter's list,
 * on the sign-in server. Chrome's prompt never comes in this headless browser, so the page is sent
 * the same event; the served inline script, its CSP hash and the hydrated row are real.
 * Own `x-forwarded-for` (TEST-NET-2 .62). Tracing off: the magic link is a credential.
 */
import { randomUUID } from "node:crypto";
import { createDatabase } from "@opika/db";
import { kabinetInvitationRepo } from "@opika/db/repos";
import { authMember, authUser, shelters } from "@opika/db/schema";
import { assertDisposableTestDatabase, testDatabaseUrl } from "@opika/db/test";
import { type Browser, type BrowserContext, devices, type Page } from "@playwright/test";
import { expect, test } from "./csp-watch";
import { type SignInServer, startSignInServer } from "./sign-in-server";

const FORWARDED_FOR = "198.51.100.62";
test.use({ extraHTTPHeaders: { "x-forwarded-for": FORWARDED_FOR }, trace: "off" });

const HARNESS_DATABASE_URL = assertDisposableTestDatabase(testDatabaseUrl("harness"));
const DAY = 86_400_000;

const { defaultBrowserType: _a, ...PIXEL } = devices["Pixel 7"];
const { defaultBrowserType: _b, ...IPHONE } = devices["iPhone 15"];
const { defaultBrowserType: _c, ...DESKTOP } = devices["Desktop Chrome"];

test.describe("installing the kabinet", () => {
  test.describe.configure({ mode: "serial" });

  let server: SignInServer | undefined;
  let session: Awaited<ReturnType<BrowserContext["storageState"]>> | undefined;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    const db = createDatabase(HARNESS_DATABASE_URL);
    const shelter = (await db.select().from(shelters)).find(
      (row) => row.organizationId === null && row.verificationStatus === "verified",
    );
    if (shelter === undefined) throw new Error("no verified unclaimed seeded shelter");
    const now = new Date();
    const email = `harness-install-${randomUUID()}@example.test`;
    const userId = randomUUID();
    await db.insert(authUser).values({
      id: userId,
      name: "Harness",
      email,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    });
    const organizationId = await kabinetInvitationRepo(db).ensureOrganization(
      shelter.id,
      { organizationId: randomUUID() },
      now,
    );
    await db
      .insert(authMember)
      .values({ id: randomUUID(), organizationId, userId, role: "admin", createdAt: now });

    server = await startSignInServer(HARNESS_DATABASE_URL);
    const { origin } = server;
    const requested = await fetch(`${origin}/api/auth/sign-in/magic-link`, {
      method: "POST",
      headers: { "content-type": "application/json", origin, "x-forwarded-for": FORWARDED_FOR },
      body: JSON.stringify({ email }),
    });
    expect(requested.status).toBe(200);
    const context = await browser.newContext({
      baseURL: origin,
      extraHTTPHeaders: { "x-forwarded-for": FORWARDED_FOR },
    });
    const page = await context.newPage();
    await page.goto(await server.linkFor(email));
    await Promise.all([
      page.waitForURL((url) => url.pathname === "/kabinet/tvaryny"),
      page.getByRole("button").click(),
    ]);
    session = await context.storageState();
    await context.close();
  });

  test.afterAll(async () => {
    await server?.stop();
  });

  /** The signed-in list on this device, sent the browser's install event as the document is parsed. */
  const openList = async (
    browser: Browser,
    device: Parameters<Browser["newContext"]>[0],
    { standalone = false, telegram = false } = {},
  ): Promise<{ page: Page; context: BrowserContext }> => {
    if (server === undefined || session === undefined) throw new Error("not signed in");
    const context = await browser.newContext({
      ...device,
      baseURL: server.origin,
      storageState: session,
      extraHTTPHeaders: { "x-forwarded-for": FORWARDED_FOR },
    });
    await context.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        window.dispatchEvent(
          Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
            prompt: async () => {
              document.documentElement.dataset.promptOpened = "yes";
            },
            userChoice: Promise.resolve({ outcome: "accepted" }),
          }),
        );
      });
    });
    if (telegram) {
      await context.addInitScript(() => Object.assign(window, { TelegramWebviewProxy: {} }));
    }
    if (standalone) {
      // Chromium's media emulation has no display-mode, so the one query is answered here.
      await context.addInitScript(() => {
        const real = window.matchMedia.bind(window);
        window.matchMedia = (query) => real(query === "(display-mode: standalone)" ? "all" : query);
      });
    }
    const page = await context.newPage();
    await page.goto("/kabinet/tvaryny");
    await expect(page.getByRole("heading", { level: 1, name: "Тварини" })).toBeVisible();
    return { page, context };
  };

  const row = (page: Page) => page.getByRole("region", { name: "Кабінет на екрані телефона" });
  /** Hydrated: the filter tabs answer, so an absent row is a decision, not a page still loading. */
  const hydrated = async (page: Page) => {
    await expect(async () => {
      await page.getByRole("tab").nth(1).click();
      await expect(page.getByRole("tab").nth(1)).toHaveAttribute("aria-selected", "true", {
        timeout: 500,
      });
    }).toPass();
  };

  test("the kabinet links its own manifest, the public site keeps its own", async ({ browser }) => {
    const { page, context } = await openList(browser, PIXEL);
    const link = page.locator('link[rel="manifest"]');
    await expect(link).toHaveCount(1);
    const href = await link.getAttribute("href");
    const response = await page.request.get(href ?? "");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("application/manifest+json");
    expect(await response.json()).toMatchObject({
      id: "/kabinet",
      start_url: "/kabinet",
      scope: "/kabinet",
    });
    await page.goto("/kabinet/vkhid");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", href ?? "");
    await page.goto("/");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      /^\/manifest\.webmanifest/,
    );
    await context.close();
  });

  test("Android: the button opens the browser's dialog, then the row goes", async ({ browser }) => {
    const { page, context } = await openList(browser, PIXEL);
    await row(page).getByRole("button", { name: "Додати іконку" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-prompt-opened", "yes");
    await expect(row(page)).toHaveCount(0);
    await context.close();
  });

  test("«Не зараз»: gone after a reload, back after 31 days", async ({ browser }) => {
    const { page, context } = await openList(browser, PIXEL);
    await row(page).getByRole("button", { name: "Не зараз" }).click();
    await expect(row(page)).toHaveCount(0);
    await page.reload();
    await hydrated(page);
    await expect(row(page)).toHaveCount(0);
    await page.clock.setFixedTime(new Date(Date.now() + 31 * DAY));
    await page.reload();
    await expect(row(page)).toBeVisible();
    await context.close();
  });

  test("iPhone: the same button opens the steps", async ({ browser }) => {
    const { page, context } = await openList(browser, IPHONE);
    await row(page).getByRole("button", { name: "Додати іконку" }).click();
    await expect(page.getByRole("dialog").getByText("«На Початковий екран»")).toBeVisible();
    await context.close();
  });

  test("Chrome on iPhone gets its own step, Telegram's browser only the way out", async ({
    browser,
  }) => {
    const chrome = await openList(browser, {
      ...IPHONE,
      userAgent: IPHONE.userAgent.replace(/Version\/\S+/, "CriOS/160.0.0.0"),
    });
    await row(chrome.page).getByRole("button", { name: "Додати іконку" }).click();
    await expect(
      chrome.page.getByRole("dialog").getByRole("img", { name: "Надіслати…" }),
    ).toBeVisible();
    await chrome.context.close();

    const telegram = await openList(browser, IPHONE, { telegram: true });
    const wayOut = telegram.page.getByRole("region", {
      name: "Щоб додати іконку, відкрийте цю сторінку в браузері",
    });
    await expect(wayOut.getByRole("button")).toHaveText(["Не зараз"]);
    await telegram.context.close();
  });

  test("nothing in the installed app, nor on a desktop", async ({ browser }) => {
    for (const [device, options] of [
      [PIXEL, { standalone: true }],
      [DESKTOP, {}],
    ] as const) {
      const { page, context } = await openList(browser, device, options);
      await hydrated(page);
      await expect(row(page)).toHaveCount(0);
      await context.close();
    }
  });
});
