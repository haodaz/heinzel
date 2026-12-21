import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ScoreTrendPage from "@/app/analysis/score-trend/page";
import { useLocale } from "../helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

describe("score trend page", () => {
  it("shows the chart and one row per term and subject in Chinese", async () => {
    useLocale("zh");
    render(await ScoreTrendPage());

    expect(screen.getByRole("heading", { name: "成绩趋势" })).toBeTruthy();
    const chart = screen.getByRole("img", { name: "各科目每学期平均分" });
    expect(within(chart).getByText("2024秋季")).toBeTruthy();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(17);
    expect(within(rows[1]).getByText("语文")).toBeTruthy();
    expect(within(rows[1]).getByText("–")).toBeTruthy();
    expect(screen.getByText(/^2025—2026学年第二学期：全区平均分 \d{2}\.\d，及格率/)).toBeTruthy();
  });

  it("names terms and subjects in English", async () => {
    useLocale("en");
    render(await ScoreTrendPage());
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(within(rows[16]).getByText("Spring 2026")).toBeTruthy();
    expect(within(rows[16]).getByText("Science")).toBeTruthy();
    expect(within(rows[16]).getByText(/^[+-]\d+\.\d$/)).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "vs. previous term" })).toBeTruthy();
  });
});
