// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as checks } from "@/app/api/checks/route";
import { GET as reports } from "@/app/api/reports/route";
import { getSupabase } from "@/lib/supabase.server";
import { REPORT_ROW } from "../helpers/reportFixtures";
import { createFakeSupabase, type QueryResult } from "../helpers/fakeSupabase";

vi.mock("@/lib/supabase.server", () => ({ getSupabase: vi.fn(), ATTACHMENTS_BUCKET: "attachments" }));

const MISSING = { message: 'relation "public.crew_reports" does not exist', code: "42P01" };

function withFake(results: Record<string, QueryResult[]>) {
  const fake = createFakeSupabase(results);
  vi.mocked(getSupabase).mockReturnValue(fake.client as unknown as SupabaseClient);
  return fake;
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role");
});

describe("GET /api/reports and /api/checks", () => {
  it("serves the reports newest first, parsed", async () => {
    const fake = withFake({ crew_reports: [{ data: [REPORT_ROW, { nope: true }] }] });
    const body = await (await reports()).json();
    expect(body.reports).toHaveLength(1);
    expect(body.reports[0].runId).toBe("night-2026-12-21");
    expect(fake.callsTo("crew_reports", "order")[0].args).toEqual(["created_at", { ascending: false }]);
  });

  it("serves the check runs of step check", async () => {
    const fake = withFake({ crew_steps: [{ data: [{ id: "a", run_id: "n", status: "done", started_at: "2026-12-21T02:00:00Z", output: { pass: false, reasons: ["tests"] } }] }] });
    const body = await (await checks()).json();
    expect(body.checks[0]).toMatchObject({ id: "a", pass: false, reasons: ["tests"] });
    expect(fake.callsTo("crew_steps", "eq")[0].args).toEqual(["step", "check"]);
  });

  it("answers empty lists before migration 0005", async () => {
    withFake({ crew_reports: [{ error: MISSING }], crew_steps: [{ error: MISSING }] });
    expect(await (await reports()).json()).toEqual({ reports: [] });
    expect(await (await checks()).json()).toEqual({ checks: [] });
  });
});
