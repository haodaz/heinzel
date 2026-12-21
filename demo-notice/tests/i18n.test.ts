import { describe, expect, it } from "vitest";
import { dictionary, translator } from "@/lib/i18n/dictionary";
import { languageTag, pickLocale } from "@/lib/i18n/locale";

describe("the dictionary", () => {
  it("has every string in both languages", () => {
    expect(Object.keys(dictionary.zh).sort((a, b) => a.localeCompare(b))).toEqual(
      Object.keys(dictionary.en).sort((a, b) => a.localeCompare(b)),
    );
    for (const value of [...Object.values(dictionary.zh), ...Object.values(dictionary.en)]) expect(value).toBeTruthy();
  });

  it("fills placeholders", () => {
    expect(translator("zh")("teacherCount", { count: 12 })).toBe("共 12 条通知");
    expect(translator("en")("pageOf", { page: 2, pages: 4 })).toBe("Page 2 of 4");
  });

  it("opens in Chinese unless English was saved", () => {
    expect(pickLocale(undefined)).toBe("zh");
    expect(pickLocale("en")).toBe("en");
    expect(pickLocale("fr")).toBe("zh");
    expect(languageTag("zh")).toBe("zh-CN");
  });
});
