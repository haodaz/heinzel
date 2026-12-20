// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/uploads/route";
import { ConfigError } from "@/lib/env";
import { getSupabase } from "@/lib/supabase.server";
import { createFakeSupabase } from "../helpers/fakeSupabase";

vi.mock("@/lib/supabase.server", () => ({ getSupabase: vi.fn(), ATTACHMENTS_BUCKET: "attachments" }));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function useFake() {
  const fake = createFakeSupabase();
  fake.bucket.createSignedUploadUrl.mockImplementation(async (path: string) => ({
    data: { signedUrl: `https://example.supabase.co/storage/v1/object/upload/sign/attachments/${path}?token=t`, path, token: "t" },
    error: null,
  }));
  vi.mocked(getSupabase).mockReturnValue(fake.client as unknown as SupabaseClient);
  return fake;
}

function post(body: unknown) {
  return POST(new Request("http://localhost/api/uploads", { method: "POST", body: JSON.stringify(body) }));
}

beforeEach(() => {
  vi.mocked(getSupabase).mockReset();
});

describe("POST /api/uploads", () => {
  it("returns a new request id and one signed upload URL per file", async () => {
    const fake = useFake();

    const response = await post({
      files: [
        { fileName: "Login screen.png", sizeBytes: 2000 },
        { fileName: "data.csv", sizeBytes: 300 },
      ],
    });

    expect(response.status).toBe(201);
    const { requestId, uploads } = await response.json();
    expect(requestId).toMatch(UUID);
    expect(uploads).toHaveLength(2);
    expect(uploads[0]).toMatchObject({ fileName: "Login screen.png", mimeType: "image/png" });
    expect(uploads[1]).toMatchObject({ fileName: "data.csv", mimeType: "text/csv" });
    expect(uploads[0].attachmentId).toMatch(UUID);
    expect(fake.client.storage.from).toHaveBeenCalledWith("attachments");
    expect(fake.bucket.createSignedUploadUrl.mock.calls.map(([path]) => path)).toEqual([
      `requests/${requestId}/${uploads[0].attachmentId}-Login_screen.png`,
      `requests/${requestId}/${uploads[1].attachmentId}-data.csv`,
    ]);
    expect(uploads[0].signedUrl).toContain("token=t");
  });

  it.each([
    ["no files", { files: [] }],
    ["a forbidden type", { files: [{ fileName: "run.exe", sizeBytes: 10 }] }],
    ["a file over 10 MB", { files: [{ fileName: "big.pdf", sizeBytes: 11 * 1024 * 1024 }] }],
  ])("answers 400 for %s", async (_label, body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("invalid_upload");
    expect(getSupabase).not.toHaveBeenCalled();
  });

  it("answers 400 for a body that is not JSON", async () => {
    const response = await POST(new Request("http://localhost/api/uploads", { method: "POST", body: "{" }));
    expect(response.status).toBe(400);
  });

  it("answers 500 when signing fails", async () => {
    const fake = useFake();
    fake.bucket.createSignedUploadUrl.mockResolvedValueOnce({ data: null, error: { message: "bucket not found" } });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await post({ files: [{ fileName: "a.png", sizeBytes: 10 }] });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "upload_prepare_failed" });
    expect(consoleError).toHaveBeenCalledWith("sign upload: bucket not found");
  });

  it("answers 500 when Supabase is not configured", async () => {
    vi.mocked(getSupabase).mockImplementation(() => {
      throw new ConfigError("SUPABASE_URL must be an https URL");
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await post({ files: [{ fileName: "a.png", sizeBytes: 10 }] });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "server_misconfigured" });
  });
});
