import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COMPLAINT_EXAMPLES, THEMES, feedbackThemes, sentimentOf, themesOf } from "@/lib/analyses/feedbackThemes";
import { loadDataset, type Feedback } from "@/lib/data";

function comment(id: string, text: string, rating: number, date = "2025-05-01"): Feedback {
  return { id, date, school: "P01", role: "parent", rating, language: "en", text };
}

interface Templates {
  themes: Record<string, Record<string, Record<string, Record<string, string[]>>>>;
  unclassified: Record<string, string[]>;
}

const templates = JSON.parse(
  readFileSync(path.join(process.cwd(), "scripts", "feedback-templates.json"), "utf8"),
) as Templates;

describe("themesOf", () => {
  it.each([
    ["作业太多了，孩子每天写到十点多。", ["homework"]],
    ["There are 52 students in one class, far too CROWDED.", ["classSize"]],
    ["食堂的菜太油太咸。家长群消息太多，工作时根本看不过来。", ["canteen", "communication"]],
    ["Weekly tests put too much pressure on the kids.", ["examPressure"]],
    ["厕所太少，课间要排很久。", ["facilities"]],
    ["校车每天都很准时，司机很负责。", []],
  ])("finds the themes of %j", (text, expected) => {
    expect(themesOf(text)).toEqual(expected);
  });

  it("finds the intended theme in every generator sentence", () => {
    for (const [theme, roles] of Object.entries(templates.themes)) {
      const sentences = Object.values(roles).flatMap((languages) => Object.values(languages).flatMap((tones) => Object.values(tones).flat()));
      for (const sentence of sentences) {
        expect(themesOf(sentence), sentence).toContain(theme);
      }
    }
  });

  it("leaves after-school service and school bus comments unclassified", () => {
    for (const sentence of Object.values(templates.unclassified).flat()) {
      expect(themesOf(sentence), sentence).toEqual([]);
    }
  });
});

describe("sentimentOf", () => {
  it("maps satisfaction ratings to sentiment", () => {
    expect([1, 2, 3, 4, 5].map((rating) => sentimentOf(rating))).toEqual(["negative", "negative", "neutral", "positive", "positive"]);
  });
});

describe("feedbackThemes", () => {
  it("counts comments per theme and sentiment, newest concerns first", () => {
    const result = feedbackThemes([
      comment("F1", "Too much homework.", 1, "2025-01-10"),
      comment("F2", "Homework is short and focused.", 5),
      comment("F3", "Homework is fine but the canteen food is cold.", 3),
      comment("F4", "Endless worksheets every weekend.", 2, "2025-03-01"),
      comment("F5", "The school bus is always on time.", 4),
    ]);

    const homework = result.themes[0];
    expect(homework).toMatchObject({ key: "homework", total: 4, positive: 1, neutral: 1, negative: 2 });
    expect(homework.complaints.map((item) => item.id)).toEqual(["F4", "F1"]);
    expect(result.themes.find((theme) => theme.key === "canteen")).toMatchObject({ total: 1, neutral: 1 });
    expect(result.unmatched).toBe(1);
    expect(result.total).toBe(5);
  });

  it("finds every theme in the shipped comments and leaves some unmatched", () => {
    const result = feedbackThemes(loadDataset().feedback);
    expect(result.themes).toHaveLength(THEMES.length);
    for (const theme of result.themes) {
      expect(theme.total).toBeGreaterThan(0);
      expect(theme.positive + theme.neutral + theme.negative).toBe(theme.total);
      expect(theme.complaints.length).toBeLessThanOrEqual(COMPLAINT_EXAMPLES);
      expect(theme.complaints.every((item) => item.rating <= 2)).toBe(true);
    }
    expect(result.unmatched).toBeGreaterThan(0);
    expect(result.themes.map((theme) => theme.total)).toEqual(
      result.themes.map((theme) => theme.total).toSorted((a, b) => b - a),
    );
  });
});
