import { describe, expect, it } from "vitest";
import { salesTrend } from "@/lib/analyses/salesTrend";
import { loadDataset, sumRevenueCents, type SaleRow } from "@/lib/data";

function sale(date: string, revenueCents: number, units = 1): SaleRow {
  return { date, store: "S01", category: "fresh", units, revenueCents };
}

describe("salesTrend", () => {
  it("adds up revenue and units per month, in month order", () => {
    const { months } = salesTrend([sale("2025-02-03", 500, 2), sale("2025-01-31", 100), sale("2025-02-28", 700, 3)]);
    expect(months.map(({ month, revenueCents, units }) => ({ month, revenueCents, units }))).toEqual([
      { month: "2025-01", revenueCents: 100, units: 1 },
      { month: "2025-02", revenueCents: 1200, units: 5 },
    ]);
    expect(months[0].change).toBeNull();
  });

  it("finds the best month", () => {
    const { best } = salesTrend([sale("2025-01-01", 100), sale("2025-02-01", 900), sale("2025-03-01", 400)]);
    expect(best?.month).toBe("2025-02");
  });

  it("has nothing for no sales", () => {
    expect(salesTrend([])).toEqual({ months: [], best: undefined });
  });

  it("covers twelve months of the shipped data without losing revenue", () => {
    const { sales } = loadDataset();
    const { months } = salesTrend(sales);
    expect(months).toHaveLength(12);
    expect(months.reduce((sum, month) => sum + month.revenueCents, 0)).toBe(sumRevenueCents(sales));
  });
});
