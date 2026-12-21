import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "@/app/overview/page";
import { useLocale } from "../helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

describe("cockpit page", () => {
  it("shows the key figures in English", async () => {
    useLocale("en");
    render(await HomePage());
    expect(screen.getByRole("heading", { name: "District cockpit" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "School ranking, Spring 2026" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "District average per term" })).toBeTruthy();
    expect(screen.getByRole("search", { name: "Your question" }).getAttribute("action")).toBe("/ask");
    expect(screen.getByText("Schools").previousElementSibling?.textContent).toBe("8");
    expect(screen.getByText("Students").previousElementSibling?.textContent).toBe("5,412");
    expect(screen.getByText("Average score, Spring 2026").previousElementSibling?.textContent).toMatch(/^\d{2}\.\d$/);
    expect(screen.getByText("Attendance rate, Spring 2026").previousElementSibling?.textContent).toMatch(/^\d{2}(\.\d)?%$/);
    expect(screen.getByText("Exam results and attendance from 2024-09-02 to 2026-07-03: 4 terms in two school years.")).toBeTruthy();
  });

  it("shows the key figures in Chinese when no language is saved", async () => {
    useLocale();
    render(await HomePage());
    expect(screen.getByRole("heading", { name: "全区驾驶舱" })).toBeTruthy();
    expect(screen.getByText("学校").previousElementSibling?.textContent).toBe("8");
    expect(screen.getByText("平均分（2026春季）")).toBeTruthy();
    expect(screen.getByText("出勤率（2026春季）")).toBeTruthy();
    expect(screen.getByRole("link", { name: "成绩查询" }).getAttribute("href")).toBe("/query");
  });
});
