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
    expect(translator("zh")("coursesCount", { count: 12 })).toBe("共 12 门课程");
    expect(translator("en")("seatsLeft", { count: 3 })).toBe("3 seats left");
  });

  it("opens in Chinese unless English was saved", () => {
    expect(pickLocale(undefined)).toBe("zh");
    expect(pickLocale("en")).toBe("en");
    expect(languageTag("zh")).toBe("zh-CN");
  });
});
