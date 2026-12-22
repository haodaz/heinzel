import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SchoolComparisonPage from "@/app/analysis/school-comparison/page";
import { loadDataset } from "@/lib/data";
import { useLocale } from "../helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

describe("school comparison page", () => {
  it("lists the top and bottom three and ranks every school in the table, in Chinese", async () => {
    useLocale("zh");
    render(await SchoolComparisonPage());

    expect(screen.getByRole("heading", { name: "学校对比" })).toBeTruthy();
    expect(screen.getByText(/^2025—2026学年第二学期，/)).toBeTruthy();
    const top = screen.getByRole("heading", { name: "前三名" }).closest("section")!;
    const bottom = screen.getByRole("heading", { name: "后三名" }).closest("section")!;
    expect(within(top).getAllByRole("listitem")).toHaveLength(3);
    expect(within(bottom).getAllByRole("listitem")).toHaveLength(3);

    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(9);
    expect(within(rows[1]).getByText("1")).toBeTruthy();
    expect(within(table).getByText("云溪青山小学")).toBeTruthy();
    expect(within(table).getAllByText("初中")).toHaveLength(3);
    expect(screen.getByRole("columnheader", { name: "出勤率" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "各校平均分" })).toBeTruthy();
  });

  it("labels every bar of the average-score chart with the Chinese school name", async () => {
    useLocale("zh");
    render(await SchoolComparisonPage());

    const schools = loadDataset().schools;
    const chart = screen.getByRole("img", { name: "各校平均分" });
    const labels = Array.from(chart.querySelectorAll(".bar-label")).map((node) => node.textContent);
    expect(labels).toHaveLength(schools.length);
    expect([...labels].sort()).toEqual(schools.map((school) => school.name.zh).sort());
    for (const school of schools) {
      expect(labels.some((label) => label?.includes(school.name.en))).toBe(false);
    }
  });

  it("shows the English names", async () => {
    useLocale("en");
    render(await SchoolComparisonPage());
    expect(within(screen.getByRole("table")).getByText("Nanhu Junior High")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Top 3" })).toBeTruthy();
  });
});
