import { describe, expect, it } from "vitest";
import { RECEIPT_TIME_ZONE, formatReceiptTime, formatRequestNumber, receiptFileName } from "@/lib/receipt";

describe("formatRequestNumber", () => {
  it.each([
    [1, "HZ-0001"],
    [7, "HZ-0007"],
    [123, "HZ-0123"],
    [9999, "HZ-9999"],
    [12345, "HZ-12345"],
  ])("shows %i as %s", (requestNumber, expected) => {
    expect(formatRequestNumber(requestNumber)).toBe(expected);
  });
});

describe("formatReceiptTime", () => {
  it("uses China time", () => {
    expect(RECEIPT_TIME_ZONE).toBe("Asia/Shanghai");
  });

  it("shows a UTC timestamp in China time, in Chinese and English", () => {
    // 10:00 UTC is 18:00 in Shanghai.
    expect(formatReceiptTime("2026-12-20T10:00:00Z", "zh")).toMatch(/2026年12月20日.*18:00/);
    expect(formatReceiptTime("2026-12-20T10:00:00Z", "en")).toMatch(/Dec 20, 2026.*6:00\sPM/);
  });

  it("moves to the next day in China when it is still the evening in UTC", () => {
    expect(formatReceiptTime("2026-12-20T17:30:00Z", "zh")).toMatch(/2026年12月21日.*01:30/);
  });
});

describe("receiptFileName", () => {
  it("names the image after the request number", () => {
    expect(receiptFileName(7)).toBe("heinzel-HZ-0007.png");
  });
});
