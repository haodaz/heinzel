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
  request_number: 7,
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
    expect(requests[0].requestNumber).toBe(7);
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
    expect((await response.json()).request).toMatchObject({ id: row.id, requestNumber: 7, status: "new", attachments: [] });
    const [inserted] = fake.callsTo("requests", "insert")[0].args as [Record<string, string>];
    expect(inserted).toMatchObject({ sender: "Ada", text: "Fix the login button", language: "en" });
    expect(inserted.id).toMatch(/^[0-9a-f-]{36}$/);
    // The database assigns the number; the app never writes it.
    expect(Object.keys(inserted).sort()).toEqual(["id", "language", "sender", "text"]);
    expect(fake.callsTo("requests", "select")[0].args[0]).toContain("request_number");
    expect(fake.client.storage.from).not.toHaveBeenCalled();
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

  it("answers 409 when the request id is already taken", async () => {
    useFake({ requests: [{ error: { message: "duplicate key", code: "23505" } }] });

    const response = await post(JSON.stringify({ sender: "Ada", text: "Fix", language: "en", requestId: row.id }));

    expect(response.status).toBe(409);
  });

  it("stores the product and whether it was guessed or picked", async () => {
    const fake = useFake({ requests: [{ data: { ...row, project_id: "notice", project_source: "guessed" } }] });
    const response = await post(
      JSON.stringify({ sender: "Ada", text: "Fix", language: "en", projectId: "notice", projectSource: "guessed" }),
    );
    expect((await response.json()).request).toMatchObject({ projectId: "notice", projectSource: "guessed" });
    expect(fake.callsTo("requests", "insert")[0].args[0]).toMatchObject({ project_id: "notice", project_source: "guessed" });
  });

  it("keeps the product as a note in the text while the project columns do not exist yet", async () => {
    const fake = useFake({
      requests: [{ error: { message: "column project_id does not exist", code: "42703" } }, { data: row }],
    });
    const response = await post(JSON.stringify({ sender: "Ada", text: "Fix", language: "en", projectId: "afterschool" }));
    expect(response.status).toBe(201);
    const fallback = fake.callsTo("requests", "insert")[1].args[0] as Record<string, string>;
    expect(fallback).not.toHaveProperty("project_id");
    expect(fallback.text).toBe("Fix\n\n—— 产品 / Product: afterschool (picked)");
  });

  it("stores a message for the Product Creator with its kind", async () => {
    const fake = useFake({ requests: [{ data: { ...row, kind: "message", project_id: "heinzel" } }] });
    const response = await post(
      JSON.stringify({ sender: "Ada", text: "A new idea", language: "en", projectId: "heinzel", kind: "message" }),
    );
    expect((await response.json()).request).toMatchObject({ kind: "message", projectId: "heinzel" });
    expect(fake.callsTo("requests", "insert")[0].args[0]).toMatchObject({ kind: "message", project_id: "heinzel", text: "A new idea" });
  });

  it("keeps a message as a note in the text while the kind column does not exist yet", async () => {
    const fake = useFake({
      requests: [{ error: { message: "column kind does not exist", code: "42703" } }, { data: row }],
    });
    const response = await post(JSON.stringify({ sender: "Ada", text: "Idea", language: "en", projectId: "other", kind: "message" }));
    expect(response.status).toBe(201);
    const fallback = fake.callsTo("requests", "insert")[1].args[0] as Record<string, string>;
    expect(fallback).not.toHaveProperty("kind");
    expect(fallback).toMatchObject({ project_id: "other", text: "Idea\n\n—— 类型 / Kind: message" });
  });

  it("refuses a message filed under a product", async () => {
    useFake({});
    const response = await post(
      JSON.stringify({ sender: "Ada", text: "Idea", language: "en", projectId: "notice", kind: "message" }),
    );
    expect(response.status).toBe(400);
  });

  it("refuses an unknown product", async () => {
    useFake({});
    const response = await post(JSON.stringify({ sender: "Ada", text: "Fix", language: "en", projectId: "mars" }));
    expect(response.status).toBe(400);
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

describe("POST /api/requests with attachments", () => {
  const ATTACHMENT_ID = "22222222-2222-4222-8222-222222222222";
  const folder = `requests/${row.id}`;
  const storagePath = `${folder}/${ATTACHMENT_ID}-Login_screen.png`;
  const body = JSON.stringify({
    sender: "Ada",
    text: "See screenshot",
    language: "en",
    requestId: row.id,
    attachments: [{ attachmentId: ATTACHMENT_ID, fileName: "Login screen.png" }],
  });
  const savedAttachment = {
    id: ATTACHMENT_ID,
    request_id: row.id,
    created_at: row.created_at,
    file_name: "Login screen.png",
    kind: "image",
    mime_type: "image/png",
    size_bytes: 4321,
    storage_path: storagePath,
  };

  function storageHolds(objects: unknown[]) {
    return (fake: ReturnType<typeof useFake>) => fake.bucket.list.mockResolvedValue({ data: objects, error: null });
  }

  it("stores attachment rows with the size found in storage", async () => {
    const fake = useFake({ requests: [{ data: row }], attachments: [{ data: [savedAttachment] }] });
    storageHolds([{ name: `${ATTACHMENT_ID}-Login_screen.png`, metadata: { size: 4321 } }])(fake);

    const response = await post(body);

    expect(response.status).toBe(201);
    expect((await response.json()).request.attachments).toEqual([
      {
        id: ATTACHMENT_ID,
        fileName: "Login screen.png",
        kind: "image",
        mimeType: "image/png",
        sizeBytes: 4321,
        storagePath,
      },
    ]);
    expect(fake.bucket.list).toHaveBeenCalledWith(folder, { limit: 100 });
    expect(fake.callsTo("requests", "insert")[0].args[0]).toMatchObject({ id: row.id });
    expect(fake.callsTo("attachments", "insert")[0].args[0]).toEqual([
      {
        id: ATTACHMENT_ID,
        request_id: row.id,
        file_name: "Login screen.png",
        kind: "image",
        mime_type: "image/png",
        size_bytes: 4321,
        storage_path: storagePath,
      },
    ]);
  });

  it("answers 400 when a file was never uploaded", async () => {
    const fake = useFake({});
    storageHolds([{ name: "other-file.png", metadata: { size: 1 } }, { name: "folder", metadata: null }])(fake);

    const response = await post(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "attachment_missing" });
    expect(fake.client.from).not.toHaveBeenCalled();
  });

  it("answers 500 when storage cannot be listed", async () => {
    const fake = useFake({});
    fake.bucket.list.mockResolvedValue({ data: null, error: { message: "storage down" } });
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect((await post(body)).status).toBe(500);
    expect(fake.client.from).not.toHaveBeenCalled();
  });

  it("removes the request again when the attachment rows cannot be saved", async () => {
    const fake = useFake({
      requests: [{ data: row }, { error: { message: "delete failed" } }],
      attachments: [{ error: { message: "insert failed" } }],
    });
    storageHolds([{ name: `${ATTACHMENT_ID}-Login_screen.png`, metadata: { size: 4321 } }])(fake);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await post(body);

    expect(response.status).toBe(500);
    expect(fake.callsTo("requests", "delete")).toHaveLength(1);
    expect(fake.callsTo("requests", "eq")[0].args).toEqual(["id", row.id]);
    expect(consoleError).toHaveBeenCalledWith("create attachments: insert failed");
    expect(consoleError).toHaveBeenCalledWith("remove half-saved request: delete failed");
  });
});
