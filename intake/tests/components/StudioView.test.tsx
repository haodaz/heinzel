import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { StudioView } from "@/components/StudioView";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { parseOwnerIntent } from "@/lib/ownerIntent";

const NOTE = parseOwnerIntent(
  "# 好大壮's product intent\nWhat she decided.\n\n## Heinzel 夜班工坊\n- One way in.\n\n## 云溪课后伙伴 · Yunxi After-school Buddy\n- A full course is never offered\n  (seats left never below zero).\n",
);

function renderStudio(locale: "zh" | "en", intent: Parameters<typeof StudioView>[0]["intent"]) {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  render(
    <LanguageProvider>
      <StudioView intent={intent} />
    </LanguageProvider>,
  );
}

describe("StudioView", () => {
  it("shows the note rendered, one section per product, its last update and who works from it", () => {
    renderStudio("zh", { ...NOTE, updatedAt: "2026-12-22T01:00:00.000Z" });
    expect(screen.getByRole("heading", { name: "产品意图" })).toBeTruthy();
    expect(screen.getByText("需求精灵和夜班小队都按这份意图工作。")).toBeTruthy();
    expect(screen.getByText(/^最后更新 /)).toBeTruthy();
    const buddy = within(screen.getByRole("region", { name: "云溪课后伙伴 · Yunxi After-school Buddy" }));
    expect(buddy.getByText("A full course is never offered (seats left never below zero).")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Heinzel 夜班工坊" })).toBeTruthy();
  });

  it("says so when the note is missing", () => {
    renderStudio("en", null);
    expect(screen.getByRole("heading", { name: "Product intent" })).toBeTruthy();
    expect(screen.getByText(/intent note .* is missing or empty/)).toBeTruthy();
  });
});
