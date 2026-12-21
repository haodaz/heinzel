import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ANALYSES, analysisHref } from "@/lib/analyses/registry";
import { dictionary } from "@/lib/i18n/dictionary";

describe("analysis registry", () => {
  it.each(ANALYSES.map((entry) => [entry.slug, entry]))("%s has a page and strings in both languages", (slug, entry) => {
    expect(existsSync(path.join(process.cwd(), "app", "analysis", slug, "page.tsx"))).toBe(true);
    expect(dictionary.zh[entry.titleKey]).toBeTruthy();
    expect(dictionary.en[entry.summaryKey]).toBeTruthy();
    expect(analysisHref(entry)).toBe(`/analysis/${slug}`);
  });

  it("uses each slug once", () => {
    expect(new Set(ANALYSES.map((entry) => entry.slug)).size).toBe(ANALYSES.length);
  });
});
