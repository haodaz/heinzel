import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LandingPage from "@/app/page";
import OverviewPage from "@/app/overview/page";
import ReadsPage from "@/app/notices/[id]/reads/page";
import NoticePage from "@/app/notices/[id]/page";
import ParentPage from "@/app/parent/page";
import TeacherPage from "@/app/teacher/page";
import { useLocale } from "./helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

const params = (id: string) => Promise.resolve({ id });

describe("pages", () => {
  it("opens on the landing page in Chinese: what the product is, who it is for, what to try, and feedback", async () => {
    useLocale();
    render(await LandingPage());
    expect(screen.getByRole("heading", { level: 1, name: "云溪家校信使" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "给谁用" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual([
      "一键整理",
      "大字版和英文版",
      "催读清单",
    ]);
    expect(screen.getByRole("link", { name: "试一试：一键整理一份通知 →" }).getAttribute("href")).toBe("/teacher/new");
    expect(screen.getByRole("link", { name: "看看家长收到什么" }).getAttribute("href")).toMatch(/^\/parent\?class=/);
    const tryList = screen.getByRole("heading", { name: "在这里你可以" }).nextElementSibling as HTMLElement;
    expect(within(tryList).getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByRole("link", { name: "提需求" }).getAttribute("href")).toBe("https://www.aiyeban.com/inbox");
    expect(screen.getByText("演示版：规则生成，不调用大模型")).toBeTruthy();
  });

  it("shows the landing page in English when English is saved", async () => {
    useLocale("en");
    render(await LandingPage());
    expect(screen.getByRole("heading", { level: 1, name: "Yunxi Parent Messenger" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "What you can try" })).toBeTruthy();
  });

  it("shows the overview in Chinese when no language is saved", async () => {
    useLocale();
    render(await OverviewPage());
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

  it("labels a notice's attachment in Chinese when Chinese is saved", async () => {
    useLocale("zh");
    const { container } = render(await NoticePage({ params: params("N039") }));
    expect(screen.getByText("附件").nextElementSibling?.textContent).toBe("📎 期末考试时间表.pdf");
    expect(container.textContent).not.toContain("Attachment");
  });

  it("labels a notice's attachment in English when English is saved", async () => {
    useLocale("en");
    render(await NoticePage({ params: params("N039") }));
    expect(screen.getByText("Attachment").nextElementSibling?.textContent).toBe("📎 期末考试时间表.pdf");
  });

  it("lists the parents who have not read a notice, with a reminder to send them all", async () => {
    useLocale("zh");
    render(await ReadsPage({ params: params("N039") }));
    const unread = screen.getAllByRole("row").at(-1)?.children[3]?.textContent;
    expect(screen.getByText(`还有 ${unread} 位家长没读，一键提醒`)).toBeTruthy();
    expect(screen.getByRole("button", { name: `一键提醒 ${unread} 位家长` })).toBeTruthy();
    expect(screen.getByText(/《期末考试安排》这条通知/)).toBeTruthy();
    expect(screen.getAllByRole("list").length).toBeGreaterThan(0);
  });

  it("shows each class's read rate as read out of parents, never above 100%, and the total unchanged", async () => {
    useLocale("zh");
    const { container } = render(await ReadsPage({ params: params("N039") }));
    const table = container.querySelector("table")!;
    const cells = (row: Element) => Array.from(row.children).map((cell) => cell.textContent ?? "");
    const bodyRows = Array.from(table.querySelectorAll("tbody tr")).map(cells);
    expect(bodyRows.length).toBeGreaterThan(0);
    for (const [, parents, read, , rate] of bodyRows) {
      const expected = Math.round((Number(read.replace(/,/g, "")) / Number(parents.replace(/,/g, ""))) * 100);
      expect(rate).toBe(`${expected}%`);
      expect(expected).toBeLessThanOrEqual(100);
    }
    expect(bodyRows.find((row) => row[0] === "七年级1班")?.[4]).toBe("97%");
    expect(table.textContent).not.toMatch(/3,500%|350%/);
    expect(cells(table.querySelector("tfoot tr")!)[4]).toBe("85%");
  });

  it("says so for an unknown notice", async () => {
    useLocale("en");
    render(await NoticePage({ params: params("N999") }));
    expect(screen.getByText("There is no such notice.")).toBeTruthy();
  });
});
