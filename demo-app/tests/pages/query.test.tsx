import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import QueryPage from "@/app/query/page";
import { useLocale } from "../helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

async function renderQuery(params: Record<string, string>) {
  render(await QueryPage({ searchParams: Promise.resolve(params) }));
}

describe("query page", () => {
  it("shows one store's day in a category, in English", async () => {
    useLocale("en");
    await renderQuery({ from: "2025-03-01", to: "2025-03-01", store: "4", category: "dairy" });

    const table = screen.getByRole("table");
    const bodyRows = within(table).getAllByRole("row").slice(1, -1);
    expect(bodyRows).toHaveLength(1);
    expect(within(bodyRows[0]).getByText("Hangzhou West Lake")).toBeTruthy();
    expect(within(bodyRows[0]).getByText("Dairy")).toBeTruthy();
    expect(within(table).getByText("Total of all 1 matching rows")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Result pages" })).toBeNull();
  });

  it("keeps the chosen filters in the form", async () => {
    useLocale("en");
    await renderQuery({ from: "2025-03-01", to: "2025-03-05", store: "4", category: "dairy" });

    expect(screen.getByLabelText("Store")).toHaveProperty("value", "4");
    expect(screen.getByLabelText("Category")).toHaveProperty("value", "dairy");
    expect(screen.getByLabelText("From")).toHaveProperty("value", "2025-03-01");
    const to = screen.getByLabelText("To");
    expect(to).toHaveProperty("value", "2025-03-05");
    fireEvent.change(to, { target: { value: "2025-03-09" } });
    expect(to).toHaveProperty("value", "2025-03-09");
  });

  it("pages through a long result in Chinese", async () => {
    useLocale("zh");
    await renderQuery({ from: "2025-05-01", to: "2025-05-31", page: "2" });

    const pager = screen.getByRole("navigation", { name: "结果分页" });
    expect(within(pager).getByText("第 2 页，共 30 页")).toBeTruthy();
    expect(within(pager).getByRole("link", { name: "← 上一页" }).getAttribute("href")).toBe(
      "/query?from=2025-05-01&to=2025-05-31",
    );
    expect(within(pager).getByRole("link", { name: "下一页 →" }).getAttribute("href")).toBe(
      "/query?from=2025-05-01&to=2025-05-31&page=3",
    );
    expect(screen.getByRole("columnheader", { name: "销售额" })).toBeTruthy();
  });

  it("explains swapped dates and ignores an unknown category", async () => {
    useLocale("en");
    await renderQuery({ from: "2025-02-02", to: "2025-02-01", category: "toys" });
    expect(screen.getByRole("status").textContent).toBe("The start date was after the end date, so the two were swapped.");
    expect(screen.getByText("Total of all 96 matching rows")).toBeTruthy();
  });
});
