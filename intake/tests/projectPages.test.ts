import { describe, expect, it } from "vitest";
import {
  PROJECT_INTROS,
  PROJECT_PAGE_IDS,
  countRequests,
  deskHrefFor,
  lastActivity,
  parseProjectParam,
  projectActivity,
  projectChecks,
  projectHost,
  projectSummaries,
  repoFolderUrl,
  requestsForProject,
} from "@/lib/projectPages";
import { projectById } from "@/lib/projects";
import type { CheckRun, MorningReport } from "@/lib/reports";
import { messageNote, projectNote } from "@/lib/requestProject";
import type { IntakeRequest } from "@/lib/types";

function request(n: number, status: IntakeRequest["status"], extra: Partial<IntakeRequest> = {}): IntakeRequest {
  return {
    id: `r${n}`,
    requestNumber: n,
    createdAt: `2026-12-2${n % 10}T03:00:00Z`,
    updatedAt: `2026-12-2${n % 10}T03:00:00Z`,
    sender: "Ada",
    text: `request ${n}`,
    language: "en",
    status,
    attachments: [],
    ...extra,
  };
}

const REQUESTS: IntakeRequest[] = [
  request(1, "new", { projectId: "notice" }),
  request(2, "needs_you", { projectId: "notice", updatedAt: "2026-12-21T09:30:00Z" }),
  request(3, "done", { projectId: "notice" }),
  // before migration 0003: the product is a note at the end of the text
  request(4, "fixing", { text: `request 4${projectNote("notice", "picked")}` }),
  request(5, "checking", { projectId: "afterschool" }),
  // a message for 好大壮 filed under the workshop is not a request about it
  request(6, "new", { projectId: "heinzel", kind: "message" }),
  request(7, "new", { text: `hello${messageNote()}${projectNote("heinzel", "picked")}` }),
  request(8, "new", { projectId: "other" }),
  request(9, "triaged"),
];

function report(details: Partial<MorningReport["details"][number]>[], extra: Partial<MorningReport> = {}): MorningReport {
  return {
    runId: "run-1",
    night: "2026-12-21",
    createdAt: "2026-12-21T11:00:00Z",
    headline: null,
    summary: { done: 0, awaitingApproval: 0, reverted: 0, needsYou: 0, failed: 0, waiting: 0, untouched: 0, costUsd: 0, budgetUsd: 3, failures: [], forYou: [] },
    details: details.map((d) => ({
      hz: "HZ-0000",
      sender: "Ada",
      projectId: "other",
      kind: "bug",
      outcome: "untouched",
      reason: "",
      question: null,
      compareUrl: null,
      previewUrl: null,
      checks: null,
      sonar: null,
      tries: 0,
      ...d,
    })),
    brief: null,
    markdown: "",
    ...extra,
  };
}

function check(id: string, extra: Partial<CheckRun>): CheckRun {
  return {
    id,
    runId: "run-1",
    requestId: null,
    requestNumber: null,
    attempt: 1,
    status: "done",
    startedAt: "2026-12-21T02:00:00Z",
    endedAt: null,
    summary: "",
    pass: true,
    reasons: [],
    commands: [],
    review: null,
    sonar: "",
    ...extra,
  };
}

