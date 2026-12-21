import { describe, expect, it } from "vitest";
import { COMPLAINT_EXAMPLES, THEMES, feedbackThemes, sentimentOf, themesOf } from "@/lib/analyses/feedbackThemes";
import { loadDataset, type Feedback } from "@/lib/data";

function comment(id: string, text: string, rating: number, date = "2025-05-01"): Feedback {
  return { id, date, store: "S01", rating, language: "en", text };
}

describe("themesOf", () => {
  it.each([
    ["价格很实惠，比附近的超市便宜。", ["price"]],
    ["Half of the strawberries were ROTTEN.", ["freshness"]],
    ["排队结账等了二十分钟。收银员一直在玩手机。", ["staff", "queue"]],
    ["My usual yogurt is out of stock again.", ["stock"]],
    ["生鲜区有异味。", ["cleanliness"]],
    ["Parking is easy.", []],
  ])("finds the themes of %j", (text, expected) => {
    expect(themesOf(text)).toEqual(expected);
  });
});

describe("sentimentOf", () => {
  it("maps star ratings to sentiment", () => {
    expect([1, 2, 3, 4, 5].map((rating) => sentimentOf(rating))).toEqual(["negative", "negative", "neutral", "positive", "positive"]);
  });
});

describe("feedbackThemes", () => {
  it("counts comments per theme and sentiment, newest complaints first", () => {
    const result = feedbackThemes([
      comment("F1", "Too expensive.", 1, "2025-01-10"),
      comment("F2", "Great discounts.", 5),
      comment("F3", "Prices are high but the staff are friendly.", 3),
      comment("F4", "Prices went up.", 2, "2025-03-01"),
      comment("F5", "Near the metro.", 4),
    ]);

    const price = result.themes[0];
    expect(price).toMatchObject({ key: "price", total: 4, positive: 1, neutral: 1, negative: 2 });
    expect(price.complaints.map((item) => item.id)).toEqual(["F4", "F1"]);
    expect(result.themes.find((theme) => theme.key === "staff")).toMatchObject({ total: 1, neutral: 1 });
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
