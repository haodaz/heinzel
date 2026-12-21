// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/insight/route";
import { getSupabase } from "@/lib/supabase.server";
import { createFakeSupabase, type QueryResult } from "../helpers/fakeSupabase";

vi.mock("@/lib/supabase.server", () => ({ getSupabase: vi.fn(), ATTACHMENTS_BUCKET: "attachments" }));

function useFake(results: Record<string, QueryResult[]>) {
  const fake = createFakeSupabase(results);
  vi.mocked(getSupabase).mockReturnValue(fake.client as unknown as SupabaseClient);
  return fake;
}

beforeEach(() => vi.mocked(getSupabase).mockReset());

describe("GET /api/insight", () => {
  it("returns the latest insight brief the crew wrote", async () => {
    const fake = useFake({
      crew_reports: [{ data: { created_at: "2026-12-21T06:00:00Z", insight: { totalRequests: 2, insights: ["Parents read on phones"] } } }],
    });
    const response = await GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as { insight: { createdAt: string; insights: string[] } };
    expect(body.insight.createdAt).toBe("2026-12-21T06:00:00Z");
    expect(body.insight.insights).toEqual(["Parents read on phones"]);
    expect(fake.callsTo("crew_reports", "order")[0].args).toEqual(["created_at", { ascending: false }]);
  });

  it("answers null before migration 0005 has run or before the first report", async () => {
    useFake({ crew_reports: [{ error: { message: "relation does not exist", code: "42P01" } }] });
    expect(await (await GET()).json()).toEqual({ insight: null });
    useFake({ crew_reports: [{ data: null }] });
    expect(await (await GET()).json()).toEqual({ insight: null });
  });

  it("reports other database errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    useFake({ crew_reports: [{ error: { message: "boom" } }] });
    expect((await GET()).status).toBe(500);
  });
});
