import { NextResponse } from "next/server";
import { z } from "zod";
import { sessionFrom } from "@/lib/account.server";
import { isMissingSchema, jsonError, logDbError, readJsonBody, tryGetSupabase } from "@/lib/http.server";

export const dynamic = "force-dynamic";

const HISTORY_ROWS = 300;

const postSchema = z.object({
  conversationId: z.uuid(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        body: z.string().trim().min(1).max(6000),
        card: z.record(z.string(), z.unknown()).nullable().optional(),
      }),
    )
    .min(1)
    .max(10),
});

interface Row {
  conversation_id: string;
  created_at: string;
  role: "user" | "assistant";
  body: string;
  card: Record<string, unknown> | null;
}

/**
 * The signed-in visitor's recent desk conversations (desk_messages, migration 0008), newest first. Before the
 * migration has run, or without an account, the answer is { available: false } and the desk keeps them on the device.
 */
export async function GET(request: Request) {
  const session = sessionFrom(request);
  if (!session?.userId) return NextResponse.json({ available: false, conversations: [] });
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  const { data, error } = await supabase
    .from("desk_messages")
    .select("conversation_id, created_at, role, body, card")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_ROWS);
  if (isMissingSchema(error)) return NextResponse.json({ available: false, conversations: [] });
  if (error) {
    logDbError("load desk history", error);
    return jsonError("load_failed", 500);
  }
  const byConversation = new Map<string, { id: string; updatedAt: string; messages: Omit<Row, "conversation_id">[] }>();
  for (const row of (data ?? []) as Row[]) {
    const entry = byConversation.get(row.conversation_id) ?? { id: row.conversation_id, updatedAt: row.created_at, messages: [] };
    entry.messages.unshift({ created_at: row.created_at, role: row.role, body: row.body, card: row.card });
    byConversation.set(row.conversation_id, entry);
  }
  return NextResponse.json(
    { available: true, conversations: [...byConversation.values()] },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Appends messages to a conversation; { stored: "device" } before migration 0008 or without an account. */
export async function POST(request: Request) {
  const session = sessionFrom(request);
  if (session === null) return jsonError("unauthorized", 401);
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = postSchema.safeParse(body.value);
  if (!parsed.success) return jsonError("invalid_request", 400);
  if (!session.userId) return NextResponse.json({ stored: "device" });
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  const userId = session.userId;
  const rows = parsed.data.messages.map((message) => ({
    conversation_id: parsed.data.conversationId,
    user_id: userId,
    role: message.role,
    body: message.body,
    card: message.card ?? null,
  }));
  const { error } = await supabase.from("desk_messages").insert(rows);
  if (isMissingSchema(error)) return NextResponse.json({ stored: "device" });
  if (error) {
    logDbError("save desk messages", error);
    return jsonError("save_failed", 500);
  }
  return NextResponse.json({ stored: "account" }, { status: 201 });
}
