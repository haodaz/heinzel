import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { collectAttachmentRows, saveAttachments } from "@/lib/attachments.server";
import { findUser, sessionFrom } from "@/lib/account.server";
import { isMissingSchema, jsonError, logDbError, readJsonBody, tryGetSupabase } from "@/lib/http.server";
import {
  ATTACHMENT_COLUMNS,
  REQUEST_COLUMNS,
  REQUEST_COLUMNS_WITH_USER,
  toIntakeRequest,
  type AttachmentRow,
  type RequestRow,
} from "@/lib/types";
import { issuePaths, newRequestSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const LIST_LIMIT = 100;
const UNIQUE_VIOLATION = "23505";

type RequestRowWithAttachments = RequestRow & { attachments: AttachmentRow[] | null };

/** The newest requests with their attachments (and their sender's account, once migration 0003 has run). */
export async function GET() {
  const supabase = tryGetSupabase();
  if (supabase === null) {
    return jsonError("server_misconfigured", 500);
  }

  const list = (columns: string) =>
    supabase
      .from("requests")
      .select(`${columns}, attachments(${ATTACHMENT_COLUMNS})`)
      .order("created_at", { ascending: false })
      .limit(LIST_LIMIT);
  let { data, error } = await list(REQUEST_COLUMNS_WITH_USER);
  if (isMissingSchema(error)) {
    ({ data, error } = await list(REQUEST_COLUMNS));
  }
  if (error) {
    logDbError("list requests", error);
    return jsonError("load_failed", 500);
  }

  const rows = (data ?? []) as unknown as RequestRowWithAttachments[];
  return NextResponse.json(
    { requests: rows.map((row) => toIntakeRequest(row, row.attachments ?? [])) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Creates a request with status "new", plus the attachments already uploaded for it. */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body.ok) {
    return body.response;
  }
  const parsed = newRequestSchema.safeParse(body.value);
  if (!parsed.success) {
    return jsonError("invalid_request", 400, { fields: issuePaths(parsed.error) });
  }

  const supabase = tryGetSupabase();
  if (supabase === null) {
    return jsonError("server_misconfigured", 500);
  }

  const { text, language, attachments } = parsed.data;
  const requestId = parsed.data.requestId ?? randomUUID();
  // signed in to an account: the sender's name comes from the account
  const session = sessionFrom(request);
  const user = session?.userId ? await findUser(supabase, session.userId) : null;
  const sender = user?.name ?? parsed.data.sender;

  const collected = await collectAttachmentRows(supabase, requestId, attachments);
  if (!collected.ok) {
    return collected.response;
  }

  const insert = (withUser: boolean) =>
    supabase
      .from("requests")
      .insert(withUser ? { id: requestId, sender, text, language, user_id: user?.id ?? null } : { id: requestId, sender, text, language })
      .select(withUser ? REQUEST_COLUMNS_WITH_USER : REQUEST_COLUMNS)
      .single();
  let { data, error } = await insert(user !== null);
  if (user !== null && isMissingSchema(error)) {
    ({ data, error } = await insert(false));
  }
  if (error?.code === UNIQUE_VIOLATION) {
    return jsonError("request_exists", 409);
  }
  if (error || !data) {
    logDbError("create request", error);
    return jsonError("save_failed", 500);
  }

  const savedAttachments = await saveAttachments(supabase, requestId, collected.rows);
  if (savedAttachments === null) {
    return jsonError("save_failed", 500);
  }

  const row = data as unknown as RequestRow;
  return NextResponse.json({ request: toIntakeRequest(row, savedAttachments) }, { status: 201 });
}
