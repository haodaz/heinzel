import { describe, expect, it } from "vitest";
import { htmlLang, isLocale, resolveLocale } from "@/lib/i18n/locale";

describe("isLocale", () => {
  it("accepts zh and en only", () => {
    expect(isLocale("zh")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("de")).toBe(false);
    expect(isLocale(null)).toBe(false);
  });
});

describe("resolveLocale", () => {
  it("prefers the saved choice", () => {
    expect(resolveLocale("en", "zh-CN")).toBe("en");
    expect(resolveLocale("zh", "en-US")).toBe("zh");
  });

  it("falls back to the browser language", () => {
    expect(resolveLocale(null, "zh-TW")).toBe("zh");
    expect(resolveLocale(null, "ZH")).toBe("zh");
    expect(resolveLocale(null, "fr-FR")).toBe("en");
  });

  it("ignores an unknown saved value", () => {
    expect(resolveLocale("klingon", "zh-CN")).toBe("zh");
    expect(resolveLocale("klingon", undefined)).toBe("en");
  });
});

describe("htmlLang", () => {
  it("maps locales to html lang values", () => {
    expect(htmlLang("zh")).toBe("zh-CN");
    expect(htmlLang("en")).toBe("en");
  });
});
