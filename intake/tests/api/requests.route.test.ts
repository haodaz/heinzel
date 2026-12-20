// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/requests/route";
import { ConfigError } from "@/lib/env";
import { getSupabase } from "@/lib/supabase.server";
import type { RequestRow } from "@/lib/types";
import { createFakeSupabase, type QueryResult } from "../helpers/fakeSupabase";

vi.mock("@/lib/supabase.server", () => ({ getSupabase: vi.fn(), ATTACHMENTS_BUCKET: "attachments" }));

const row: RequestRow = {
  id: "11111111-1111-4111-8111-111111111111",
  created_at: "2026-12-20T10:00:00Z",
  updated_at: "2026-12-20T10:00:00Z",
  sender: "Ada",
  text: "Fix the login button",
  language: "en",
  status: "new",
  status_note: null,
};

function useFake(results: Record<string, QueryResult[]>) {
  const fake = createFakeSupabase(results);
  vi.mocked(getSupabase).mockReturnValue(fake.client as unknown as SupabaseClient);
  return fake;
}

function post(body: string) {
  return POST(new Request("http://localhost/api/requests", { method: "POST", body }));
}

beforeEach(() => {
  vi.mocked(getSupabase).mockReset();
});

describe("GET /api/requests", () => {
  it("returns the newest requests with their attachments", async () => {
    const attachment = {
      id: "a1",
      request_id: row.id,
      created_at: row.created_at,
      file_name: "screen.png",
      kind: "image",
      mime_type: "image/png",
      size_bytes: 10,
      storage_path: `requests/${row.id}/a1-screen.png`,
    };
    const fake = useFake({
      requests: [{ data: [{ ...row, attachments: [attachment] }, { ...row, id: "r2", attachments: null }] }],
    });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const { requests } = await response.json();
    expect(requests).toHaveLength(2);
    expect(requests[0].attachments[0]).toMatchObject({ fileName: "screen.png", sizeBytes: 10 });
    expect(requests[1].attachments).toEqual([]);
    expect(fake.callsTo("requests", "order")[0].args).toEqual(["created_at", { ascending: false }]);
    expect(fake.callsTo("requests", "limit")[0].args).toEqual([100]);
  });

  it("returns an empty list when there are no requests", async () => {
    useFake({ requests: [{ data: null }] });
    expect(await (await GET()).json()).toEqual({ requests: [] });
  });

  it("answers 500 when the database fails", async () => {
    useFake({ requests: [{ error: { message: "boom" } }] });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "load_failed" });
    expect(consoleError).toHaveBeenCalledWith("list requests: boom");
  });

  it("answers 500 when Supabase is not configured", async () => {
    vi.mocked(getSupabase).mockImplementation(() => {
      throw new ConfigError("SUPABASE_URL must be an https URL");
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "server_misconfigured" });
  });
});

describe("POST /api/requests", () => {
  it("stores the cleaned-up request and answers 201", async () => {
    const fake = useFake({ requests: [{ data: row }] });

    const response = await post(JSON.stringify({ sender: " Ada ", text: " Fix the login button ", language: "en" }));

    expect(response.status).toBe(201);
    expect((await response.json()).request).toMatchObject({ id: row.id, status: "new", attachments: [] });
    expect(fake.callsTo("requests", "insert")[0].args).toEqual([
      { sender: "Ada", text: "Fix the login button", language: "en" },
    ]);
  });

  it("answers 400 with the failing fields", async () => {
    const response = await post(JSON.stringify({ sender: "Ada", text: " ", language: "fr" }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_request", fields: ["text", "language"] });
    expect(getSupabase).not.toHaveBeenCalled();
  });

  it.each(["not json", "", "["])("answers 400 for the body %j", async (body) => {
    expect((await post(body)).status).toBe(400);
  });

  it("answers 400 for JSON that is not an object", async () => {
    expect((await post("null")).status).toBe(400);
  });

  it("answers 413 for a body that is too large", async () => {
    const response = await post(JSON.stringify({ sender: "Ada", text: "x".repeat(70_000), language: "en" }));
    expect(response.status).toBe(413);
  });

  it("answers 500 when the insert fails", async () => {
    useFake({ requests: [{ error: { message: "insert failed" } }] });
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await post(JSON.stringify({ sender: "Ada", text: "Fix", language: "en" }));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "save_failed" });
  });

  it("answers 500 when Supabase is not configured", async () => {
    vi.mocked(getSupabase).mockImplementation(() => {
      throw new ConfigError("SUPABASE_SERVICE_ROLE_KEY is not set");
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await post(JSON.stringify({ sender: "Ada", text: "Fix", language: "en" }));

    expect(response.status).toBe(500);
  });
});
