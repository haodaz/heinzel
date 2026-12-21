import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AskPage from "@/app/ask/page";
import { useLocale } from "../helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

async function renderAsk(q?: string) {
  render(await AskPage({ searchParams: Promise.resolve(q === undefined ? {} : { q }) }));
}

describe("ask page", () => {
  it("invites a first question with examples", async () => {
    useLocale();
    await renderAsk();
    expect(screen.getByRole("heading", { level: 1, name: "问数据" })).toBeTruthy();
    expect(screen.getByText("问出你的第一个问题，或者从下面选一个。")).toBeTruthy();
    expect(screen.getByRole("link", { name: "哪所学校数学进步最大？" })).toBeTruthy();
    expect(screen.getByText(/^演示版：规则生成/)).toBeTruthy();
  });

  it("answers a change question with a sentence, a chart, a table and follow-ups", async () => {
    useLocale();
    await renderAsk("哪所学校数学进步最大？");
    const reading = screen.getByRole("heading", { name: "我是这样理解的" }).parentElement ?? document.body;
    expect(within(reading).getByText("数学")).toBeTruthy();
    expect(within(reading).getByText("谁进步最大")).toBeTruthy();
    expect(screen.getByText(/^从2025秋季到2026春季，数学的平均分进步最大的是云溪.+：\+\d+\.\d。$/)).toBeTruthy();
    expect(screen.getByRole("img", { name: "按学校看平均分的变化（2025秋季 → 2026春季）" })).toBeTruthy();
    expect(screen.getAllByRole("row")).toHaveLength(9);
    const followUps = screen.getByRole("navigation", { name: "接着问" });
    expect(within(followUps).getAllByRole("link")).toHaveLength(3);
    expect(screen.getByRole("link", { name: /^在成绩查询中打开这 \d+ 条考试记录/ }).getAttribute("href")).toBe(
      "/query?term=2025-2026-2&subject=math",
    );
  });

  it("answers a value question in English", async () => {
    useLocale("en");
    await renderAsk("Grade 3 English pass rate");
    expect(screen.getByText(/^Pass rate for Grade 3 English, Spring 2026: \d+(\.\d)?%\.$/)).toBeTruthy();
    expect(screen.getByText(/^Highest: .+; lowest: .+\.$/)).toBeTruthy();
    expect(screen.getByRole("img", { name: "pass rate by school" })).toBeTruthy();
  });

  it("draws a trend as a line chart", async () => {
    useLocale();
    await renderAsk("初二出勤率的变化趋势");
    expect(screen.getByText(/^八年级的出勤率：2024秋季 .+ → 2026春季 .+。$/)).toBeTruthy();
    expect(screen.getByRole("img", { name: "各学期出勤率" })).toBeTruthy();
  });

  it("says when it did not understand or found no data", async () => {
    useLocale();
    await renderAsk("今天天气怎么样");
    expect(screen.getByRole("status").textContent).toContain("我还没听懂这个问题");
  });

  it("explains grades without exams", async () => {
    useLocale();
    await renderAsk("一年级数学平均分");
    expect(screen.getByText(/^没有符合这个问题的数据/)).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
});
