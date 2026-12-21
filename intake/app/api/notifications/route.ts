import { NextResponse } from "next/server";
import { z } from "zod";
import { sessionFrom } from "@/lib/account.server";
import { isMissingSchema, jsonError, logDbError, readJsonBody, tryGetSupabase } from "@/lib/http.server";

export const dynamic = "force-dynamic";

const LIMIT = 50;

interface Row {
  id: string;
  request_id: string;
  kind: string;
  title_zh: string;
  title_en: string;
  body_zh: string;
  body_en: string;
  link: string | null;
  created_at: string;
  read_at: string | null;
}

/** The signed-in requester's latest notifications (migration 0006); empty without an account or the table. */
export async function GET(request: Request) {
  const session = sessionFrom(request);
  if (!session?.userId) return NextResponse.json({ notifications: [] });
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  const { data, error } = await supabase
    .from("notifications")
    .select("id, request_id, kind, title_zh, title_en, body_zh, body_en, link, created_at, read_at")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (isMissingSchema(error)) return NextResponse.json({ notifications: [] });
  if (error) {
    logDbError("load notifications", error);
    return jsonError("load_failed", 500);
  }
  return NextResponse.json(
    {
      notifications: ((data ?? []) as Row[]).map((row) => ({
        id: row.id,
        requestId: row.request_id,
        kind: row.kind,
        title: { zh: row.title_zh, en: row.title_en },
        body: { zh: row.body_zh, en: row.body_en },
        link: row.link,
        createdAt: row.created_at,
        readAt: row.read_at,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

const patchSchema = z.union([z.object({ ids: z.array(z.uuid()).min(1).max(LIMIT) }), z.object({ all: z.literal(true) })]);

/** Marks the requester's notifications read (some, or all). */
export async function PATCH(request: Request) {
  const session = sessionFrom(request);
  if (!session?.userId) return jsonError("not_signed_in", 401);
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = patchSchema.safeParse(body.value);
  if (!parsed.success) return jsonError("invalid_request", 400);
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  let query = supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", session.userId).is("read_at", null);
  if ("ids" in parsed.data) query = query.in("id", parsed.data.ids);
  const { error } = await query;
  if (error && !isMissingSchema(error)) {
    logDbError("mark notifications read", error);
    return jsonError("save_failed", 500);
  }
  return NextResponse.json({ ok: true });
}
