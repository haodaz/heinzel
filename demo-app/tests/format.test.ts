import { describe, expect, it } from "vitest";
import { formatNumber, formatPercent, formatScore, formatScoreChange } from "@/lib/format";

describe("format", () => {
  it("formats counts and percentages", () => {
    expect(formatNumber(12_345.6, "en")).toBe("12,346");
    expect(formatNumber(5412, "zh-CN")).toBe("5,412");
    expect(formatPercent(0.9634, "en")).toBe("96.3%");
    expect(formatPercent(0.05, "en", true)).toBe("+5%");
  });

  it("formats scores with one decimal, or as asked", () => {
    expect(formatScore(81.56, "zh-CN")).toBe("81.6");
    expect(formatScore(80, "en")).toBe("80.0");
    expect(formatScore(70, "en", { minimumFractionDigits: 0, maximumFractionDigits: 0 })).toBe("70");
  });

  it("signs score changes", () => {
    expect(formatScoreChange(1.24, "en")).toBe("+1.2");
    expect(formatScoreChange(-0.8, "zh-CN")).toBe("-0.8");
    expect(formatScoreChange(0, "en")).toBe("0.0");
  });
});
