import { NextResponse } from "next/server";
import { isMissingSchema, jsonError, logDbError, tryGetSupabase } from "@/lib/http.server";
import { parseCheckRow, type CheckRun } from "@/lib/reports";

export const dynamic = "force-dynamic";

const LIMIT = 100;

/**
 * The checker's latest runs, newest first (crew_steps with step "check", migration 0005): pass or fail, each
 * command with the end of its output, the Tirion review and SonarQube. Before the migration: { checks: [] }.
 */
export async function GET() {
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);
  const { data, error } = await supabase
    .from("crew_steps")
    .select("id, run_id, request_id, request_number, attempt, status, started_at, ended_at, summary, output")
    .eq("step", "check")
    .order("started_at", { ascending: false })
    .limit(LIMIT);
  if (isMissingSchema(error)) return NextResponse.json({ checks: [] }, { headers: { "Cache-Control": "no-store" } });
  if (error) {
    logDbError("load checks", error);
    return jsonError("load_failed", 500);
  }
  const checks = ((data ?? []) as unknown[]).map(parseCheckRow).filter((check): check is CheckRun => check !== null);
  return NextResponse.json({ checks }, { headers: { "Cache-Control": "no-store" } });
}
