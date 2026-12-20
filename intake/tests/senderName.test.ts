import { describe, expect, it } from "vitest";
import { normalizeSenderName } from "@/lib/senderName";

describe("normalizeSenderName", () => {
  it("trims and folds spaces", () => {
    expect(normalizeSenderName("  Ada   Lovelace ")).toBe("Ada Lovelace");
  });

  it("replaces control characters", () => {
    expect(normalizeSenderName("Ada\u0000\nLovelace\t")).toBe("Ada Lovelace");
  });

  it("keeps Chinese names", () => {
    expect(normalizeSenderName("张 伟")).toBe("张 伟");
  });

  it("accepts 60 characters and rejects 61", () => {
    expect(normalizeSenderName("名".repeat(60))).toBe("名".repeat(60));
    expect(normalizeSenderName("a".repeat(61))).toBeNull();
  });

  it("counts an emoji as one character", () => {
    expect(normalizeSenderName("😀".repeat(60))).toBe("😀".repeat(60));
  });

  it.each(["", "   ", "\n\t", null, undefined])("rejects the empty value %j", (value) => {
    expect(normalizeSenderName(value)).toBeNull();
  });
});
