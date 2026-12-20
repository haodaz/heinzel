import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppHeader } from "@/components/AppHeader";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";

function renderHeader() {
  return render(
    <LanguageProvider>
      <AppHeader />
    </LanguageProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("LanguageSwitch", () => {
  it("starts in English for an English browser", () => {
    vi.spyOn(window.navigator, "language", "get").mockReturnValue("en-US");
    renderHeader();
    expect(screen.getByRole("group", { name: "Language" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "English" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("starts in Chinese for a Chinese browser", () => {
    vi.spyOn(window.navigator, "language", "get").mockReturnValue("zh-CN");
    renderHeader();
    expect(screen.getByRole("group", { name: "语言" })).toBeTruthy();
  });

  it("switches language, saves the choice and updates html lang", () => {
    vi.spyOn(window.navigator, "language", "get").mockReturnValue("en-US");
    renderHeader();

    fireEvent.click(screen.getByRole("button", { name: "中文" }));

    expect(screen.getByRole("group", { name: "语言" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "中文" }).getAttribute("aria-pressed")).toBe("true");
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("zh");
    expect(document.documentElement.lang).toBe("zh-CN");
  });

  it("remembers the saved choice on the next visit", () => {
    vi.spyOn(window.navigator, "language", "get").mockReturnValue("en-US");
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "zh");
    renderHeader();
    expect(screen.getByRole("group", { name: "语言" })).toBeTruthy();
  });

  it("follows a change made in another tab", () => {
    vi.spyOn(window.navigator, "language", "get").mockReturnValue("en-US");
    renderHeader();
    act(() => {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, "zh");
      window.dispatchEvent(new StorageEvent("storage", { key: LOCALE_STORAGE_KEY }));
    });
    expect(screen.getByRole("group", { name: "语言" })).toBeTruthy();
  });
});

describe("useLanguage", () => {
  it("throws outside LanguageProvider", () => {
    function Orphan() {
      useLanguage();
      return null;
    }
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<Orphan />)).toThrow("useLanguage must be used inside LanguageProvider");
  });
});
