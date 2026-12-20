import { describe, expect, it } from "vitest";
import { dictionary, translator } from "@/lib/i18n/dictionary";

describe("dictionary", () => {
  it("has the same keys in Chinese and English", () => {
    expect(Object.keys(dictionary.zh).sort((a, b) => a.localeCompare(b))).toEqual(
      Object.keys(dictionary.en).sort((a, b) => a.localeCompare(b)),
    );
  });

  it.each(["zh", "en"] as const)("has no empty strings in %s", (locale) => {
    for (const [key, text] of Object.entries(dictionary[locale])) {
      expect(text.trim(), `${locale}.${key}`).not.toBe("");
    }
  });

  it("uses the same placeholders in both languages", () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort((a, b) => a.localeCompare(b));
    for (const [key, text] of Object.entries(dictionary.en)) {
      expect(placeholders(dictionary.zh[key as keyof typeof dictionary.zh]), key).toEqual(placeholders(text));
    }
  });
});

describe("translator", () => {
  it("returns the string in the chosen language", () => {
    expect(translator("zh")("navHome")).toBe("首页");
    expect(translator("en")("navHome")).toBe("Home");
  });
});
