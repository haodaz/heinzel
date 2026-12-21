import { describe, expect, it } from "vitest";
import { isLocale, languageTag, localeFromAcceptLanguage, pickLocale } from "@/lib/i18n/locale";

describe("localeFromAcceptLanguage", () => {
  it.each([
    ["zh-CN,zh;q=0.9,en;q=0.8", "zh"],
    ["en-US,en;q=0.9", "en"],
    ["en;q=0.5, zh-TW;q=0.8", "zh"],
    ["fr-FR,fr;q=0.9,zh;q=0.7,en;q=0.6", "zh"],
    ["de-DE", "en"],
    ["zh;q=0, en", "en"],
    ["", "en"],
  ] as const)("reads %j as %s", (header, expected) => {
    expect(localeFromAcceptLanguage(header)).toBe(expected);
  });

  // Equal weights fall back to the order in the header. That order is the position each
  // part is given explicitly, not whatever extra arguments Array.prototype.map passes
  // (SonarQube typescript:S7727), so these pin the tie-break to header order.
  it.each([
    ["en, zh", "en"],
    ["zh, en", "zh"],
    ["en;q=0.8, zh;q=0.8", "en"],
    ["zh-TW;q=0.8, en-GB;q=0.8", "zh"],
    ["fr, de, en, zh", "en"],
    ["fr, de, zh, en", "zh"],
  ] as const)("breaks a weight tie in %j by header order (%s)", (header, expected) => {
    expect(localeFromAcceptLanguage(header)).toBe(expected);
  });

  it("defaults to English without a header", () => {
    expect(localeFromAcceptLanguage(null)).toBe("en");
  });
});

describe("pickLocale", () => {
  it("prefers the saved choice", () => {
    expect(pickLocale("en", "zh-CN")).toBe("en");
    expect(pickLocale("zh", "en-US")).toBe("zh");
  });

  it("ignores an unknown saved value", () => {
    expect(pickLocale("klingon", "zh-CN")).toBe("zh");
    expect(pickLocale(undefined, "en-GB")).toBe("en");
  });
});

describe("isLocale and languageTag", () => {
  it("knows zh and en only", () => {
    expect(isLocale("zh")).toBe(true);
    expect(isLocale("de")).toBe(false);
    expect(isLocale(null)).toBe(false);
    expect(languageTag("zh")).toBe("zh-CN");
    expect(languageTag("en")).toBe("en");
  });
});
