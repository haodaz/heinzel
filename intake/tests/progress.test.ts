import { describe, expect, it, vi } from "vitest";
import { parseCrewRelease, releaseLinks, ticketStages } from "@/lib/progress";
import { isOwnerLogin, ownerLogin, resetOwnerWarning } from "@/lib/owner.server";

const states = (stages: ReturnType<typeof ticketStages>) => stages.map((s) => `${s.id}:${s.state}`);

describe("the ticket timeline", () => {
  it("runs 提交 → 分诊 → 修理中 → 检查中 → 已上线 / 等好大壮 from the status", () => {
    expect(states(ticketStages({ status: "new" }))).toEqual([
      "submitted:done",
      "triage:current",
      "fixing:todo",
      "checking:todo",
      "outcome:todo",
    ]);
    expect(states(ticketStages({ status: "fixing" }))[2]).toBe("fixing:current");
    expect(states(ticketStages({ status: "checking" }))[3]).toBe("checking:current");
    expect(ticketStages({ status: "new" })[4].label).toBe("stageOutcome");
  });

  it("ends live when released, waiting for 好大壮 when it needs her, done otherwise", () => {
    const released = ticketStages({ status: "done", release: parseCrewRelease({ state: "released", liveUrl: "https://notice.aiyeban.com" }) });
    expect(released.every((s) => s.state === "done")).toBe(true);
    expect(released[4].label).toBe("stageReleased");
    const waiting = ticketStages({ status: "needs_you" });
    expect(waiting[4]).toMatchObject({ label: "stageWaiting", state: "current" });
    expect(ticketStages({ status: "done" })[4].label).toBe("stageDone");
  });

  it("moves ahead with the crew's live steps", () => {
    const stages = ticketStages({ status: "triaged", steps: [{ step: "triage", status: "done", at: "x" }, { step: "check", status: "started", at: "y" }] });
    expect(states(stages)[3]).toBe("checking:current");
  });

  it("keeps only https links from the release decision and lists preview, live and compare", () => {
    const release = parseCrewRelease({
      tier: "auto",
      state: "released",
      previewUrl: "https://preview.example",
      compareUrl: "javascript:alert(1)",
      liveUrl: "https://live.example",
    });
    expect(release).toMatchObject({ tier: "auto", compareUrl: null });
    expect(releaseLinks(release).map((l) => l.label)).toEqual(["liveLive", "livePreview"]);
    expect(parseCrewRelease("nope")).toBeNull();
    expect(releaseLinks(null)).toEqual([]);
  });
});

describe("the owner", () => {
  it("is the account whose login equals OWNER_LOGIN, ignoring case and spaces", () => {
    expect(ownerLogin({})).toBeNull();
    expect(isOwnerLogin("ada", {})).toBe(false);
    expect(isOwnerLogin(" Hao@Example.com ", { OWNER_LOGIN: "hao@example.com" })).toBe(true);
    expect(isOwnerLogin("someone", { OWNER_LOGIN: "hao@example.com" })).toBe(false);
    expect(isOwnerLogin(null, { OWNER_LOGIN: "hao@example.com" })).toBe(false);
  });

  it("logs once, without any login, when the server's OWNER_LOGIN is missing", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    resetOwnerWarning();
    vi.stubEnv("OWNER_LOGIN", "");
    expect(isOwnerLogin("hao@example.com")).toBe(false);
    expect(isOwnerLogin("hao@example.com")).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toMatch(/OWNER_LOGIN is not set/);
    vi.stubEnv("OWNER_LOGIN", "Hao@Example.com");
    resetOwnerWarning();
    expect(isOwnerLogin("hao@example.com")).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).not.toContain("example.com");
    vi.unstubAllEnvs();
    warn.mockRestore();
  });
});
