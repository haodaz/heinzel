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
  it("uses the saved choice", () => {
    expect(resolveLocale("en")).toBe("en");
    expect(resolveLocale("zh")).toBe("zh");
  });

  it("defaults to Chinese without a choice or with an unknown one", () => {
    expect(resolveLocale(null)).toBe("zh");
    expect(resolveLocale("")).toBe("zh");
    expect(resolveLocale("klingon")).toBe("zh");
  });
});

describe("htmlLang", () => {
  it("maps locales to html lang values", () => {
    expect(htmlLang("zh")).toBe("zh-CN");
    expect(htmlLang("en")).toBe("en");
  });
});
