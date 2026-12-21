import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import FeedbackThemesPage from "@/app/analysis/feedback-themes/page";
import { useLocale } from "../helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

describe("feedback themes page", () => {
  it("shows themes, counts and recent complaints in Chinese", async () => {
    useLocale("zh");
    const { container } = render(await FeedbackThemesPage());

    expect(screen.getByRole("heading", { name: "反馈主题" })).toBeTruthy();
    const chart = screen.getByRole("img", { name: "各主题评论数（按评分）" });
    expect(within(chart).getByText("价格")).toBeTruthy();
    expect(within(chart).getByText("卫生")).toBeTruthy();
    expect(screen.getByText(/条评论中有 \d+ 条暂未归入任何主题/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "最近的差评" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(6);
    expect(container.querySelectorAll("q").length).toBeGreaterThan(0);
  });

  it("keeps each comment in its own language", async () => {
    useLocale("en");
    const { container } = render(await FeedbackThemesPage());
    const quotes = [...container.querySelectorAll("q")];
    expect(quotes.every((quote) => ["zh-CN", "en"].includes(quote.getAttribute("lang") ?? ""))).toBe(true);
    expect(screen.getByText("Positive (4–5 stars)")).toBeTruthy();
  });
});
