import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import StoreRankingPage from "@/app/analysis/store-ranking/page";
import { useLocale } from "../helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

describe("store ranking page", () => {
  it("lists the top and bottom three and ranks every store in the table, in Chinese", async () => {
    useLocale("zh");
    render(await StoreRankingPage());

    expect(screen.getByRole("heading", { name: "门店排名" })).toBeTruthy();
    const top = screen.getByRole("heading", { name: "前三名" }).closest("section")!;
    const bottom = screen.getByRole("heading", { name: "后三名" }).closest("section")!;
    expect(within(top).getAllByRole("listitem")).toHaveLength(3);
    expect(within(bottom).getAllByRole("listitem")).toHaveLength(3);

    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(9);
    expect(within(rows[1]).getByText("1")).toBeTruthy();
    expect(within(screen.getByRole("table")).getByText("成都锦江店")).toBeTruthy();
    expect(screen.getByRole("img", { name: "各门店销售额" })).toBeTruthy();
  });
});
