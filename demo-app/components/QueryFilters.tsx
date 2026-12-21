"use client";

import Link from "next/link";
import { useState } from "react";
import type { DateRange } from "@/lib/data";

export interface FilterOption {
  value: string;
  label: string;
}

export type FilterLabel =
  | "store"
  | "allStores"
  | "category"
  | "allCategories"
  | "from"
  | "to"
  | "quickRanges"
  | "rangeYear"
  | "rangeQ4"
  | "rangeDecember"
  | "rangeLast30"
  | "apply"
  | "reset";

interface QueryFiltersProps {
  initial: { from: string; to: string; store: string; category: string };
  range: DateRange;
  stores: FilterOption[];
  categories: FilterOption[];
  labels: Record<FilterLabel, string>;
}

type QuickRange = "rangeYear" | "rangeQ4" | "rangeDecember" | "rangeLast30";

const QUICK_RANGES: QuickRange[] = ["rangeYear", "rangeQ4", "rangeDecember", "rangeLast30"];

function parseDay(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function toIsoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function quickRange(kind: QuickRange, range: DateRange): { from: string; to: string } {
  const end = parseDay(range.end);
  const year = end.getFullYear();
  const starts: Record<QuickRange, Date> = {
    rangeYear: parseDay(range.start),
    rangeQ4: new Date(year, 9, 1),
    rangeDecember: new Date(year, 11, 1),
    rangeLast30: new Date(year, end.getMonth(), end.getDate() - 29),
  };
  return { from: toIsoDay(starts[kind]), to: toIsoDay(end) };
}

/** A plain GET form: the query runs on the server and the URL can be shared. */
export function QueryFilters({ initial, range, stores, categories, labels }: Readonly<QueryFiltersProps>) {
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);

  function applyQuickRange(kind: QuickRange) {
    const next = quickRange(kind, range);
    setFrom(next.from);
    setTo(next.to);
  }

  return (
    <form className="filters card" method="get" action="/query">
      <div className="filter-row">
        <label>
          {labels.store}
          <select name="store" defaultValue={initial.store}>
            <option value="">{labels.allStores}</option>
            {stores.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          {labels.category}
          <select name="category" defaultValue={initial.category}>
            <option value="">{labels.allCategories}</option>
            {categories.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          {labels.from}
          <input
            type="date"
            name="from"
            min={range.start}
            max={range.end}
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          {labels.to}
          <input
            type="date"
            name="to"
            min={range.start}
            max={range.end}
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
      </div>
      <div className="filter-row">
        <span className="filter-caption">{labels.quickRanges}</span>
        {QUICK_RANGES.map((kind) => (
          <button key={kind} type="button" onClick={() => applyQuickRange(kind)}>
            {labels[kind]}
          </button>
        ))}
        <span className="filter-actions">
          <Link href="/query" className="button">
            {labels.reset}
          </Link>
          <button type="submit" className="primary">
            {labels.apply}
          </button>
        </span>
      </div>
    </form>
  );
}
