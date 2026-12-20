import { describe, expect, it } from "vitest";
import { MAX_ATTACHMENT_BYTES } from "@/lib/attachments";
import { issuePaths, newRequestSchema, uploadPlanSchema } from "@/lib/validation";

const valid = { sender: "Ada", text: "Fix the login button", language: "en" };
const REQUEST_ID = "11111111-1111-4111-8111-111111111111";
const ATTACHMENT_ID = "22222222-2222-4222-8222-222222222222";

describe("newRequestSchema", () => {
  it("accepts and cleans up a valid request", () => {
    const result = newRequestSchema.parse({ sender: "  Ada   L ", text: "  Fix it\u0000 \n", language: "zh" });
    expect(result).toEqual({ sender: "Ada L", text: "Fix it", language: "zh", attachments: [] });
  });

  it("accepts attachments together with their request id", () => {
    const result = newRequestSchema.parse({
      ...valid,
      requestId: REQUEST_ID,
      attachments: [{ attachmentId: ATTACHMENT_ID, fileName: " shot.png " }],
    });
    expect(result.attachments).toEqual([{ attachmentId: ATTACHMENT_ID, fileName: "shot.png" }]);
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
    ["attachments without a request id", { ...valid, attachments: [{ attachmentId: ATTACHMENT_ID, fileName: "a.png" }] }, "requestId"],
    ["a bad request id", { ...valid, requestId: "r1" }, "requestId"],
    [
      "duplicate attachment ids",
      {
        ...valid,
        requestId: REQUEST_ID,
        attachments: [
          { attachmentId: ATTACHMENT_ID, fileName: "a.png" },
          { attachmentId: ATTACHMENT_ID, fileName: "b.png" },
        ],
      },
      "attachments",
    ],
    [
      "an attachment of a forbidden type",
      { ...valid, requestId: REQUEST_ID, attachments: [{ attachmentId: ATTACHMENT_ID, fileName: "x.exe" }] },
      "attachments.0.fileName",
    ],
  ])("rejects %s", (_label, input, field) => {
    const result = newRequestSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(issuePaths(result.error!)).toEqual([field]);
  });
});

describe("uploadPlanSchema", () => {
  const file = { fileName: "shot.png", sizeBytes: 1000 };

  it("accepts one to five allowed files", () => {
    expect(uploadPlanSchema.safeParse({ files: [file] }).success).toBe(true);
    expect(uploadPlanSchema.safeParse({ files: Array.from({ length: 5 }, () => file) }).success).toBe(true);
  });

  it.each([
    ["no files", { files: [] }],
    ["six files", { files: Array.from({ length: 6 }, () => file) }],
    ["an empty file", { files: [{ ...file, sizeBytes: 0 }] }],
    ["a file over 10 MB", { files: [{ ...file, sizeBytes: MAX_ATTACHMENT_BYTES + 1 }] }],
    ["a fractional size", { files: [{ ...file, sizeBytes: 1.5 }] }],
    ["a forbidden type", { files: [{ ...file, fileName: "run.sh" }] }],
    ["a blank name", { files: [{ ...file, fileName: "  " }] }],
  ])("rejects %s", (_label, input) => {
    expect(uploadPlanSchema.safeParse(input).success).toBe(false);
  });
});
