import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import type { RequestStatus } from "@/lib/types";

beforeEach(() => {
  vi.spyOn(window.navigator, "language", "get").mockReturnValue("en-US");
});

describe("StatusBadge", () => {
  it.each([
    ["new", "New", "新"],
    ["triaged", "Triaged", "已分类"],
    ["in_progress", "In progress", "处理中"],
    ["done", "Done", "已完成"],
    ["needs_you", "Needs you", "需要你处理"],
  ] as const)("labels %s in both languages", (status: RequestStatus, english, chinese) => {
    const { unmount } = render(
      <LanguageProvider>
        <StatusBadge status={status} />
      </LanguageProvider>,
    );
    const badge = screen.getByText(english);
    expect(badge.className).toBe(`status-badge status-${status}`);
    unmount();

    window.localStorage.setItem(LOCALE_STORAGE_KEY, "zh");
    render(
      <LanguageProvider>
        <StatusBadge status={status} />
      </LanguageProvider>,
    );
    expect(screen.getByText(chinese)).toBeTruthy();
  });
});
