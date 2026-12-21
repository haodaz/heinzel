// Number and date formatting for the UI language (tag is a BCP 47 tag such as "zh-CN").

export function formatMoney(cents: number, tag: string, fractionDigits = 0): string {
  return new Intl.NumberFormat(tag, {
    style: "currency",
    currency: "CNY",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(cents / 100);
}

/** Short amounts for chart axes, e.g. "¥8M" or "¥800万". */
export function formatMoneyCompact(cents: number, tag: string, options = { maximumFractionDigits: 1 }): string {
  return new Intl.NumberFormat(tag, {
    style: "currency",
    currency: "CNY",
    currencyDisplay: "narrowSymbol",
    notation: "compact",
    ...options,
  }).format(cents / 100);
}

export function formatNumber(value: number, tag: string): string {
  return new Intl.NumberFormat(tag, { maximumFractionDigits: 0 }).format(value);
}

export function formatPercent(ratio: number, tag: string, signed = false): string {
  return new Intl.NumberFormat(tag, {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: signed ? "exceptZero" : "auto",
  }).format(ratio);
}

/** Short month name of a YYYY-MM key, e.g. "Mar" or "3月". */
export function formatMonth(month: string, tag: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(tag, { month: "short", timeZone: "UTC" }).format(Date.UTC(year, monthNumber - 1, 1));
}
