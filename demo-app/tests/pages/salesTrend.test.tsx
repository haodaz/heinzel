import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SalesTrendPage from "@/app/analysis/sales-trend/page";
import { useLocale } from "../helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

describe("sales trend page", () => {
  it("shows the chart and one row per month in Chinese", async () => {
    useLocale("zh");
    render(await SalesTrendPage());

    expect(screen.getByRole("heading", { name: "销售趋势" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "全部门店每月销售额" })).toBeTruthy();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(13);
    expect(within(rows[1]).getByText("1月")).toBeTruthy();
    expect(screen.getByText(/^最佳月份：/)).toBeTruthy();
  });

  it("shows English month names", async () => {
    useLocale("en");
    render(await SalesTrendPage());
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(within(rows[12]).getByText("Dec")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "vs. previous month" })).toBeTruthy();
  });
});
