import { describe, expect, it } from "vitest";
import { REQUEST_COLUMNS, toIntakeRequest, type AttachmentRow, type RequestRow } from "@/lib/types";

const requestRow: RequestRow = {
  id: "r1",
  request_number: 7,
  created_at: "2026-12-20T10:00:00Z",
  updated_at: "2026-12-20T11:00:00Z",
  sender: "Ada",
  text: "Fix the login button",
  language: "en",
  status: "new",
  status_note: null,
};

const attachmentRow: AttachmentRow = {
  id: "a1",
  request_id: "r1",
  created_at: "2026-12-20T10:00:00Z",
  file_name: "screen.png",
  kind: "image",
  mime_type: "image/png",
  size_bytes: 1234,
  storage_path: "requests/r1/a1-screen.png",
};

describe("REQUEST_COLUMNS", () => {
  it("reads the request number from the database", () => {
    expect(REQUEST_COLUMNS.split(", ")).toContain("request_number");
  });
});

describe("toIntakeRequest", () => {
  it("maps database rows to the app shape", () => {
    expect(toIntakeRequest(requestRow, [attachmentRow])).toEqual({
      id: "r1",
      requestNumber: 7,
      createdAt: "2026-12-20T10:00:00Z",
      updatedAt: "2026-12-20T11:00:00Z",
      sender: "Ada",
      text: "Fix the login button",
      language: "en",
      status: "new",
      attachments: [
        {
          id: "a1",
          fileName: "screen.png",
          kind: "image",
          mimeType: "image/png",
          sizeBytes: 1234,
          storagePath: "requests/r1/a1-screen.png",
        },
      ],
    });
  });

  it("keeps the crew's note and defaults to no attachments", () => {
    const result = toIntakeRequest({ ...requestRow, status: "needs_you", status_note: "Which page?" });
    expect(result.statusNote).toBe("Which page?");
    expect(result.attachments).toEqual([]);
  });
});
