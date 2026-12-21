import { describe, expect, it } from "vitest";
import { dateRangeOf, loadDataset, parseSalesCsv, sumRevenueCents } from "@/lib/data";

describe("parseSalesCsv", () => {
  it("skips the header and blank lines, handles CRLF and converts yuan to cents", () => {
    const rows = parseSalesCsv("date,store,category,units,revenue\r\n2025-01-01,S01,fresh,10,123.45\r\n\n");
    expect(rows).toEqual([{ date: "2025-01-01", store: "S01", category: "fresh", units: 10, revenueCents: 12345 }]);
  });
});

describe("dateRangeOf and sumRevenueCents", () => {
  const rows = parseSalesCsv(
    "h\n2025-02-01,S01,fresh,1,1.10\n2025-01-15,S01,fresh,1,2.20\n2025-03-01,S02,dairy,1,3.30\n",
  );

  it("finds the first and last day", () => {
    expect(dateRangeOf(rows)).toEqual({ start: "2025-01-15", end: "2025-03-01" });
    expect(dateRangeOf([])).toEqual({ start: "", end: "" });
  });

  it("sums revenue in cents without float drift", () => {
    expect(sumRevenueCents(rows)).toBe(660);
  });
});

describe("the shipped dataset", () => {
  const dataset = loadDataset();

  it("has 8 stores and 6 categories with names in both languages", () => {
    expect(dataset.stores).toHaveLength(8);
    expect(dataset.categories).toHaveLength(6);
    for (const item of [...dataset.stores, ...dataset.categories]) {
      expect(item.name.zh).not.toBe("");
      expect(item.name.en).not.toBe("");
    }
  });

  it("covers every day of 2025 for every store and category", () => {
    expect(dataset.range).toEqual({ start: "2025-01-01", end: "2025-12-31" });
    expect(new Set(dataset.sales.map((row) => row.date)).size).toBe(365);
    expect(dataset.sales).toHaveLength(365 * 8 * 6);
    expect(dataset.sales.every((row) => row.units > 0 && row.revenueCents > 0)).toBe(true);
  });

  it("has a few hundred comments in Chinese and English from known stores", () => {
    const storeCodes = new Set(dataset.stores.map((store) => store.code));
    expect(dataset.feedback.length).toBeGreaterThanOrEqual(200);
    expect(dataset.feedback.every((comment) => storeCodes.has(comment.store))).toBe(true);
    expect(new Set(dataset.feedback.map((comment) => comment.language))).toEqual(new Set(["zh", "en"]));
    expect(dataset.feedback.every((comment) => comment.rating >= 1 && comment.rating <= 5)).toBe(true);
  });

  it("is loaded once", () => {
    expect(loadDataset()).toBe(dataset);
  });
});