describe("project pages: data shaping", () => {
  it("has a page for every product but 'other', the workshop included, each with a 2–4 sentence introduction", () => {
    expect(PROJECT_PAGE_IDS).toEqual(["edu-dashboard", "notice", "afterschool", "heinzel"]);
    for (const id of PROJECT_PAGE_IDS) {
      for (const locale of ["zh", "en"] as const) {
        const sentences = PROJECT_INTROS[id][locale].split(/(?<=[。！？])|(?<=[.!?])\s+(?=[A-Z])/).filter((s) => s.trim() !== "");
        expect(sentences.length, `${id} ${locale}`).toBeGreaterThanOrEqual(2);
        expect(sentences.length, `${id} ${locale}`).toBeLessThanOrEqual(4);
      }
    }
  });

  it("reads the product from the address, refusing 'other' and anything unknown", () => {
    expect(parseProjectParam("notice")).toBe("notice");
    expect(parseProjectParam(["afterschool", "notice"])).toBe("afterschool");
    expect(parseProjectParam("other")).toBeNull();
    expect(parseProjectParam("../etc")).toBeNull();
    expect(parseProjectParam(undefined)).toBeNull();
    expect(parseProjectParam(null)).toBeNull();
  });

  it("links the folder on GitHub, the live host and the desk with the product preselected", () => {
    expect(repoFolderUrl(projectById("edu-dashboard"))).toBe("https://github.com/haodaz/heinzel/tree/main/demo-app");
    expect(repoFolderUrl(projectById("heinzel"))).toBe("https://github.com/haodaz/heinzel/tree/main/intake");
    expect(repoFolderUrl(projectById("other"))).toBeNull();
    expect(projectHost(projectById("notice"))).toBe("notice.aiyeban.com");
    expect(projectHost(projectById("other"))).toBeNull();
    expect(deskHrefFor("afterschool")).toBe("/desk?project=afterschool");
  });

  it("finds a product's requests by column or by the old note, newest first, messages left out", () => {
    expect(requestsForProject(REQUESTS, "notice").map((r) => r.requestNumber)).toEqual([4, 3, 2, 1]);
    expect(requestsForProject(REQUESTS, "heinzel")).toEqual([]);
    expect(requestsForProject(REQUESTS, "edu-dashboard")).toEqual([]);
  });

  it("counts open, waiting for 好大壮 and done, and finds the last activity", () => {
    const notice = requestsForProject(REQUESTS, "notice");
    expect(countRequests(notice)).toEqual({ open: 2, waiting: 1, done: 1, total: 4 });
    expect(lastActivity(notice)).toBe("2026-12-24T03:00:00Z");
    expect(lastActivity([])).toBeNull();
  });

  it("summarises every product with a page, in the registry's order", () => {
    const summaries = projectSummaries(REQUESTS);
    expect(summaries.map((s) => s.project.id)).toEqual(["edu-dashboard", "notice", "afterschool", "heinzel"]);
    expect(summaries.map((s) => s.counts.total)).toEqual([0, 4, 1, 0]);
    expect(summaries[2]).toMatchObject({ counts: { open: 1, waiting: 0, done: 0 }, lastActivity: "2026-12-25T03:00:00Z" });
    expect(summaries[0].lastActivity).toBeNull();
  });

  it("collects the crew's report lines (by product or by request number) and release decisions, newest first", () => {
    const older = report([{ hz: "HZ-0002", projectId: "other", outcome: "awaiting_approval", reason: "a feature" }], {
      runId: "run-0",
      night: "2026-12-20",
      createdAt: "2026-12-20T11:00:00Z",
    });
    const newer = report([
      { hz: "HZ-0003", projectId: "notice", outcome: "released", previewUrl: "https://p.example" },
      { hz: "HZ-0005", projectId: "afterschool", outcome: "failed" },
    ]);
    const withRelease = REQUESTS.map((r) =>
      r.requestNumber === 1
        ? { ...r, updatedAt: "2026-12-21T12:00:00Z", crewRelease: { tier: "auto" as const, state: "released" as const, previewUrl: null, compareUrl: null, liveUrl: "https://notice.aiyeban.com" } }
        : r,
    );
    const lines = projectActivity("notice", withRelease, [older, newer]);
    expect(lines.map((l) => [l.kind, l.hz, l.outcome])).toEqual([
      ["release", "HZ-0001", "released"],
      ["report", "HZ-0003", "released"],
      ["report", "HZ-0002", "awaiting_approval"],
    ]);
    expect(lines[0].liveUrl).toBe("https://notice.aiyeban.com");
    expect(lines[1]).toMatchObject({ runId: "run-1", night: "2026-12-21", previewUrl: "https://p.example" });
    expect(projectActivity("notice", withRelease, [older, newer], 1)).toHaveLength(1);
    expect(projectActivity("edu-dashboard", withRelease, [older, newer])).toEqual([]);
  });

  it("picks the latest checks on a product's requests by id or number", () => {
    const checks = [
      check("a", { requestId: "r1", startedAt: "2026-12-21T01:00:00Z" }),
      check("b", { requestNumber: 4, startedAt: "2026-12-21T03:00:00Z" }),
      check("c", { requestId: "r5", requestNumber: 5 }),
      check("d", {}),
    ];
    expect(projectChecks("notice", REQUESTS, checks).map((c) => c.id)).toEqual(["b", "a"]);
    expect(projectChecks("afterschool", REQUESTS, checks).map((c) => c.id)).toEqual(["c"]);
    expect(projectChecks("heinzel", REQUESTS, checks)).toEqual([]);
  });
});
