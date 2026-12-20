import { describe, expect, it } from "vitest";
import { issuePaths, newRequestSchema } from "@/lib/validation";

const valid = { sender: "Ada", text: "Fix the login button", language: "en" };

describe("newRequestSchema", () => {
  it("accepts and cleans up a valid request", () => {
    const result = newRequestSchema.parse({ sender: "  Ada   L ", text: "  Fix it\u0000 \n", language: "zh" });
    expect(result).toEqual({ sender: "Ada L", text: "Fix it", language: "zh" });
  });

  it("accepts text of exactly 10,000 characters", () => {
    expect(newRequestSchema.safeParse({ ...valid, text: "x".repeat(10_000) }).success).toBe(true);
  });

  it.each([
    ["blank text", { ...valid, text: "  \n " }, "text"],
    ["too long text", { ...valid, text: "x".repeat(10_001) }, "text"],
    ["blank sender", { ...valid, sender: "   " }, "sender"],
    ["too long sender", { ...valid, sender: "a".repeat(61) }, "sender"],
    ["unknown language", { ...valid, language: "de" }, "language"],
    ["missing text", { sender: "Ada", language: "en" }, "text"],
  ])("rejects %s", (_label, input, field) => {
    const result = newRequestSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(issuePaths(result.error!)).toEqual([field]);
  });
});
