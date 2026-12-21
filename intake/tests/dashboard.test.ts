import { describe, expect, it } from "vitest";
import { bannerLine, crewSummary, feedItems, myRequests, parseView, viewHref } from "@/lib/dashboard";
import { dictionary, type MessageKey } from "@/lib/i18n/dictionary";
import type { IntakeRequest, RequestStatus } from "@/lib/types";

const en = (key: MessageKey) => dictionary.en[key];
const zh = (key: MessageKey) => dictionary.zh[key];

function request(
  requestNumber: number,
  status: RequestStatus,
  extra: Partial<IntakeRequest> = {},
): IntakeRequest {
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

describe("view in the address", () => {
  it("opens the dashboard only for view=dashboard", () => {
    expect(parseView("dashboard")).toBe("dashboard");
    expect(parseView(["dashboard", "world"])).toBe("dashboard");
    expect(parseView("world")).toBe("world");
    expect(parseView("nonsense")).toBe("world");
    expect(parseView(undefined)).toBe("world");
  });

  it("writes the view into the address and keeps the other parameters", () => {
    expect(viewHref("/inbox?from=https%3A%2F%2Fdemo.aiyeban.com%2F", "dashboard")).toBe(
      "/inbox?from=https%3A%2F%2Fdemo.aiyeban.com%2F&view=dashboard",
    );
    expect(viewHref("/inbox?view=dashboard&edit=1", "world")).toBe("/inbox?edit=1");
    expect(viewHref("https://www.aiyeban.com/inbox", "world")).toBe("/inbox");
  });
});

describe("banner line over the world (the visitor's own requests only)", () => {
  it("puts the visitor's requests waiting for Hao Dazhuang first", () => {
    const mine = [request(1, "new"), request(4, "needs_you"), request(3, "needs_you")];
    expect(bannerLine(mine, zh)).toEqual({ text: "你的 2 件在等好大壮决定：HZ-0003, HZ-0004", action: "requests", cta: "看清单" });
  });

  it("tells where the visitor's requests are: in the in-tray, in progress, done", () => {
    expect(bannerLine([request(2, "new"), request(5, "in_progress")], zh)).toEqual({
      text: "你的 1 件在收件盘里，等夜班来取",
      action: "requests",
      cta: "看清单",
    });
    expect(bannerLine([request(2, "new")], en).text).toBe("1 of yours in the in-tray, waiting for the crew");
    expect(bannerLine([request(7, "triaged"), request(6, "in_progress"), request(1, "done")], en)).toEqual({
      text: "2 of yours in progress, HZ-0006 on the bench",
      action: "requests",
      cta: "See the list",
    });
    expect(bannerLine([request(1, "done"), request(2, "done")], zh).text).toBe("你的 2 件已完成 · 去看回执");
  });

  it("invites a newcomer to the reception elf, with nothing personal", () => {
    expect(bannerLine([], zh)).toEqual({ text: "前台精灵在等你 · 有事找她", action: "reception", cta: "找前台" });
    expect(bannerLine([], en)).toEqual({
      text: "The reception elf is waiting for you · ask her anything",
      action: "reception",
      cta: "Go to reception",
    });
  });

  it("agrees with My requests: a signed-in owner with no requests of her own gets the invitation", () => {
    const all = [request(1, "done", { userId: "u-other" }), request(2, "done", { userId: "u-other" })];
    expect(bannerLine(myRequests(all, "Ada", "u-owner"), zh).text).toBe("前台精灵在等你 · 有事找她");
  });
});

describe("my requests", () => {
  const all = [
    request(1, "new", { sender: "Ada" }),
    request(2, "done", { sender: "  ada  " }),
    request(3, "new", { sender: "Grace" }),
    request(4, "needs_you", { sender: "ADA" }),
  ];

  it("keeps the requests sent under this name, ignoring case and spaces, newest first", () => {
    expect(myRequests(all, "Ada").map((r) => r.requestNumber)).toEqual([4, 2, 1]);
    expect(myRequests(all, " grace ").map((r) => r.requestNumber)).toEqual([3]);
  });

  it("has nothing without a name or for a stranger", () => {
    expect(myRequests(all, null)).toEqual([]);
    expect(myRequests(all, "   ")).toEqual([]);
    expect(myRequests(all, "Linus")).toEqual([]);
  });

  it("filters by the account when signed in, not by the name", () => {
    const withUsers = [
      { ...all[0], userId: "u1" },
      { ...all[1], userId: "u2" },
      { ...all[2], userId: "u1" },
      all[3],
    ];
    expect(myRequests(withUsers, "Ada", "u1").map((r) => r.requestNumber)).toEqual([3, 1]);
    expect(myRequests(withUsers, null, "u3")).toEqual([]);
  });

  it("does not reorder the list it was given", () => {
    myRequests(all, "Ada");
    expect(all.map((r) => r.requestNumber)).toEqual([1, 2, 3, 4]);
  });
});

describe("workshop feed", () => {
  it("lists arrivals and status changes newest first, up to the limit", () => {
    const items = feedItems(
      [
        request(1, "done", { createdAt: "2026-12-20T08:00:00Z", updatedAt: "2026-12-20T12:00:00Z" }),
        request(2, "new", { createdAt: "2026-12-20T11:00:00Z", updatedAt: "2026-12-20T11:00:00Z" }),
        request(3, "triaged", { createdAt: "2026-12-20T09:00:00Z", updatedAt: "2026-12-20T09:00:00Z" }),
      ],
      2,
    );
    expect(items.map((item) => [item.request.requestNumber, item.kind, item.at])).toEqual([
      [1, "status", "2026-12-20T12:00:00Z"],
      [2, "sent", "2026-12-20T11:00:00Z"],
    ]);
  });

  it("is empty for no requests or a broken limit", () => {
    expect(feedItems([])).toEqual([]);
    expect(feedItems([request(1, "new")], -3)).toEqual([]);
  });
});

describe("crew panel", () => {
  it("gives each elf its count and the card in its hands; the triage elf also fetches the in-tray", () => {
    const crew = crewSummary([request(5, "new"), request(9, "in_progress"), request(8, "in_progress")]);
    expect(crew.map((elf) => [elf.role, elf.count, elf.holding?.requestNumber ?? null])).toEqual([
      ["triage", 1, 5],
      ["fixer", 2, 8],
      ["checker", 0, null],
      ["analyst", 0, null],
      ["reporter", 0, null],
    ]);
  });

  it("prefers the triage elf's own desk over the in-tray", () => {
    expect(crewSummary([request(2, "new"), request(6, "triaged")])[0]).toMatchObject({ count: 2, holding: { id: "r6" } });
  });
});
