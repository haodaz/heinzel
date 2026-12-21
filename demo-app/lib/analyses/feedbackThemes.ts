// Feedback themes: which topics customers write about, found with keyword rules (no AI at runtime).

import type { Feedback } from "../data";
import type { MessageKey } from "../i18n/dictionary";

interface ThemeRule {
  key: string;
  labelKey: MessageKey;
  /** Lower-case words in Chinese and English; a comment belongs to the theme if it contains any of them. */
  keywords: readonly string[];
}

export const THEMES = [
  {
    key: "price",
    labelKey: "themePrice",
    keywords: ["价格", "贵", "便宜", "实惠", "优惠", "划算", "性价比", "price", "cheap", "expensive", "pricey", "discount", "bargain", "value for money"],
  },
  {
    key: "freshness",
    labelKey: "themeFreshness",
    keywords: ["新鲜", "烂", "过期", "蔻", "fresh", "stale", "rotten", "expired", "wilted", "mouldy"],
  },
  {
    key: "staff",
    labelKey: "themeStaff",
    keywords: ["店员", "服务", "态度", "收银员", "工作人员", "staff", "cashier", "employee", "friendly", "rude", "helpful"],
  },
  {
    key: "queue",
    labelKey: "themeQueue",
    keywords: ["排队", "结账", "等了", "收银台", "queue", "wait", "checkout", "long line"],
  },
  {
    key: "stock",
    labelKey: "themeStock",
    keywords: ["缺货", "没货", "断货", "补货", "out of stock", "sold out", "empty shelves", "restock", "in stock"],
  },
  {
    key: "cleanliness",
    labelKey: "themeCleanliness",
    keywords: ["干净", "脏", "整洁", "卫生", "异味", "clean", "dirty", "messy", "smell", "tidy"],
  },
] as const satisfies readonly ThemeRule[];

export type ThemeKey = (typeof THEMES)[number]["key"];
export type Sentiment = "positive" | "neutral" | "negative";

export const COMPLAINT_EXAMPLES = 3;

export interface ThemeSummary {
  key: ThemeKey;
  labelKey: MessageKey;
  total: number;
  positive: number;
  neutral: number;
  negative: number;
  /** The newest negative comments, at most COMPLAINT_EXAMPLES. */
  complaints: Feedback[];
}

export interface FeedbackThemes {
  themes: ThemeSummary[];
  /** Comments that match no theme. */
  unmatched: number;
  total: number;
}

export function sentimentOf(rating: number): Sentiment {
  if (rating >= 4) {
    return "positive";
  }
  return rating <= 2 ? "negative" : "neutral";
}

export function themesOf(text: string): ThemeKey[] {
  const lower = text.toLowerCase();
  return THEMES.filter((theme) => theme.keywords.some((keyword) => lower.includes(keyword))).map((theme) => theme.key);
}

export function feedbackThemes(feedback: readonly Feedback[]): FeedbackThemes {
  const summaries = new Map<ThemeKey, ThemeSummary>(
    THEMES.map((theme) => [
      theme.key,
      { key: theme.key, labelKey: theme.labelKey, total: 0, positive: 0, neutral: 0, negative: 0, complaints: [] },
    ]),
  );
  let unmatched = 0;

  for (const comment of feedback) {
    const keys = themesOf(comment.text);
    if (keys.length === 0) {
      unmatched += 1;
    }
    const sentiment = sentimentOf(comment.rating);
    for (const key of keys) {
      const summary = summaries.get(key);
      if (summary !== undefined) {
        summary.total += 1;
        summary[sentiment] += 1;
        if (sentiment === "negative") {
          summary.complaints.push(comment);
        }
      }
    }
  }

  const themes = [...summaries.values()]
    .map((summary) => ({
      ...summary,
      complaints: summary.complaints
        .toSorted((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
        .slice(0, COMPLAINT_EXAMPLES),
    }))
    .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
  return { themes, unmatched, total: feedback.length };
}
