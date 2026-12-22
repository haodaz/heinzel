import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import QueryPage from "@/app/query/page";
import { useLocale } from "../helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

async function renderQuery(params: Record<string, string>) {
  render(await QueryPage({ searchParams: Promise.resolve(params) }));
}

describe("query page", () => {
  it("shows one class's result in one subject, in English", async () => {
    useLocale("en");
    await renderQuery({ from: "2025-04-24", to: "2025-04-24", school: "2", grade: "4", subject: "english" });

    const table = screen.getByRole("table");
    const bodyRows = within(table).getAllByRole("row").slice(1, -1);
    expect(bodyRows).toHaveLength(3);
    const second = bodyRows.find((row) => within(row).queryByText("Grade 4, Class 2"));
    expect(second).toBeTruthy();
    expect(within(second!).getByText("Guihua Road Primary")).toBeTruthy();
    expect(within(second!).getByText("Midterm exam")).toBeTruthy();
    expect(within(second!).getByText("83.0")).toBeTruthy();
    expect(within(second!).getByText("100%")).toBeTruthy();
    expect(within(table).getByText("All 3 matching results")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Result pages" })).toBeNull();
  });

  it("keeps the chosen filters in the form", async () => {
    useLocale("en");
    await renderQuery({ from: "2025-09-01", to: "2026-01-23", school: "5", grade: "7", subject: "math", term: "2025-2026-1" });

    expect(screen.getByLabelText("School")).toHaveProperty("value", "5");
    expect(screen.getByLabelText("Grade")).toHaveProperty("value", "7");
    expect(screen.getByLabelText("Subject")).toHaveProperty("value", "math");
    expect(screen.getByLabelText("Term")).toHaveProperty("value", "2025-2026-1");
    expect(screen.getByLabelText("From")).toHaveProperty("value", "2025-09-01");
    const to = screen.getByLabelText("To");
    expect(to).toHaveProperty("value", "2026-01-23");

    fireEvent.change(to, { target: { value: "2025-12-31" } });
    expect(to).toHaveProperty("value", "2025-12-31");
    expect(screen.getByLabelText("Term")).toHaveProperty("value", "");
  });

  it("pages through a long result in Chinese", async () => {
    useLocale("zh");
    await renderQuery({ from: "2025-11-13", to: "2025-11-13", page: "2" });

    const pager = screen.getByRole("navigation", { name: "结果分页" });
    expect(within(pager).getByText("第 2 页，共 8 页")).toBeTruthy();
    expect(within(pager).getByRole("link", { name: "← 上一页" }).getAttribute("href")).toBe("/query?from=2025-11-13&to=2025-11-13");
    expect(within(pager).getByRole("link", { name: "下一页 →" }).getAttribute("href")).toBe(
      "/query?from=2025-11-13&to=2025-11-13&page=3",
    );
    expect(screen.getByRole("columnheader", { name: "平均分" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "及格率" })).toBeTruthy();
    expect(screen.getAllByText("期中考试").length).toBeGreaterThan(0);
  });

  it("offers 体育 after the existing subjects and shows the empty state when it has no results", async () => {
    useLocale("zh");
    await renderQuery({});

    const subject = screen.getByLabelText("科目") as HTMLSelectElement;
    const options = within(subject).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["全部科目", "语文", "数学", "英语", "科学", "体育"]);
    const pe = within(subject).getByRole("option", { name: "体育" }) as HTMLOptionElement;
    expect(pe.disabled).toBe(false);
    fireEvent.change(subject, { target: { value: pe.value } });
    expect(subject.value).toBe("pe");

    cleanup();
    await renderQuery({ subject: "pe" });
    expect(screen.getByLabelText("科目")).toHaveProperty("value", "pe");
    expect(screen.getByText("没有符合条件的成绩记录。一、二年级不安排纸笔考试。")).toBeTruthy();
  });

  it("explains swapped dates and an empty result", async () => {
    useLocale("en");
    await renderQuery({ from: "2025-02-02", to: "2025-02-01", grade: "1" });
    expect(screen.getByRole("status").textContent).toBe("The start date was after the end date, so the two were swapped.");
    expect(screen.getByText("No exam results match these filters. Grades 1 and 2 sit no written exams.")).toBeTruthy();
  });
});
