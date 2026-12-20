import { describe, expect, it } from "vitest";
import {
  ACCEPTED_EXTENSIONS,
  MAX_ATTACHMENT_BYTES,
  buildStoragePath,
  checkFiles,
  cleanFileName,
  fileTypeOf,
  requireFileType,
  safeFileName,
} from "@/lib/attachments";

describe("fileTypeOf", () => {
  it.each([
    ["screen.PNG", "image", "image/png"],
    ["photo.jpeg", "image", "image/jpeg"],
    ["spec.pdf", "document", "application/pdf"],
    ["notes.md", "document", "text/markdown"],
    ["plan.docx", "document", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ["data.xlsx", "spreadsheet", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    ["data.csv ", "spreadsheet", "text/csv"],
  ])("knows %s", (name, kind, mimeType) => {
    expect(fileTypeOf(name)).toEqual({ kind, mimeType });
  });

  it.each(["script.exe", "archive.zip", "README", "old.doc", "page.html", "image.svg"])("rejects %s", (name) => {
    expect(fileTypeOf(name)).toBeNull();
    expect(() => requireFileType(name)).toThrow();
  });

  it("lists every accepted extension for the file input", () => {
    expect(ACCEPTED_EXTENSIONS.split(",")).toEqual(
      expect.arrayContaining([".png", ".jpg", ".pdf", ".docx", ".md", ".xlsx", ".csv"]),
    );
  });
});

describe("safeFileName", () => {
  it.each([
    ["Login screen (1).png", "Login_screen_1.png"],
    ["résumé.pdf", "resume.pdf"],
    ["截图.png", "file.png"],
    ["产品 spec v2.docx", "spec_v2.docx"],
    [".png", "file.png"],
    ["../../etc/passwd.csv", "etc_passwd.csv"],
    ["Data.XLSX", "Data.xlsx"],
  ])("turns %s into %s", (input, expected) => {
    expect(safeFileName(input)).toBe(expected);
  });

  it("shortens long names", () => {
    expect(safeFileName(`${"a".repeat(200)}.md`)).toBe(`${"a".repeat(80)}.md`);
  });
});

describe("buildStoragePath", () => {
  it("puts the file under its request", () => {
    expect(buildStoragePath("r1", "a1", "Bug report.pdf")).toBe("requests/r1/a1-Bug_report.pdf");
  });
});

describe("cleanFileName", () => {
  it("drops control characters and surrounding spaces", () => {
    expect(cleanFileName(" a\u0000b\n.png ")).toBe("ab.png");
  });
});

describe("checkFiles", () => {
  const ok = { name: "a.png", size: 100 };

  it("accepts up to five allowed files", () => {
    expect(checkFiles([])).toBeNull();
    expect(checkFiles(Array.from({ length: 5 }, () => ok))).toBeNull();
    expect(checkFiles([{ name: "big.pdf", size: MAX_ATTACHMENT_BYTES }])).toBeNull();
  });

  it.each([
    ["too_many", Array.from({ length: 6 }, () => ok)],
    ["bad_type", [ok, { name: "virus.exe", size: 10 }]],
    ["empty", [{ name: "empty.csv", size: 0 }]],
    ["too_big", [{ name: "huge.pdf", size: MAX_ATTACHMENT_BYTES + 1 }]],
  ])("reports %s", (problem, files) => {
    expect(checkFiles(files)).toBe(problem);
  });
});
