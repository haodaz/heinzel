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
  it("shows the name and tagline in English, and no status or name chips", () => {
    renderHeader();
    expect(screen.getByRole("heading", { level: 1, name: "Heinzel Night Workshop" })).toBeTruthy();
    expect(screen.getByText("Drop it in by day, done by morning")).toBeTruthy();
    expect(screen.queryByText("Product Creator (eyes closed)")).toBeNull();
    expect(document.querySelector(".creator-status, .name-chip")).toBeNull();
  });

  it("switches the tagline to Chinese", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    expect(screen.getByText("白天放进来，夜里做完")).toBeTruthy();
    expect(screen.queryByText("产品主创（瞑目中）")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Heinzel 夜班工坊" })).toBeTruthy();
  });

  it("folds the language into one \u22ef menu for phones", () => {
    renderHeader();
    const menu = screen.getByRole("button", { name: "More: language" });
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    const panel = document.getElementById(menu.getAttribute("aria-controls") ?? "");
    expect(panel?.contains(screen.getByRole("button", { name: "中文" }))).toBe(true);
    fireEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    expect(panel?.classList.contains("is-open")).toBe(true);
    fireEvent.keyDown(screen.getByRole("button", { name: "中文" }), { key: "Escape" });
    expect(menu.getAttribute("aria-expanded")).toBe("false");
  });

});
