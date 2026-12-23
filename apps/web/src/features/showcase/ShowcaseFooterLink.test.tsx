import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PublicSiteFooter } from "../chrome/PublicSiteFooter";
import { ListedOnly } from "./ShowcaseFooterLink";

const renderItem = async (check: () => Promise<boolean>) =>
  render(<ul>{await ListedOnly({ className: "footer-section", check })}</ul>);

/** The footer's «Уже вдома» link, only while the page has an animal (owner, 2026-11-30). */
describe("the footer's «Уже вдома» link", () => {
  it("is there while the page has an animal", async () => {
    await renderItem(async () => true);
    expect(screen.getByRole("link", { name: "Уже вдома" }).getAttribute("href")).toBe(
      "/uzhe-vdoma",
    );
    // Rendered here outside the footer, as with a cold cache: a search snippet must not quote it.
    expect(screen.getByText("Уже вдома").closest("span[data-nosnippet]")).not.toBeNull();
  });

  it("is left out with nothing shown, and when the check fails", async () => {
    await renderItem(async () => false);
    expect(screen.queryByRole("link", { name: "Уже вдома" })).toBeNull();
    await renderItem(async () => Promise.reject(new Error("database down")));
    expect(screen.queryByRole("link", { name: "Уже вдома" })).toBeNull();
  });

  // Through the public footer, so the server-only guard is what keeps the async leaf out.
  it("leaves a client render of the public footer whole (the screens' unit tests)", () => {
    // React reports an async leaf in a client render through console.error, and renders on.
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<PublicSiteFooter />);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect(screen.getByRole("contentinfo")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Уже вдома" })).toBeNull();
  });
});
