import { NextResponse } from "next/server";
import { z } from "zod";
import { isMissingSchema, jsonError, logDbError, readJsonBody, tryGetSupabase } from "@/lib/http.server";
import { followUpNote } from "@/lib/threads";
import { MAX_TEXT_LENGTH } from "@/lib/types";

export const dynamic = "force-dynamic";

const messageSchema = z.object({
  author: z.string().trim().min(1).max(60),
  askedBy: z.string().trim().min(1).max(30),
  question: z.string().trim().max(1000).optional(),
  body: z.string().trim().min(1).max(5000),
});

/** The thread under a request, oldest first (empty before the request_messages table exists). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return jsonError("not_found", 404);
  }
  const supabase = tryGetSupabase();
  if (supabase === null) {
    return jsonError("server_misconfigured", 500);
  }
  const { data, error } = await supabase
    .from("request_messages")
    .select("id, created_at, author, asked_by, question, body")
    .eq("request_id", id)
    .order("created_at", { ascending: true });
  if (isMissingSchema(error)) {
    return NextResponse.json({ messages: [] }, { headers: { "Cache-Control": "no-store" } });
  }
  if (error) {
    logDbError("load request messages", error);
    return jsonError("load_failed", 500);
  }
  const rows = (data ?? []) as { id: string; created_at: string; author: string; asked_by: string; question: string | null; body: string }[];
  return NextResponse.json(
    {
      messages: rows.map((row) => ({
        id: row.id,
        createdAt: row.created_at,
        author: row.author,
        askedBy: row.asked_by,
        question: row.question,
        body: row.body,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Adds a follow-up answer to a request's thread. Before migration 0003 has run (no request_messages table) the
 * answer is appended to the request text as a dated note instead, so nothing the visitor wrote is lost.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return jsonError("not_found", 404);
  }
  const body = await readJsonBody(request);
  if (!body.ok) {
    return body.response;
  }
  const parsed = messageSchema.safeParse(body.value);
  if (!parsed.success) {
    return jsonError("invalid_request", 400);
  }
  const supabase = tryGetSupabase();
  if (supabase === null) {
    return jsonError("server_misconfigured", 500);
  }
  const { author, askedBy, question, body: answer } = parsed.data;

  const inserted = await supabase
    .from("request_messages")
    .insert({ request_id: id, author, asked_by: askedBy, question: question ?? null, body: answer })
    .select("id")
    .single();
  if (!inserted.error) {
    return NextResponse.json({ stored: "thread" }, { status: 201 });
  }
  if (!isMissingSchema(inserted.error)) {
    logDbError("add request message", inserted.error);
    return jsonError("save_failed", 500);
  }

  // name-only mode: keep the answer in the request text
  const current = await supabase.from("requests").select("text").eq("id", id).single();
  if (current.error || !current.data) {
    return current.error?.code === "PGRST116" ? jsonError("not_found", 404) : jsonError("save_failed", 500);
  }
  const note = followUpNote({ author, askedBy, question, body: answer, at: new Date() });
  const text = `${(current.data as { text: string }).text}${note}`.slice(0, MAX_TEXT_LENGTH);
  const updated = await supabase.from("requests").update({ text }).eq("id", id).select("id").single();
  if (updated.error) {
    logDbError("append follow-up note", updated.error);
    return jsonError("save_failed", 500);
  }
  return NextResponse.json({ stored: "note" }, { status: 201 });
}
