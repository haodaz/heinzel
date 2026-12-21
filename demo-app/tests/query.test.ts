import { describe, expect, it } from "vitest";
import { loadDataset } from "@/lib/data";
import { PAGE_SIZE, parseFilters, queryHref, runQuery, type QueryFilters } from "@/lib/query";

const dataset = loadDataset();

function filters(overrides: Partial<QueryFilters> = {}): QueryFilters {
  return { from: "2025-01-01", to: "2025-12-31", store: "", category: "", page: 1, swapped: false, ...overrides };
}

describe("parseFilters", () => {
  it("defaults to the whole year, all stores and categories, page 1", () => {
    expect(parseFilters({}, dataset)).toEqual(filters());
  });

  it("keeps valid values and takes the first of repeated ones", () => {
    expect(
      parseFilters({ from: "2025-03-01", to: ["2025-03-31", "2025-04-30"], store: "3", category: "dairy", page: "2" }, dataset),
    ).toEqual(filters({ from: "2025-03-01", to: "2025-03-31", store: "3", category: "dairy", page: 2 }));
  });

  it("clamps dates to the data and ignores malformed ones", () => {
    expect(parseFilters({ from: "2024-06-01", to: "2026-01-01" }, dataset)).toMatchObject({
      from: "2025-01-01",
      to: "2025-12-31",
    });
    expect(parseFilters({ from: "March", to: "2025-13" }, dataset)).toMatchObject({ from: "2025-01-01", to: "2025-12-31" });
  });

  it("swaps dates given in the wrong order and says so", () => {
    expect(parseFilters({ from: "2025-05-10", to: "2025-05-01" }, dataset)).toMatchObject({
      from: "2025-05-01",
      to: "2025-05-10",
      swapped: true,
    });
  });

  it("drops an unknown category and a bad page number", () => {
    expect(parseFilters({ category: "toys", page: "-3" }, dataset)).toMatchObject({ category: "", page: 1 });
    expect(parseFilters({ page: "abc" }, dataset).page).toBe(1);
  });
});

describe("runQuery", () => {
  it("includes both ends of the date range", () => {
    const result = runQuery(dataset, filters({ from: "2025-03-01", to: "2025-03-02" }));
    expect(result.matchCount).toBe(2 * 8 * 6);
    expect(new Set(result.rows.map((row) => row.date))).toEqual(new Set(["2025-03-01", "2025-03-02"]));
  });

  it("filters by store and category", () => {
    const result = runQuery(dataset, filters({ from: "2025-06-01", to: "2025-06-30", store: "2", category: "beverages" }));
    expect(result.matchCount).toBe(30);
    expect(result.rows.every((row) => row.store === "S03" && row.category === "beverages")).toBe(true);
  });

  it("lists the newest day first, then by store and category order", () => {
    const [first, second] = runQuery(dataset, filters({ from: "2025-04-01", to: "2025-04-30" })).rows;
    expect(first).toMatchObject({ date: "2025-04-30", store: "S01", category: "fresh" });
    expect(second).toMatchObject({ date: "2025-04-30", store: "S01", category: "dairy" });
  });

  it("pages through the rows and stops at the last page", () => {
    const page2 = runQuery(dataset, filters({ page: 2 }));
    expect(page2.rows).toHaveLength(PAGE_SIZE);
    expect(page2.pageCount).toBe(Math.ceil((365 * 48) / PAGE_SIZE));

    const beyond = runQuery(dataset, filters({ page: 9999 }));
    expect(beyond.page).toBe(beyond.pageCount);
    expect(beyond.rows.length).toBeGreaterThan(0);
  });

  it("totals a single matching row", () => {
    const result = runQuery(dataset, filters({ from: "2025-08-08", to: "2025-08-08", store: "5", category: "snacks" }));
    expect(result.rows).toHaveLength(1);
    expect(result.totals).toEqual({ units: result.rows[0].units, revenueCents: result.rows[0].revenueCents });
  });

  it("returns no rows and zero totals when nothing matches", () => {
    const empty = { ...dataset, sales: [] };
    expect(runQuery(empty, filters())).toMatchObject({ rows: [], matchCount: 0, page: 1, pageCount: 1 });
  });
});

describe("queryHref", () => {
  it("keeps the filters and adds the page", () => {
    expect(queryHref(filters({ store: "4", category: "dairy" }), 3)).toBe(
      "/query?from=2025-01-01&to=2025-12-31&store=4&category=dairy&page=3",
    );
    expect(queryHref(filters(), 1)).toBe("/query?from=2025-01-01&to=2025-12-31");
  });
});
