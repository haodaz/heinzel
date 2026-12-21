import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { translator } from "@/lib/i18n/dictionary";

vi.mock("@/app/actions", () => ({ setLocale: vi.fn() }));

// jsdom cannot navigate; stop the click after React has handled it.
function stayOnPage(event: Event) {
  event.preventDefault();
}

beforeEach(() => {
  document.addEventListener("click", stayOnPage);
  window.history.replaceState(null, "", "/parent?class=P01-3-1");
});

afterEach(() => {
  document.removeEventListener("click", stayOnPage);
  window.history.replaceState(null, "", "/");
});

describe("header and footer", () => {
  it("shows the app in Chinese with the views and the language switch", () => {
    render(<SiteHeader locale="zh" t={translator("zh")} />);
    expect(screen.getByRole("link", { name: "云溪家校信使" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "教师端" }).getAttribute("href")).toBe("/teacher");
    expect(screen.getByRole("link", { name: "家长端" }).getAttribute("href")).toBe("/parent");
    expect(screen.getByRole("link", { name: "数据概览" }).getAttribute("href")).toBe("/overview");
    expect(screen.getByRole("button", { name: "中文" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("links 提需求 / Send feedback to the intake inbox with the current page, in the header and the footer", () => {
    render(<SiteHeader locale="zh" t={translator("zh")} />);
    const header = screen.getByRole("link", { name: "提需求" });
    expect(header.getAttribute("href")).toBe("https://www.aiyeban.com/inbox");
    fireEvent.click(header);
    const target = new URL(header.getAttribute("href") ?? "");
    expect(`${target.origin}${target.pathname}`).toBe("https://www.aiyeban.com/inbox");
    expect(target.searchParams.get("from")).toBe(`${window.location.origin}/parent?class=P01-3-1`);
    cleanup();

    render(<SiteFooter t={translator("en")} />);
    const footer = screen.getByRole("link", { name: "Send feedback" });
    fireEvent.click(footer);
    expect(new URL(footer.getAttribute("href") ?? "").searchParams.get("from")).toBe(
      `${window.location.origin}/parent?class=P01-3-1`,
    );
  });
});
