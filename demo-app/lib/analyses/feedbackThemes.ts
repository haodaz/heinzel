// Feedback themes: which topics teachers and parents write about, found with keyword rules (no AI at runtime).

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
    key: "homework",
    labelKey: "themeHomework",
    keywords: ["作业", "练习册", "减负", "homework", "worksheet"],
  },
  {
    key: "classSize",
    labelKey: "themeClassSize",
    keywords: ["班额", "人数", "分班", "座位", "大班", "class size", "crowded", "students in one class"],
  },
  {
    key: "canteen",
    labelKey: "themeCanteen",
    keywords: ["食堂", "午餐", "午饭", "饭菜", "伙食", "菜单", "canteen", "lunch", "meal"],
  },
  {
    key: "examPressure",
    labelKey: "themeExamPressure",
    keywords: ["考试", "测验", "月考", "统考", "排名", "分数", "压力", "exam", "test", "ranking", "pressure", "scores"],
  },
  {
    key: "facilities",
    labelKey: "themeFacilities",
    keywords: ["操场", "空调", "图书馆", "厕所", "实验室", "教室", "投影仪", "多媒体", "设施", "playground", "library", "toilet", "air conditioning", "lab", "projector"],
  },
  {
    key: "communication",
    labelKey: "themeCommunication",
    keywords: ["家长群", "家长会", "班主任", "沟通", "回复", "通知", "家访", "parent group", "parent meeting", "reply", "replies", "communication", "informed", "update"],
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
