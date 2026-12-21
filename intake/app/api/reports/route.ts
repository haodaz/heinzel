import { NextResponse } from "next/server";
import { isMissingSchema, jsonError, logDbError, tryGetSupabase } from "@/lib/http.server";
import { parseReportRow, type MorningReport } from "@/lib/reports";

export const dynamic = "force-dynamic";

const LIMIT = 30;

/**
 * The night crew's morning reports, newest first (crew_reports, migration 0005): headline, summary, each request's
 * outcome, the insight brief and the markdown. Before the migration or the first night: { reports: [] }.
 */
export async function GET() {
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  const { data, error } = await supabase
    .from("crew_reports")
    .select("run_id, created_at, insight, report, markdown")
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (isMissingSchema(error)) return NextResponse.json({ reports: [] }, { headers: { "Cache-Control": "no-store" } });
  if (error) {
    logDbError("load reports", error);
    return jsonError("load_failed", 500);
  }
  const reports = ((data ?? []) as unknown[]).map(parseReportRow).filter((report): report is MorningReport => report !== null);
  return NextResponse.json({ reports }, { headers: { "Cache-Control": "no-store" } });
}
