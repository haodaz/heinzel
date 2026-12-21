import { describe, expect, it } from "vitest";
import { feedbackPrefill, parseFeedbackSource, withFeedbackSource } from "@/lib/feedbackSource";

describe("parseFeedbackSource", () => {
  it.each([
    ["https://demo.aiyeban.com/", "https://demo.aiyeban.com/"],
    ["https://demo.aiyeban.com", "https://demo.aiyeban.com/"],
    ["https://demo.aiyeban.com/query?store=3&from=2025-12-01", "https://demo.aiyeban.com/query?store=3&from=2025-12-01"],
    ["https://DEMO.aiyeban.com:443/analysis/sales-trend", "https://demo.aiyeban.com/analysis/sales-trend"],
  ])("accepts the demo page %s", (from, expected) => {
    expect(parseFeedbackSource(from)).toBe(expected);
  });

  it.each([
    ["another host", "https://evil.example/query"],
    ["the intake host", "https://www.aiyeban.com/inbox"],
    ["a look-alike host", "https://demo.aiyeban.com.evil.example/"],
    ["a subdomain of the demo host", "https://x.demo.aiyeban.com/"],
    ["the demo host only in the query", "https://evil.example/?demo.aiyeban.com"],
    ["plain http", "http://demo.aiyeban.com/"],
    ["another port", "https://demo.aiyeban.com:8443/"],
    ["credentials", "https://user:secret@demo.aiyeban.com/"],
    ["a script URL", "javascript:alert(1)"],
    ["a data URL", "data:text/html,<script>alert(1)</script>"],
    ["a protocol-relative URL", "//demo.aiyeban.com/query"],
    ["a path", "/query"],
    ["text", "not a url"],
    ["an empty value", ""],
    ["a very long URL", `https://demo.aiyeban.com/${"a".repeat(2000)}`],
  ])("ignores %s", (_label, from) => {
    expect(parseFeedbackSource(from)).toBeNull();
  });

  it("ignores missing and repeated values", () => {
    expect(parseFeedbackSource(undefined)).toBeNull();
    expect(parseFeedbackSource(null)).toBeNull();
    expect(parseFeedbackSource(["https://demo.aiyeban.com/", "https://demo.aiyeban.com/query"])).toBeNull();
  });

  it("returns markup and line breaks only in encoded form", () => {
    const source = parseFeedbackSource("https://demo.aiyeban.com/query?x=<b>bold</b>\n#\"<img>");
    expect(source).toBe("https://demo.aiyeban.com/query?x=%3Cb%3Ebold%3C/b%3E#%22%3Cimg%3E");
  });
});

describe("withFeedbackSource", () => {
  it("adds the encoded source to a path", () => {
    expect(withFeedbackSource("/inbox", "https://demo.aiyeban.com/query?store=3&to=2025-12-31")).toBe(
      "/inbox?from=https%3A%2F%2Fdemo.aiyeban.com%2Fquery%3Fstore%3D3%26to%3D2025-12-31",
    );
  });

  it("leaves the path alone without a source", () => {
    expect(withFeedbackSource("/", null)).toBe("/");
  });
});

describe("feedbackPrefill", () => {
  it("starts with the page line and an empty line", () => {
    expect(feedbackPrefill("https://demo.aiyeban.com/query", "Page")).toBe("Page: https://demo.aiyeban.com/query\n\n");
    expect(feedbackPrefill("https://demo.aiyeban.com/query", "页面")).toBe("页面: https://demo.aiyeban.com/query\n\n");
  });

  it("is empty without a source", () => {
    expect(feedbackPrefill(null, "Page")).toBe("");
  });
});
