// Number formatting for the UI language (tag is a BCP 47 tag such as "zh-CN").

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

/** A score out of 100, with one decimal by default, e.g. "81.6". */
export function formatScore(score: number, tag: string, options = { minimumFractionDigits: 1, maximumFractionDigits: 1 }): string {
  return new Intl.NumberFormat(tag, options).format(score);
}

/** A change in points with its sign, e.g. "+1.2" or "-0.8". */
export function formatScoreChange(points: number, tag: string): string {
  return new Intl.NumberFormat(tag, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  }).format(points);
}
