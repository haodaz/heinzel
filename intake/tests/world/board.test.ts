import { describe, expect, it } from "vitest";
import { REQUEST_STATUSES, type IntakeRequest, type RequestStatus } from "@/lib/types";
import {
  BOARD_COLUMNS,
  BOARD_PROJECTS,
  STATUS_COLUMNS,
  TEXTURE_SIZE,
  boardColumns,
  columnFor,
  projectCounts,
  textureLayout,
} from "@/lib/world/board";
import { FEATURES, FEATURE_PAGES, featureForSpot, featureLabel } from "@/lib/world/features";
import { VERBS } from "@/lib/world/verbs";
import { HOTSPOTS } from "@/lib/world/layout";
import { isMessage, messageNote, projectNote, textWithoutNotes } from "@/lib/requestProject";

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

describe("the project board's columns", () => {
  it("has the request flow plus the messages lane, in both languages", () => {
    expect(BOARD_COLUMNS.map((c) => c.label.zh)).toEqual(["新信", "分诊中", "修理中", "检查中", "等好大壮", "完成", "留言"]);
    expect(BOARD_COLUMNS.map((c) => c.label.en)).toEqual(["New", "Triage", "Fixing", "Checking", "Her decision", "Done", "Messages"]);
    expect(BOARD_PROJECTS).toEqual(["edu-dashboard", "notice", "afterschool", "heinzel"]);
  });

  it("maps every status to a column in one table, fixing and checking included", () => {
    expect(Object.keys(STATUS_COLUMNS).sort((a, b) => a.localeCompare(b))).toEqual(
      [...REQUEST_STATUSES].sort((a, b) => a.localeCompare(b)),
    );
    expect(columnFor(request(1, "fixing"))).toBe("fixing");
    expect(columnFor(request(1, "in_progress"))).toBe("fixing");
    expect(columnFor(request(1, "checking"))).toBe("checking");
    expect(columnFor(request(1, "triaged"))).toBe("triage");
    expect(columnFor(request(1, "bogus" as RequestStatus))).toBe("new");
  });

  it("puts messages for the Product Creator in their own lane, by column or by the old note", () => {
    expect(columnFor(request(1, "new", { kind: "message" }))).toBe("messages");
    expect(columnFor(request(1, "done", { text: `Idea${messageNote()}${projectNote("heinzel", "picked")}` }))).toBe("messages");
    expect(columnFor(request(1, "new", { kind: "request", text: `x${messageNote()}` }))).toBe("new");
  });

  it("lists the cards of each column oldest first, with the project colour, and filters by project", () => {
    const all = [
      request(5, "new", { projectId: "notice" }),
      request(2, "new", { projectId: "edu-dashboard" }),
      request(3, "checking"),
      request(4, "new", { kind: "message", projectId: "heinzel" }),
    ];
    const columns = boardColumns(all);
    const newCards = columns.find((c) => c.column.id === "new")?.cards ?? [];
    expect(newCards.map((c) => c.label)).toEqual(["HZ-0002", "HZ-0005"]);
    expect(newCards[1].color).toBe("#7fd1c7");
    expect(columns.find((c) => c.column.id === "messages")?.cards.map((c) => c.label)).toEqual(["HZ-0004"]);
    expect(columns.find((c) => c.column.id === "checking")?.cards[0].project).toBeNull();
    const notice = boardColumns(all, "notice");
    expect(notice.flatMap((c) => c.cards).map((c) => c.label)).toEqual(["HZ-0005"]);
    expect(projectCounts(all)).toMatchObject({ notice: 1, "edu-dashboard": 1, heinzel: 1, other: 1 });
  });
});

