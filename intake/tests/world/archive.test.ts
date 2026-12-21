import { describe, expect, it } from "vitest";
import type { IntakeRequest, RequestStatus } from "@/lib/types";
import { searchArchive, themeTable } from "@/lib/world/archive";

function request(requestNumber: number, status: RequestStatus, extra: Partial<IntakeRequest> = {}): IntakeRequest {
  return {
    id: `r${requestNumber}`,
    requestNumber,
    createdAt: "2026-12-20T10:00:00Z",
    updatedAt: "2026-12-20T10:00:00Z",
    sender: "Ada",
    text: "text",
    language: "zh",
    status,
    attachments: [],
    ...extra,
  };
}

describe("the archive shelf", () => {
  const all = [
    request(1, "done", { text: "导出按钮点了没反应，控制台报错", projectId: "edu-dashboard" }),
    request(2, "new", { text: "导出按钮" }),
    request(3, "done", { text: "Parents never see the announcement", projectId: "notice", sender: "Grace" }),
  ];

  it("finds only finished requests, newest first, by number, sender, product or text", () => {
    expect(searchArchive(all, "").map((r) => r.requestNumber)).toEqual([3, 1]);
    expect(searchArchive(all, "导出").map((r) => r.requestNumber)).toEqual([1]);
    expect(searchArchive(all, "grace").map((r) => r.requestNumber)).toEqual([3]);
    expect(searchArchive(all, "HZ-0003").map((r) => r.requestNumber)).toEqual([3]);
    expect(searchArchive(all, "家校通知 never").map((r) => r.requestNumber)).toEqual([3]);
    expect(searchArchive(all, "nothing-like-this")).toEqual([]);
  });
});

describe("the cork board's themes", () => {
  it("counts requests by kind and product, leaving out messages", () => {
    const table = themeTable([
      request(1, "new", { text: "导出按钮点了没反应，控制台报错", projectId: "edu-dashboard" }),
      request(2, "new", { text: "想看三年级数学平均分的趋势", projectId: "edu-dashboard" }),
      request(3, "new", { text: "家长说通知点开就报错了", projectId: "notice" }),
      request(4, "new", { text: "A new idea for the workshop", kind: "message", projectId: "heinzel" }),
    ]);
    expect(table.total).toBe(3);
    expect(table.projects).toEqual(["edu-dashboard", "notice"]);
    expect(table.byKind.bug).toBe(2);
    expect(table.count.bug).toEqual({ "edu-dashboard": 1, notice: 1 });
    expect(table.count.data).toEqual({ "edu-dashboard": 1 });
    // example quotes per kind, newest first, messages left out
    expect(table.quotes.bug).toEqual(["家长说通知点开就报错了", "导出按钮点了没反应，控制台报错"]);
    expect(table.quotes.data).toEqual(["想看三年级数学平均分的趋势"]);
    expect(table.quotes.question).toEqual([]);
    expect(themeTable([]).total).toBe(0);
  });

  it("keeps at most two short quotes per kind, without the demo page line", () => {
    const long = "报错".repeat(40);
    const table = themeTable([
      request(5, "new", { text: `页面: https://demo.aiyeban.com/\n\n${long}` }),
      request(6, "new", { text: "保存的时候报错了" }),
      request(7, "new", { text: "登录失败，一直报错" }),
    ]);
    expect(table.quotes.bug).toEqual(["登录失败，一直报错", "保存的时候报错了"]);
    const one = themeTable([request(5, "new", { text: `页面: https://demo.aiyeban.com/\n\n${long}` })]);
    expect(one.quotes.bug[0]).not.toContain("https");
    expect(Array.from(one.quotes.bug[0]).length).toBe(61);
  });
});
