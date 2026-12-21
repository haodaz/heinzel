// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/requests/[id]/messages/route";
import { getSupabase } from "@/lib/supabase.server";
import { followUpNote } from "@/lib/threads";
import { createFakeSupabase, type QueryResult } from "../helpers/fakeSupabase";

vi.mock("@/lib/supabase.server", () => ({ getSupabase: vi.fn(), ATTACHMENTS_BUCKET: "attachments" }));

const ID = "11111111-1111-4111-8111-111111111111";
const answer = { author: "Ada", askedBy: "analyst", question: "Which data?", body: "Grade 3 maths, last term" };

function useFake(results: Record<string, QueryResult[]>) {
  const fake = createFakeSupabase(results);
  vi.mocked(getSupabase).mockReturnValue(fake.client as unknown as SupabaseClient);
  return fake;
}

function post(id: string, body: unknown) {
  return POST(new Request(`http://localhost/api/requests/${id}/messages`, { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });
}

beforeEach(() => vi.mocked(getSupabase).mockReset());

describe("POST /api/requests/[id]/messages", () => {
  it("adds the answer to the request's thread", async () => {
    const fake = useFake({ request_messages: [{ data: { id: "m1" } }] });
    const response = await post(ID, answer);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ stored: "thread" });
    expect(fake.callsTo("request_messages", "insert")[0].args[0]).toEqual({
      request_id: ID,
      author: "Ada",
      asked_by: "analyst",
      question: "Which data?",
      body: "Grade 3 maths, last term",
    });
  });

  it("appends it to the request text while the thread table does not exist yet", async () => {
    const fake = useFake({
      request_messages: [{ error: { message: "relation does not exist", code: "42P01" } }],
      requests: [{ data: { text: "Show me the trend" } }, { data: { id: ID } }],
    });
    const response = await post(ID, answer);
    expect(await response.json()).toEqual({ stored: "note" });
    const text = (fake.callsTo("requests", "update")[0].args[0] as { text: string }).text;
    expect(text.startsWith("Show me the trend\n\n—— 补充 / Follow-up (analyst, Ada, ")).toBe(true);
    expect(text).toContain("问 / Q: Which data?\n答 / A: Grade 3 maths, last term");
  });

  it("refuses a bad id, a bad body and unknown database errors", async () => {
    expect((await post("nope", answer)).status).toBe(404);
    useFake({});
    expect((await post(ID, { ...answer, body: "  " })).status).toBe(400);
    useFake({ request_messages: [{ error: { message: "boom", code: "XX000" } }] });
    expect((await post(ID, answer)).status).toBe(500);
  });

  it("reads the thread oldest first, and an empty one before the table exists", async () => {
    const get = (id: string) => GET(new Request(`http://localhost/api/requests/${id}/messages`), { params: Promise.resolve({ id }) });
    useFake({
      request_messages: [
        { data: [{ id: "m1", created_at: "2026-12-20T11:00:00Z", author: "Ada", asked_by: "fixer", question: "Which page?", body: "Scores" }] },
      ],
    });
    expect(await (await get(ID)).json()).toEqual({
      messages: [{ id: "m1", createdAt: "2026-12-20T11:00:00Z", author: "Ada", askedBy: "fixer", question: "Which page?", body: "Scores" }],
    });
    useFake({ request_messages: [{ error: { message: "relation does not exist", code: "42P01" } }] });
    expect(await (await get(ID)).json()).toEqual({ messages: [] });
    expect((await get("nope")).status).toBe(404);
  });

  it("writes the note with Beijing time and leaves out a missing question", () => {
    const note = followUpNote({ author: "Ada", askedBy: "reception", body: "The scores page", at: new Date("2026-12-20T10:00:00Z") });
    expect(note).toBe("\n\n—— 补充 / Follow-up (reception, Ada, 2026年12月20日 18:00 北京时间)\n答 / A: The scores page");
  });
});
