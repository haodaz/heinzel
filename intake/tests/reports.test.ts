import { describe, expect, it } from "vitest";
import { filterItems, insightItems, recommendationsFor } from "@/lib/insightItems";
import { parseCheckRow, parseFullBrief, parseReportRow } from "@/lib/reports";
import type { IntakeRequest } from "@/lib/types";
import { BRIEF, REPORT_ROW } from "./helpers/reportFixtures";

function request(n: number, text: string): IntakeRequest {
  return { id: `r${n}`, requestNumber: n, createdAt: "2026-12-21T03:00:00Z", updatedAt: "2026-12-21T03:00:00Z", sender: "Ada", text, language: "zh", status: "new", attachments: [] };
}

describe("morning reports", () => {
  it("reads a report row, dropping what is malformed and links that are not https", () => {
    const report = parseReportRow(REPORT_ROW);
    expect(report?.headline?.en).toBe("Two live, one waits for you");
    expect(report?.summary).toMatchObject({ done: 2, awaitingApproval: 1, failed: 1, waiting: 0, costUsd: 0.42, budgetUsd: 5 });
    expect(report?.summary.forYou).toEqual([{ hz: "HZ-0005", text: { zh: "看一下预览", en: "Look at the preview" } }]);
    expect(report?.details).toHaveLength(1);
    expect(report?.details[0]).toMatchObject({ hz: "HZ-0003", outcome: "released", previewUrl: "https://p.example", compareUrl: null });
    expect(report?.brief?.themes).toHaveLength(2);
    expect(parseReportRow({ created_at: "x" })).toBeNull();
  });

  it("reads the full brief with who asked, requests, evidence, effort and what is new", () => {
    const brief = parseFullBrief(BRIEF);
    expect(brief?.themes[0]).toMatchObject({ askedBy: ["Ada", "Grace"], requests: ["HZ-0003", "HZ-0004"], summary: "Parents cannot confirm" });
    expect(brief?.recommendations[0]).toMatchObject({ evidence: ["HZ-0003: 点了没反应"], effort: "S", risk: "low" });
    expect(brief?.newRequests).toEqual(["HZ-0004"]);
    expect(parseFullBrief({ themes: [] })).toBeNull();
  });

  it("reads a check run with its commands, review and Sonar line", () => {
    const check = parseCheckRow({
      id: "r1:check:1",
      run_id: "night",
      request_id: "11111111-1111-4111-8111-000000000003",
      request_number: 3,
      attempt: 1,
      status: "done",
      started_at: "2026-12-21T02:00:00Z",
      summary: "PASS",
      output: { pass: true, reasons: [], commands: [{ name: "lint", ok: true, tail: "ok" }, { bad: 1 }], review: { verdict: "pass", reasons: [] }, sonar: "gate OK" },
    });
    expect(check).toMatchObject({ requestNumber: 3, pass: true, sonar: "gate OK", review: { verdict: "pass" } });
    expect(check?.commands).toEqual([{ name: "lint", ok: true, tail: "ok" }]);
    expect(parseCheckRow({ id: 1 })).toBeNull();
  });
});

describe("the analysis page's cards", () => {
  it("lists each night's brief, then the latest brief's themes, largest first, marking new ones", () => {
    const report = parseReportRow(REPORT_ROW);
    const items = insightItems(report ? [report] : [], []);
    expect(items.map((item) => item.type)).toEqual(["brief", "theme", "theme"]);
    const first = items[1];
    expect(first.type === "theme" && first.theme.theme).toBe("Read button does nothing");
    expect(first.type === "theme" && first.isNew).toBe(true);
    expect(filterItems(items, "new").map((item) => item.id)).toEqual([first.id]);
    expect(filterItems(items, "product", "edu-dashboard")).toHaveLength(1);
    expect(filterItems(items, "kind", "bug")).toHaveLength(1);
    expect(first.type === "theme" && report?.brief && recommendationsFor(report.brief, first.theme).map((r) => r.rank)).toEqual([1]);
  });

  it("counts live themes from the requests before the first brief", () => {
    const items = insightItems([], [request(1, "导出按钮点了没反应，控制台报错"), request(2, "导出按钮点了没反应")]);
    expect(items[0]).toMatchObject({ type: "live", kind: "bug" });
    expect(items[0].type === "live" && items[0].count).toBeGreaterThanOrEqual(1);
  });
});
