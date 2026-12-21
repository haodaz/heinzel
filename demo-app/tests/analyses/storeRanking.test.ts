import { describe, expect, it } from "vitest";
import { storeRanking } from "@/lib/analyses/storeRanking";
import { loadDataset, type SaleRow, type Store } from "@/lib/data";

function store(code: string): Store {
  return { code, name: { zh: code, en: code }, city: { zh: "", en: "" } };
}

function sale(storeCode: string, date: string, revenueCents: number): SaleRow {
  return { date, store: storeCode, category: "fresh", units: 1, revenueCents };
}

describe("storeRanking", () => {
  it("ranks by revenue with share and half-year growth", () => {
    const ranking = storeRanking({
      stores: [store("A"), store("B")],
      sales: [sale("A", "2025-03-01", 100), sale("A", "2025-09-01", 150), sale("B", "2025-08-01", 750), sale("X", "2025-01-01", 5)],
    });
    expect(ranking.map(({ store: { code }, rank, revenueCents, share, growth }) => ({ code, rank, revenueCents, share, growth }))).toEqual([
      { code: "B", rank: 1, revenueCents: 750, share: 0.75, growth: null },
      { code: "A", rank: 2, revenueCents: 250, share: 0.25, growth: 0.5 },
    ]);
  });

  it("splits the shipped stores into top 3, middle and bottom 3", () => {
    const ranking = storeRanking(loadDataset());
    expect(ranking).toHaveLength(8);
    expect(ranking.map((entry) => entry.group)).toEqual(["top", "top", "top", "middle", "middle", "bottom", "bottom", "bottom"]);
    expect(ranking.reduce((sum, entry) => sum + entry.share, 0)).toBeCloseTo(1, 10);
    for (let index = 1; index < ranking.length; index += 1) {
      expect(ranking[index - 1].revenueCents).toBeGreaterThanOrEqual(ranking[index].revenueCents);
    }
  });
});
