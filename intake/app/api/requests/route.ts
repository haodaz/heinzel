import { NextResponse } from "next/server";
import { jsonError, logDbError, readJsonBody, tryGetSupabase } from "@/lib/http.server";
import {
  ATTACHMENT_COLUMNS,
  REQUEST_COLUMNS,
  toIntakeRequest,
  type AttachmentRow,
  type RequestRow,
} from "@/lib/types";
import { issuePaths, newRequestSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const LIST_LIMIT = 100;

type RequestRowWithAttachments = RequestRow & { attachments: AttachmentRow[] | null };

/** The newest requests with their attachments. */
export async function GET() {
  const supabase = tryGetSupabase();
  if (supabase === null) {
    return jsonError("server_misconfigured", 500);
  }

  const { data, error } = await supabase
    .from("requests")
    .select(`${REQUEST_COLUMNS}, attachments(${ATTACHMENT_COLUMNS})`)
    .order("created_at", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) {
    logDbError("list requests", error);
    return jsonError("load_failed", 500);
  }

  const rows: RequestRowWithAttachments[] = data ?? [];
  return NextResponse.json(
    { requests: rows.map((row) => toIntakeRequest(row, row.attachments ?? [])) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Creates a request with status "new". */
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

  const { sender, text, language } = parsed.data;
  const { data, error } = await supabase
    .from("requests")
    .insert({ sender, text, language })
    .select(REQUEST_COLUMNS)
    .single();
  if (error || !data) {
    logDbError("create request", error);
    return jsonError("save_failed", 500);
  }

  const row: RequestRow = data;
  return NextResponse.json({ request: toIntakeRequest(row) }, { status: 201 });
}
