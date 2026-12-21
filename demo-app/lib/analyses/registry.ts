// Every analysis page, in menu order. A new mining request = a module in lib/analyses/,
// a page in app/analysis/<slug>/page.tsx, its strings in the dictionary and one entry here.

import type { MessageKey } from "../i18n/dictionary";

export interface AnalysisEntry {
  slug: string;
  titleKey: MessageKey;
  summaryKey: MessageKey;
}

export const ANALYSES: readonly AnalysisEntry[] = [
  { slug: "score-trend", titleKey: "trendTitle", summaryKey: "trendSummary" },
  { slug: "school-comparison", titleKey: "comparisonTitle", summaryKey: "comparisonSummary" },
  { slug: "feedback-themes", titleKey: "themesTitle", summaryKey: "themesSummary" },
];

export function analysisHref(entry: AnalysisEntry): string {
  return `/analysis/${entry.slug}`;
}
