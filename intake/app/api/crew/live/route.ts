import { NextResponse } from "next/server";
import { z } from "zod";
import { isMissingSchema, jsonError, logDbError, tryGetSupabase } from "@/lib/http.server";
import { parseCrewRelease, type CrewStepView } from "@/lib/progress";

export const dynamic = "force-dynamic";

const NOT_RUNNING = { running: false, run: null, steps: [], release: null, status: null };

/**
 * Whether the night crew is working right now (crew_runs status running, migration 0005), and for ?request=<id>
 * its steps on that request, the request's status and the release decision (for the desk's live progress panel,
 * polled every 10 seconds). Before the migrations everything reads as "not running".
 */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("request");
  if (id !== null && !z.uuid().safeParse(id).success) return jsonError("not_found", 404);
  const supabase = tryGetSupabase();
  if (supabase === null) return jsonError("server_misconfigured", 500);

  const runs = await supabase
    .from("crew_runs")
    .select("id, started_at, ends_at")
    .eq("status", "running")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (isMissingSchema(runs.error)) return NextResponse.json(NOT_RUNNING, { headers: { "Cache-Control": "no-store" } });
  if (runs.error) {
    logDbError("load crew run", runs.error);
    return jsonError("load_failed", 500);
  }
  const runRow = runs.data as { id: string; started_at: string; ends_at: string } | null;
  const run = runRow ? { id: runRow.id, startedAt: runRow.started_at, endsAt: runRow.ends_at } : null;
  if (id === null) return NextResponse.json({ ...NOT_RUNNING, running: run !== null, run }, { headers: { "Cache-Control": "no-store" } });

  const [steps, current] = await Promise.all([
    supabase.from("crew_steps").select("step, status, started_at, ended_at").eq("request_id", id).order("started_at", { ascending: true }),
    supabase.from("requests").select("status, crew_release").eq("id", id).maybeSingle(),
  ]);
  if (steps.error && !isMissingSchema(steps.error)) logDbError("load crew steps", steps.error);
  if (current.error && !isMissingSchema(current.error)) logDbError("load request release", current.error);
  const stepRows = (steps.error ? [] : (steps.data ?? [])) as { step: string; status: CrewStepView["status"]; started_at: string; ended_at: string | null }[];
  const row = (current.error ? null : current.data) as { status?: string; crew_release?: unknown } | null;
  return NextResponse.json(
    {
      running: run !== null,
      run,
      steps: stepRows.map((s): CrewStepView => ({ step: s.step, status: s.status, at: s.ended_at ?? s.started_at })),
      release: parseCrewRelease(row?.crew_release),
      status: row?.status ?? null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