describe("the board's texture layout", () => {
  it("places the project row on top and the columns side by side inside the texture", () => {
    const layout = textureLayout(boardColumns([request(1, "new")]), projectCounts([]));
    expect(layout.projects.map((p) => p.id)).toEqual(BOARD_PROJECTS);
    expect(layout.columns).toHaveLength(BOARD_COLUMNS.length);
    for (const [i, column] of layout.columns.entries()) {
      expect(column.x).toBeGreaterThanOrEqual(0);
      expect(column.x + column.w).toBeLessThanOrEqual(TEXTURE_SIZE.w);
      expect(column.y + column.h).toBeLessThanOrEqual(TEXTURE_SIZE.h);
      expect(column.y).toBeGreaterThanOrEqual(layout.title.y + layout.title.h);
      if (i > 0) expect(column.x).toBeGreaterThan(layout.columns[i - 1].x + layout.columns[i - 1].w);
    }
    expect(layout.columns[0].count).toBe(1);
    expect(layout.columns[0].cards[0].y).toBeGreaterThanOrEqual(layout.columns[0].header.y + layout.columns[0].header.h);
  });

  it("stacks cards without overlap and counts the ones that do not fit as +N", () => {
    const many = Array.from({ length: 40 }, (_, i) => request(i + 1, "done"));
    const done = textureLayout(boardColumns(many), projectCounts(many)).columns.find((c) => c.id === "done");
    expect(done?.count).toBe(40);
    const cards = done?.cards ?? [];
    expect(cards.length).toBeGreaterThan(3);
    expect(cards.length + (done?.overflow ?? 0)).toBe(40);
    for (let i = 1; i < cards.length; i++) expect(cards[i].y).toBeGreaterThanOrEqual(cards[i - 1].y + cards[i - 1].h);
    const last = cards.at(-1);
    expect((last?.y ?? 0) + (last?.h ?? 0)).toBeLessThanOrEqual((done?.y ?? 0) + (done?.h ?? 0));
    const few = textureLayout(boardColumns([request(1, "done")]), projectCounts([])).columns.find((c) => c.id === "done");
    expect(few?.overflow).toBe(0);
  });
});

describe("the workshop's features", () => {
  it("gives every feature a hotspot in the room, a bilingual label and hint, and a panel", () => {
    expect(FEATURES.map((f) => f.panel)).toEqual(["feedback", "board", "report", "archive", "themes", "checks"]);
    for (const feature of FEATURES) {
      expect(HOTSPOTS.some((spot) => spot.id === feature.spot), feature.spot).toBe(true);
      expect(feature.label.zh && feature.label.en && feature.hint.zh && feature.hint.en).toBeTruthy();
      expect(feature.labelAt.y).toBeGreaterThan(0.5);
    }
    expect(new Set(FEATURES.map((f) => f.spot)).size).toBe(FEATURES.length);
    expect(featureForSpot("BOARD")?.panel).toBe("board");
    expect(featureForSpot("FIXER")).toBeNull();
    // one language only: the current UI language
    expect(featureLabel(FEATURES[0], "zh")).toBe("✉ 意见箱 · 给 Heinzel 提意见");
    expect(featureLabel(FEATURES[0], "en")).toBe("✉ Feedback on Heinzel");
    for (const feature of FEATURES) {
      expect(featureLabel(feature, "zh")).not.toContain(feature.label.en);
      expect(featureLabel(feature, "en")).not.toContain(feature.label.zh);
    }
  });

  it("has one way in and no duplicate functions: each prop does one distinct thing with its own verb", () => {
    // no bell any more; the mail slot has one distinct job: feedback on Heinzel itself
    expect(FEATURES.some((f) => f.spot === ("BELL" as string))).toBe(false);
    expect(FEATURES.filter((f) => f.panel === "feedback").map((f) => f.spot)).toEqual(["INBOX"]);
    expect(featureForSpot("INBOX")?.label.zh).toBe("意见箱 · 给 Heinzel 提意见");
    expect(new Set(Object.values(FEATURE_PAGES)).size).toBe(FEATURES.length);
    expect(new Set(FEATURES.map((f) => f.panel)).size).toBe(FEATURES.length);
    const verbs = Object.fromEntries(FEATURES.map((f) => [f.spot, VERBS[f.verb].zh]));
    expect(verbs).toEqual({
      INBOX: "提意见",
      BOARD: "查看",
      CORKBOARD: "查看",
      PRINTING_PRESS: "看晨报",
      ARCHIVE_SHELF: "看往期",
      INSPECTION: "看检查记录",
    });
    // each hover hint starts by saying what it does, with the same verb
    for (const feature of FEATURES) expect(feature.hint.zh.startsWith(VERBS[feature.verb].zh), feature.spot).toBe(true);
  });

  it("hides the notes the server adds before the migrations run", () => {
    const text = `Please handle the gate${messageNote()}${projectNote("other", "picked")}`;
    expect(textWithoutNotes(text)).toBe("Please handle the gate");
    expect(isMessage({ text })).toBe(true);
    expect(isMessage({ text: "plain" })).toBe(false);
  });
});
