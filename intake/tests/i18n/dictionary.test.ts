import { describe, expect, it } from "vitest";
import { dictionary } from "@/lib/i18n/dictionary";

describe("dictionary", () => {
  it("has the same keys in Chinese and English", () => {
    expect(Object.keys(dictionary.zh).sort()).toEqual(Object.keys(dictionary.en).sort());
  });

  it.each(["zh", "en"] as const)("has no empty strings in %s", (locale) => {
    for (const [key, text] of Object.entries(dictionary[locale])) {
      expect(text.trim(), `${locale}.${key}`).not.toBe("");
    }
  });
});
