import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, logDbError, tryGetSupabase } from "@/lib/http.server";
import { ATTACHMENTS_BUCKET } from "@/lib/supabase.server";
import type { AttachmentRow } from "@/lib/types";

export const dynamic = "force-dynamic";

const LINK_LIFETIME_SECONDS = 60;

/** Sends the browser to a short-lived signed download link for one attachment. */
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
    .from("attachments")
    .select("storage_path, file_name")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    logDbError("find attachment", error);
    return jsonError("load_failed", 500);
  }
  if (!data) {
    return jsonError("not_found", 404);
  }

  const row: Pick<AttachmentRow, "storage_path" | "file_name"> = data;
  const signed = await supabase.storage
    .from(ATTACHMENTS_BUCKET)
    .createSignedUrl(row.storage_path, LINK_LIFETIME_SECONDS, { download: row.file_name });
  if (signed.error || !signed.data) {
    logDbError("sign download", signed.error);
    return jsonError("load_failed", 500);
  }

  const response = NextResponse.redirect(signed.data.signedUrl, 302);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
