import { describe, expect, it, vi } from "vitest";
import { parseEnv } from "../src/config.ts";
import { projectFromNote, SupabaseClient, SupabaseRequestSource, SupabaseStateStore } from "../src/store.ts";
import { parseReview } from "../src/tools.ts";
import { formatLine } from "../src/log.ts";

const respond = (status: number, body: unknown) => new Response(body === null ? null : JSON.stringify(body), { status });

describe("Supabase request source", () => {
  it("falls back to in_progress when the status check does not allow fixing yet (before migration 0005)", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(respond(400, { code: "23514", message: "violates check constraint" }))
      .mockResolvedValueOnce(respond(204, null));
    const source = new SupabaseRequestSource(new SupabaseClient("https://x.supabase.co", "sb_secret_test", fetchImpl));
    expect(await source.setStatus("r1", "fixing", "note")).toBe("in_progress");
    const body = JSON.parse(String(fetchImpl.mock.calls[1][1]?.body));
    expect(body).toEqual({ status: "in_progress", status_note: "note" });
    const headers = fetchImpl.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.apikey).toBe("sb_secret_test");
  });

  it("works without request_messages (migration 0003 not run): messages empty, questions kept in the status note", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("/requests?")) return respond(200, [{ id: "r1", created_at: "2026-12-21", sender: "A", text: "x\n\n—— 产品 / Product: notice (picked)", language: "zh", status: "new", status_note: null }]);
      if (url.includes("/attachments?")) return respond(200, [{ request_id: "r1", file_name: "shot.png" }]);
      return respond(404, { code: "PGRST205", message: "Could not find the table" });
    });
    const source = new SupabaseRequestSource(new SupabaseClient("https://x.supabase.co", "k", fetchImpl));
    const [request] = await source.listRequests();
    expect(request).toMatchObject({ projectId: "notice", attachments: ["shot.png"], messages: [], requestNumber: null });
    expect(await source.postMessage("r1", { askedBy: "triage", author: "crew", question: "q", body: "q" })).toBe("noted");
  });

  it("detects whether the crew tables exist", async () => {
    const missing = new SupabaseStateStore(new SupabaseClient("https://x", "k", vi.fn<typeof fetch>().mockResolvedValue(respond(404, { code: "PGRST205" }))));
    expect(await missing.available()).toBe(false);
    const there = new SupabaseStateStore(new SupabaseClient("https://x", "k", vi.fn<typeof fetch>().mockResolvedValue(respond(200, []))));
    expect(await there.available()).toBe(true);
  });
});

describe("small parsers", () => {
  it("reads the intake's product note", () => {
    expect(projectFromNote("hello\n\n—— 产品 / Product: afterschool (guessed)")).toBe("afterschool");
    expect(projectFromNote("hello")).toBeNull();
  });

  it("parses env files without printing them", () => {
    expect(parseEnv('# c\nA=1\nexport B="two words"\nC=\'x\'\nbad line')).toEqual({ A: "1", B: "two words", C: "x" });
  });

  it("reads Tirion's verdict", () => {
    expect(parseReview("- adds a test\n- rounding fixed\nVERDICT: PASS")).toEqual({ verdict: "pass", reasons: ["adds a test", "rounding fixed"] });
    expect(parseReview("- no test\nVERDICT: FAIL").verdict).toBe("fail");
    expect(parseReview("crashed").verdict).toBe("unknown");
  });

  it("writes readable log lines with the cost so far", () => {
    expect(formatLine(new Date("2026-12-21T23:04:12Z"), "triage", "HZ-0007", "classified  as bug", 0.0123)).toBe(
      "2026-12-21 23:04:12Z  triage     HZ-0007  classified as bug  [$0.0123]",
    );
  });
});
