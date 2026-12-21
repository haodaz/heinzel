import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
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
});
