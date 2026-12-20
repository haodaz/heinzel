// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/attachments/[id]/route";
import { ConfigError } from "@/lib/env";
import { getSupabase } from "@/lib/supabase.server";
import { createFakeSupabase, type QueryResult } from "../helpers/fakeSupabase";

vi.mock("@/lib/supabase.server", () => ({ getSupabase: vi.fn(), ATTACHMENTS_BUCKET: "attachments" }));

const ID = "22222222-2222-4222-8222-222222222222";
const STORAGE_PATH = `requests/r1/${ID}-shot.png`;
const SIGNED_URL = "https://example.supabase.co/storage/v1/object/sign/attachments/x?token=t&download=shot.png";

function useFake(attachments: QueryResult[]) {
  const fake = createFakeSupabase({ attachments });
  fake.bucket.createSignedUrl.mockResolvedValue({ data: { signedUrl: SIGNED_URL }, error: null });
  vi.mocked(getSupabase).mockReturnValue(fake.client as unknown as SupabaseClient);
  return fake;
}

function get(id: string) {
  return GET(new Request(`http://localhost/api/attachments/${id}`), { params: Promise.resolve({ id }) });
}

beforeEach(() => {
  vi.mocked(getSupabase).mockReset();
});

describe("GET /api/attachments/[id]", () => {
  it("redirects to a one-minute signed download link", async () => {
    const fake = useFake([{ data: { storage_path: STORAGE_PATH, file_name: "Shot 1.png" } }]);

    const response = await get(ID);

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(SIGNED_URL);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fake.callsTo("attachments", "eq")[0].args).toEqual(["id", ID]);
    expect(fake.bucket.createSignedUrl).toHaveBeenCalledWith(STORAGE_PATH, 60, { download: "Shot 1.png" });
  });

  it("answers 404 for an id that is not a uuid", async () => {
    const response = await get("../secrets");
    expect(response.status).toBe(404);
    expect(getSupabase).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown attachment", async () => {
    useFake([{ data: null }]);
    expect((await get(ID)).status).toBe(404);
  });

  it("answers 500 when the lookup fails", async () => {
    useFake([{ error: { message: "db down" } }]);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await get(ID)).status).toBe(500);
  });

  it("answers 500 when signing fails", async () => {
    const fake = useFake([{ data: { storage_path: STORAGE_PATH, file_name: "shot.png" } }]);
    fake.bucket.createSignedUrl.mockResolvedValue({ data: null, error: { message: "object not found" } });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect((await get(ID)).status).toBe(500);
    expect(consoleError).toHaveBeenCalledWith("sign download: object not found");
  });

  it("answers 500 when Supabase is not configured", async () => {
    vi.mocked(getSupabase).mockImplementation(() => {
      throw new ConfigError("SUPABASE_URL must be an https URL");
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await get(ID)).status).toBe(500);
  });
});
