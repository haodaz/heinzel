import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "@/app/page";
import ReadsPage from "@/app/notices/[id]/reads/page";
import NoticePage from "@/app/notices/[id]/page";
import ParentPage from "@/app/parent/page";
import TeacherPage from "@/app/teacher/page";
import { useLocale } from "./helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

const params = (id: string) => Promise.resolve({ id });

describe("pages", () => {
  it("shows the overview in Chinese when no language is saved", async () => {
    useLocale();
    render(await HomePage());
    expect(screen.getByRole("heading", { name: "概览" })).toBeTruthy();
    expect(screen.getByText("学校").previousElementSibling?.textContent).toBe("8");
    expect(screen.getByText("班级").previousElementSibling?.textContent).toBe("24");
    expect(screen.getByText("阅读率").previousElementSibling?.textContent).toMatch(/^\d{2}%$/);
  });

  it("lists the notices for teachers, filtered by school", async () => {
    useLocale("en");
    render(await TeacherPage({ searchParams: Promise.resolve({ school: "P01" }) }));
    expect(screen.getByRole("heading", { name: "Notices" })).toBeTruthy();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(within(row).getByText(/Yunxi Experimental Primary/)).toBeTruthy();
  });

  it("asks parents for the class first, then lists its notices with Confirm read", async () => {
    useLocale("zh");
    const { unmount } = render(await ParentPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText("请先选择孩子所在的班级。")).toBeTruthy();
    unmount();
    render(await ParentPage({ searchParams: Promise.resolve({ class: "J03-8-2" }) }));
    expect(screen.getByRole("heading", { name: "云溪南湖初级中学 · 八年级2班" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "我已阅读" }).length).toBeGreaterThan(0);
  });

  it("shows a notice and its read receipts", async () => {
    useLocale("en");
    const { unmount } = render(await NoticePage({ params: params("N001") }));
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.getByText("School")).toBeTruthy();
    unmount();
    render(await ReadsPage({ params: params("N001") }));
    expect(screen.getByRole("heading", { name: "Read receipts" })).toBeTruthy();
    expect(screen.getByText("Total")).toBeTruthy();
  });

  it("says so for an unknown notice", async () => {
    useLocale("en");
    render(await NoticePage({ params: params("N999") }));
    expect(screen.getByText("There is no such notice.")).toBeTruthy();
  });
});
