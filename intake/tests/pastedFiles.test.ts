import { describe, expect, it } from "vitest";
import { carriesFiles, filesFromPaste, filesFromTransfer, screenshotName } from "@/lib/pastedFiles";

const at = new Date(2026, 11, 21, 9, 5, 7);
const png = (name: string) => new File(["png"], name, { type: "image/png" });

describe("pasted and dropped files", () => {
  it("names a screenshot 截图-HHMMSS", () => {
    expect(screenshotName(at)).toBe("截图-090507.png");
    expect(screenshotName(at, "jpg")).toBe("截图-090507.jpg");
  });

  it("renames unnamed clipboard images and keeps real file names", () => {
    const files = filesFromTransfer({ files: [png("image.png"), png(""), new File(["x"], "spec.pdf", { type: "application/pdf" })] }, at);
    expect(files.map((f) => f.name)).toEqual(["截图-090507.png", "截图-090507-2.png", "spec.pdf"]);
    expect(files[0].type).toBe("image/png");
    const jpeg = filesFromTransfer({ files: [new File(["j"], "image.jpeg", { type: "image/jpeg" })] }, at);
    expect(jpeg[0].name).toBe("截图-090507.jpg");
  });

  it("reads file items when the file list is empty", () => {
    const items = [
      { kind: "string", getAsFile: () => null },
      { kind: "file", getAsFile: () => png("image.png") },
    ];
    expect(filesFromTransfer({ files: [], items }, at).map((f) => f.name)).toEqual(["截图-090507.png"]);
  });

  it("knows whether a transfer carries files", () => {
    expect(carriesFiles({ types: ["Files"] })).toBe(true);
    expect(carriesFiles({ types: ["text/plain"], files: [] })).toBe(false);
    expect(carriesFiles(null)).toBe(false);
  });

  it("keeps text as text: no files, or only a picture of copied text (Word, Excel)", () => {
    expect(filesFromPaste({ files: [], types: ["text/plain"], getData: () => "hello" }, at)).toEqual([]);
    expect(filesFromPaste({ files: [png("image.png")], types: ["text/plain", "Files"], getData: () => "A1\tB1" }, at)).toEqual([]);
  });

  it("attaches a screenshot, and a copied file even with its name as text", () => {
    expect(filesFromPaste({ files: [png("image.png")], types: ["Files"], getData: () => "" }, at).map((f) => f.name)).toEqual(["截图-090507.png"]);
    const copied = new File(["x"], "report.xlsx");
    expect(filesFromPaste({ files: [copied], types: ["text/plain", "Files"], getData: () => "report.xlsx" }, at)).toEqual([copied]);
  });
});
