// The sales query: filters from the URL, matching rows, one page of them and totals.

import type { Dataset, DateRange, SaleRow } from "./data";

export const PAGE_SIZE = 50;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type SearchParams = Record<string, string | string[] | undefined>;

export interface QueryFilters {
  from: string;
  to: string;
  /** Position of the store in the store list, or "" for all stores. */
  store: string;
  /** Category code, or "" for all categories. */
  category: string;
  page: number;
  /** True when the dates came in the wrong order and were swapped. */
  swapped: boolean;
}

export interface Totals {
  units: number;
  revenueCents: number;
}

export interface QueryResult {
  rows: SaleRow[];
  matchCount: number;
  page: number;
  pageCount: number;
  totals: Totals;
}

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function clampDate(value: string, range: DateRange, fallback: string): string {
  if (!ISO_DATE.test(value)) {
    return fallback;
  }
  if (value < range.start) {
    return range.start;
  }
  return value > range.end ? range.end : value;
}

export function parseFilters(params: SearchParams, dataset: Dataset): QueryFilters {
  const { range } = dataset;
  const from = clampDate(firstValue(params.from), range, range.start);
  const to = clampDate(firstValue(params.to), range, range.end);
  const category = firstValue(params.category);
  const page = Number.parseInt(firstValue(params.page), 10);
  return {
    from: from <= to ? from : to,
    to: from <= to ? to : from,
    store: firstValue(params.store),
    category: dataset.categories.some((item) => item.code === category) ? category : "",
    page: Number.isInteger(page) && page > 0 ? page : 1,
    swapped: from > to,
  };
}

function sumRows(rows: readonly SaleRow[]): Totals {
  return rows.reduce(
    (totals, row) => ({ units: totals.units + row.units, revenueCents: totals.revenueCents + row.revenueCents }),
    { units: 0, revenueCents: 0 },
  );
}

export function runQuery(dataset: Dataset, filters: QueryFilters): QueryResult {
  const storeIndex = Number(filters.store);
  const store = storeIndex ? dataset.stores[storeIndex] : undefined;
  const categoryOrder = new Map(dataset.categories.map((category, index) => [category.code, index]));

  const matching = dataset.sales.filter(
    (row) =>
      row.date >= filters.from &&
      row.date <= filters.to &&
      (store === undefined || row.store === store.code) &&
      (filters.category === "" || row.category === filters.category),
  );
  matching.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      a.store.localeCompare(b.store) ||
      (categoryOrder.get(a.category) ?? 0) - (categoryOrder.get(b.category) ?? 0),
  );

  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const rows = matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return { rows, matchCount: matching.length, page, pageCount, totals: sumRows(rows) };
}

/** Link to the same query on another page. */
export function queryHref(filters: QueryFilters, page: number): string {
  const params = new URLSearchParams({ from: filters.from, to: filters.to });
  if (filters.store !== "") {
    params.set("store", filters.store);
  }
  if (filters.category !== "") {
    params.set("category", filters.category);
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  return `/query?${params.toString()}`;
}
