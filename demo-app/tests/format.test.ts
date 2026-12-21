import { describe, expect, it } from "vitest";
import { formatMoney, formatMonth, formatNumber, formatPercent } from "@/lib/format";

describe("format", () => {
  it("formats yuan amounts", () => {
    expect(formatMoney(123_456_789, "en")).toBe("¥1,234,568");
    expect(formatMoney(12_345, "zh-CN", 2)).toBe("¥123.45");
  });

  it("formats counts and percentages", () => {
    expect(formatNumber(12_345.6, "en")).toBe("12,346");
    expect(formatPercent(0.1234, "en")).toBe("12.3%");
    expect(formatPercent(0.05, "en", true)).toBe("+5%");
    expect(formatPercent(-0.05, "en", true)).toBe("-5%");
  });

  it("names months in both languages", () => {
    expect(formatMonth("2025-03", "en")).toBe("Mar");
    expect(formatMonth("2025-03", "zh-CN")).toBe("3月");
  });
});
