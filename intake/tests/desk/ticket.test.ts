import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createDeskQuota, deskDailyCap } from "@/lib/desk/quota.server";
import { AUTO_RELEASE_PROJECTS, AUTO_RELEASE_TYPES, finishTicket, routeTicket, ticketText, type TicketDraft } from "@/lib/desk/ticket";

const draft: TicketDraft = {
  title: "Read button does nothing",
  type: "bug",
  projectId: "notice",
  summary: "The read button does nothing",
  done: "Parents see read",
  details: ["Page: detail"],
  openQuestions: [],
};

describe("ticket routing and release rules", () => {
  it("lets small checked fixes in the demo products go live directly; the rest waits for 好大壮", () => {
    expect(routeTicket("bug", "notice")).toEqual({ handler: "fixer", release: "direct" });
    expect(routeTicket("copy", "edu-dashboard")).toEqual({ handler: "fixer", release: "direct" });
    expect(routeTicket("feature", "notice")).toEqual({ handler: "fixer", release: "owner" });
    expect(routeTicket("taste", "afterschool")).toEqual({ handler: "fixer", release: "owner" });
    expect(routeTicket("bug", "heinzel")).toEqual({ handler: "fixer", release: "owner" });
    expect(routeTicket("data", "edu-dashboard")).toEqual({ handler: "analyst", release: "answer" });
    expect(routeTicket("document", "other")).toEqual({ handler: "reporter", release: "answer" });
    expect(routeTicket("message", "heinzel")).toEqual({ handler: "creator", release: "owner" });
  });

  it("matches the crew's release policy", () => {
    const policy = JSON.parse(readFileSync(resolve(process.cwd(), "../crew/release-policy.json"), "utf8")) as {
      auto: { kinds: string[] };
      projects: Record<string, { tier: string }>;
    };
    expect([...AUTO_RELEASE_TYPES].sort()).toEqual([...policy.auto.kinds].sort());
    const auto = Object.entries(policy.projects).filter(([, p]) => p.tier === "auto").map(([id]) => id);
    expect([...AUTO_RELEASE_PROJECTS].sort()).toEqual(auto.sort());
  });

  it("trims a draft, adds attachments and routing, and files messages under the workshop", () => {
    const ticket = finishTicket({ ...draft, title: "x".repeat(200), details: Array(20).fill("d") }, ["shot.png"]);
    expect(Array.from(ticket.title)).toHaveLength(80);
    expect(ticket.details).toHaveLength(8);
    expect(ticket).toMatchObject({ attachments: ["shot.png"], handler: "fixer", release: "direct" });
    expect(finishTicket({ ...draft, type: "message", projectId: "notice" }, []).projectId).toBe("heinzel");
  });

  it("becomes a request text the crew can read", () => {
    const text = ticketText(finishTicket(draft, ["shot.png"]), "en");
    expect(text).toContain("Read button does nothing\n\nThe read button does nothing");
    expect(text).toContain("Done when: Parents see read");
    expect(text).toContain("Details:\n- Page: detail");
    expect(text).toContain("Attachments: shot.png");
    expect(text).toContain("Type Bug · goes to the fixer elf · A small fix that passes every check goes live directly");
  });
});

describe("desk guardrails", () => {
  it("allows 40 messages per visitor and 120 per IP a day", () => {
    const quota = createDeskQuota();
    const now = Date.parse("2026-12-21T10:00:00Z");
    for (let i = 0; i < 40; i++) expect(quota.take({ user: "u1", ip: "1.1.1.1", cap: 1000, now })).toEqual({ ok: true });
    expect(quota.take({ user: "u1", ip: "1.1.1.1", cap: 1000, now })).toEqual({ ok: false, reason: "user" });
    for (let i = 0; i < 80; i++) quota.take({ user: `u${i + 2}`, ip: "1.1.1.1", cap: 1000, now });
    expect(quota.take({ user: "fresh", ip: "1.1.1.1", cap: 1000, now })).toEqual({ ok: false, reason: "ip" });
    // a new UTC day starts over
    expect(quota.take({ user: "u1", ip: "1.1.1.1", cap: 1000, now: now + 86_400_000 })).toEqual({ ok: true });
  });

  it("stops everyone at the global cap", () => {
    const quota = createDeskQuota();
    expect(quota.take({ user: "a", ip: "1", cap: 2 }).ok).toBe(true);
    expect(quota.take({ user: "b", ip: "2", cap: 2 }).ok).toBe(true);
    expect(quota.take({ user: "c", ip: "3", cap: 2 })).toEqual({ ok: false, reason: "global" });
  });

  it("reads the global cap from DESK_DAILY_CAP, default 1000", () => {
    expect(deskDailyCap({})).toBe(1000);
    expect(deskDailyCap({ DESK_DAILY_CAP: "250" })).toBe(250);
    expect(deskDailyCap({ DESK_DAILY_CAP: "-3" })).toBe(1000);
  });
});
