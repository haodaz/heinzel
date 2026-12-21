// The night crew's latest insight brief (written by the analyst into crew_reports.insight, see crew/src/report.ts),
// read defensively: the analysis wall shows whatever parts are well formed and an empty state before the first one.

export interface InsightTheme {
  theme: string;
  projectId: string;
  kind: string;
  count: number;
  quotes: string[];
}

export interface InsightRecommendation {
  rank: number;
  title: string;
  why: string;
}

export interface InsightBrief {
  createdAt: string | null;
  totalRequests: number;
  themes: InsightTheme[];
  insights: string[];
  recommendations: InsightRecommendation[];
}

const strings = (value: unknown, max: number): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "").slice(0, max) : [];

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/** The brief from the stored JSON, or null when there is nothing usable in it. */
export function parseInsightBrief(value: unknown, createdAt: string | null = null): InsightBrief | null {
  const data = record(value);
  if (!data) return null;
  const themes = (Array.isArray(data.themes) ? data.themes : [])
    .map(record)
    .filter((theme): theme is Record<string, unknown> => theme !== null && typeof theme.theme === "string")
    .slice(0, 12)
    .map((theme) => ({
      theme: String(theme.theme),
      projectId: typeof theme.projectId === "string" ? theme.projectId : "other",
      kind: typeof theme.kind === "string" ? theme.kind : "",
      count: typeof theme.count === "number" && Number.isFinite(theme.count) ? theme.count : 0,
      quotes: strings(theme.quotes, 3),
    }));
  const recommendations = (Array.isArray(data.recommendations) ? data.recommendations : [])
    .map(record)
    .filter((rec): rec is Record<string, unknown> => rec !== null && typeof rec.title === "string" && rec.title !== "")
    .slice(0, 5)
    .map((rec, i) => ({ rank: typeof rec.rank === "number" ? rec.rank : i + 1, title: String(rec.title), why: typeof rec.why === "string" ? rec.why : "" }));
  const insights = strings(data.insights, 5);
  if (themes.length === 0 && insights.length === 0 && recommendations.length === 0) return null;
  return {
    createdAt,
    totalRequests: typeof data.totalRequests === "number" ? data.totalRequests : 0,
    themes,
    insights,
    recommendations,
  };
}

/** Loads the latest brief; null on any failure (the wall then shows its live counts and the empty state). */
export async function loadInsightBrief(): Promise<InsightBrief | null> {
  try {
    const response = await fetch("/api/insight", { cache: "no-store" });
    if (!response.ok) return null;
    const body = (await response.json()) as { insight?: unknown };
    const insight = record(body.insight);
    return insight ? parseInsightBrief(insight, typeof insight.createdAt === "string" ? insight.createdAt : null) : null;
  } catch {
    return null;
  }
}
