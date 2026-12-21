// Store ranking: stores by revenue, with their share of the chain and second-half vs. first-half growth.

import type { Dataset, Store } from "../data";

export const HIGHLIGHT_COUNT = 3;

export type RankGroup = "top" | "middle" | "bottom";

export interface StoreRank {
  store: Store;
  rank: number;
  revenueCents: number;
  /** Share of the chain's revenue, 0..1. */
  share: number;
  /** Second half of the year against the first half, as a ratio; null without first-half sales. */
  growth: number | null;
  group: RankGroup;
}

function groupOf(index: number, count: number): RankGroup {
  if (index < HIGHLIGHT_COUNT) {
    return "top";
  }
  return index >= count - HIGHLIGHT_COUNT ? "bottom" : "middle";
}

export function storeRanking({ stores, sales }: Pick<Dataset, "stores" | "sales">): StoreRank[] {
  const halves = new Map(stores.map((store) => [store.code, { first: 0, second: 0 }]));
  for (const row of sales) {
    const half = halves.get(row.store);
    if (half === undefined) {
      continue;
    }
    if (row.date.slice(5) < "07-01") {
      half.first += row.revenueCents;
    } else {
      half.second += row.revenueCents;
    }
  }

  const ranked = stores
    .map((store) => {
      const { first, second } = halves.get(store.code) ?? { first: 0, second: 0 };
      return { store, revenueCents: first + second, growth: first > 0 ? (second - first) / first : null };
    })
    .sort((a, b) => b.revenueCents - a.revenueCents);
  const chainTotal = ranked.reduce((sum, entry) => sum + entry.revenueCents, 0);

  return ranked.map((entry, index) => ({
    ...entry,
    rank: index + 1,
    share: chainTotal > 0 ? entry.revenueCents / chainTotal : 0,
    group: groupOf(index, ranked.length),
  }));
}
