import { NextResponse } from "next/server";
import { isMissingSchema, jsonError, logDbError, tryGetSupabase } from "@/lib/http.server";
import { parseInsightBrief } from "@/lib/insight";

export const dynamic = "force-dynamic";

/**
 * The latest insight brief the night crew's analyst wrote (crew_reports, migration 0005). Before the migration has
 * run, or before the first report, the answer is { insight: null } and the analysis wall shows its empty state.
 */
export async function GET() {
  const supabase = tryGetSupabase();
  if (supabase === null) {
    return jsonError("server_misconfigured", 500);
  }
  const { data, error } = await supabase
    .from("crew_reports")
    .select("created_at, insight")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (isMissingSchema(error)) {
    return NextResponse.json({ insight: null }, { headers: { "Cache-Control": "no-store" } });
  }
  if (error) {
    logDbError("load insight", error);
    return jsonError("load_failed", 500);
  }
  const row = data as { created_at?: string; insight?: unknown } | null;
  const insight = row ? parseInsightBrief(row.insight, row.created_at ?? null) : null;
  return NextResponse.json({ insight }, { headers: { "Cache-Control": "no-store" } });
}
