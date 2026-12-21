// Sales trend: revenue of the whole chain per month, with the change against the month before.

import type { SaleRow } from "../data";

export interface MonthTotal {
  /** YYYY-MM */
  month: string;
  revenueCents: number;
  units: number;
  /** Change in revenue against the previous month as a ratio (0.05 = +5%); null for the first month. */
  change: number | null;
}

export interface SalesTrend {
  months: MonthTotal[];
  best: MonthTotal | undefined;
}

export function salesTrend(sales: readonly SaleRow[]): SalesTrend {
  const byMonth = new Map<string, { revenueCents: number; units: number }>();
  for (const row of sales) {
    const month = row.date.slice(0, 7);
    const total = byMonth.get(month) ?? { revenueCents: 0, units: 0 };
    total.revenueCents += row.revenueCents;
    total.units += row.units;
    byMonth.set(month, total);
  }

  const entries = [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b));
  const months = entries.map(([month, current], index): MonthTotal => {
    const previous = entries[index - 1]?.[1];
    return {
      month,
      revenueCents: current.revenueCents,
      units: current.units,
      change: previous ? (previous.revenueCents - current.revenueCents) / previous.revenueCents : null,
    };
  });

  const best = months.reduce<MonthTotal | undefined>(
    (top, month) => (top === undefined || month.revenueCents > top.revenueCents ? month : top),
    undefined,
  );
  return { months, best };
}
