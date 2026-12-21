import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, isLocale, languageTag, pickLocale } from "@/lib/i18n/locale";

describe("pickLocale", () => {
  it("uses the saved choice", () => {
    expect(pickLocale("en")).toBe("en");
    expect(pickLocale("zh")).toBe("zh");
  });

  it("defaults to Chinese without a choice or with an unknown one", () => {
    expect(DEFAULT_LOCALE).toBe("zh");
    expect(pickLocale(undefined)).toBe("zh");
    expect(pickLocale("")).toBe("zh");
    expect(pickLocale("klingon")).toBe("zh");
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
