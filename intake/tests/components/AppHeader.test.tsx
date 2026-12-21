import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppHeader } from "@/components/AppHeader";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";

function renderHeader() {
  render(
    <LanguageProvider>
      <AppHeader />
    </LanguageProvider>,
  );
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  vi.useFakeTimers({ toFake: ["Date"] });
  // 03:00 in New York: outside the default awake hours (08:00–23:00).
  vi.setSystemTime(new Date("2026-12-21T08:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("AppHeader", () => {
  it("shows the name, tagline and the Product Creator's status in English", () => {
    renderHeader();
    expect(screen.getByRole("heading", { level: 1, name: "Heinzel Night Workshop" })).toBeTruthy();
    expect(screen.getByText("Drop it in by day, done by morning")).toBeTruthy();
    expect(screen.getByText("Product Creator (eyes closed)")).toBeTruthy();
  });

  it("switches the tagline and status to Chinese", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    expect(screen.getByText("白天放进来，夜里做完")).toBeTruthy();
    expect(screen.getByText("产品主创（瞑目中）")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Heinzel 夜班工坊" })).toBeTruthy();
  });

  it("folds the status, name and language into one \u22ef menu for phones", () => {
    renderHeader();
    const menu = screen.getByRole("button", { name: "More: status, name and language" });
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    const panel = document.getElementById(menu.getAttribute("aria-controls") ?? "");
    expect(panel?.contains(screen.getByRole("button", { name: "中文" }))).toBe(true);
    expect(panel?.contains(screen.getByText("Product Creator (eyes closed)"))).toBe(true);
    fireEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    expect(panel?.classList.contains("is-open")).toBe(true);
    fireEvent.keyDown(screen.getByRole("button", { name: "中文" }), { key: "Escape" });
    expect(menu.getAttribute("aria-expanded")).toBe("false");
  });

  it("shows her on duty during her awake hours, in both languages", () => {
    // 10:00 in New York.
    vi.setSystemTime(new Date("2026-12-21T15:00:00Z"));
    renderHeader();
    expect(screen.getByText("Product Creator (on duty)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    expect(screen.getByText("产品主创（在岗）")).toBeTruthy();
  });
});
