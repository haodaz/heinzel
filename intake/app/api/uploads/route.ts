import { NextResponse } from "next/server";
import { prepareUploads } from "@/lib/attachments.server";
import { jsonError, readJsonBody, tryGetSupabase } from "@/lib/http.server";
import { issuePaths, uploadPlanSchema } from "@/lib/validation";

/**
 * Step one of sending files: returns a new request id and a signed upload URL per file.
 * The browser uploads straight to Supabase Storage, so files never pass through this server.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body.ok) {
    return body.response;
  }
  const parsed = uploadPlanSchema.safeParse(body.value);
  if (!parsed.success) {
    return jsonError("invalid_upload", 400, { fields: issuePaths(parsed.error) });
  }

  const supabase = tryGetSupabase();
  if (supabase === null) {
    return jsonError("server_misconfigured", 500);
  }

  const plan = await prepareUploads(supabase, parsed.data.files);
  if (plan === null) {
    return jsonError("upload_prepare_failed", 500);
  }
  return NextResponse.json(plan, { status: 201 });
}
