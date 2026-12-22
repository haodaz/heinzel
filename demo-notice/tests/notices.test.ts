import { describe, expect, it } from "vitest";
import { DATASET, type Notice } from "@/lib/data";
import { parseTeacherFilters, teacherHref } from "@/lib/filters";
import { formatNoticeDate, formatPercent, formatTime } from "@/lib/format";
import {
  PAGE_SIZE,
  noticesForClass,
  overallReadRate,
  readRows,
  recipients,
  targetLabel,
  teacherNotices,
} from "@/lib/notices";

function notice(id: string, extra: Partial<Notice> = {}): Notice {
  return {
    id,
    school: "P01",
    classes: ["P01-3-1"],
    title: { zh: "标题", en: "Title" },
    body: { zh: "内容", en: "Body" },
    attachment: null,
    sentAt: "2026-10-10T06:00:00.000Z",
    status: "sent",
    reads: { "P01-3-1": 10 },
    ...extra,
  };
}

describe("the teachers' list", () => {
  it("shows every notice newest first, one page at a time", () => {
    const first = teacherNotices(DATASET.notices, { school: "", status: "all", page: 1 });
    expect(first.total).toBe(60);
    expect(first.notices).toHaveLength(PAGE_SIZE);
    expect(first.pages).toBe(4);
    const times = first.notices.map((item) => item.sentAt);
    expect([...times].sort((a, b) => b.localeCompare(a))).toEqual(times);
    expect(teacherNotices(DATASET.notices, { school: "", status: "all", page: 99 }).page).toBe(4);
  });

  it("filters by school and by status", () => {
    const p01 = teacherNotices(DATASET.notices, { school: "P01", status: "all", page: 1 });
    expect(p01.notices.every((item) => item.school === "P01")).toBe(true);
    const drafts = teacherNotices(DATASET.notices, { school: "", status: "draft", page: 1 });
    expect(drafts.notices.every((item) => item.status === "draft")).toBe(true);
    expect(drafts.total).toBeGreaterThan(0);
  });

  it("reads the filters from the address and writes them back", () => {
    const filters = parseTeacherFilters({ school: "J01", status: "draft", page: "2" }, DATASET);
    expect(filters).toEqual({ school: "J01", status: "draft", page: 2 });
    expect(teacherHref(filters)).toBe("/teacher?school=J01&status=draft&page=2");
    expect(parseTeacherFilters({ school: "X", status: "odd", page: "-1" }, DATASET)).toEqual({
      school: "",
      status: "all",
      page: 1,
    });
    expect(teacherHref({ school: "", status: "all", page: 1 })).toBe("/teacher");
  });
});

describe("a class's notices", () => {
  it("lists the notices sent to the class, newest first", () => {
    const list = noticesForClass(
      [
        notice("a", { sentAt: "2026-10-01T06:00:00.000Z" }),
        notice("b", { classes: ["P01-4-2"] }),
        notice("c", { sentAt: "2026-11-01T06:00:00.000Z", classes: ["P01-3-1", "P01-4-2"] }),
      ],
      "P01-3-1",
    );
    expect(list.map((item) => item.id)).toEqual(["c", "a"]);
  });

  it("names who a notice goes to: the whole school, or the classes", () => {
    const whole = notice("w", { classes: ["P01-3-1", "P01-4-2", "P01-5-1"] });
    expect(targetLabel(whole, "zh", "全校")).toBe("全校");
    expect(targetLabel(notice("one"), "en", "Whole school")).toBe("Grade 3, Class 1");
  });
});

describe("read receipts", () => {
  it("counts read and not-yet-read parents per class", () => {
    const item = notice("r", { classes: ["P01-3-1", "P01-4-2"], reads: { "P01-3-1": 30, "P01-4-2": 5 } });
    const rows = readRows(item);
    expect(rows.map((row) => [row.schoolClass.code, row.read, row.read + row.unread])).toEqual([
      ["P01-3-1", 30, rows[0].schoolClass.parents],
      ["P01-4-2", 5, rows[1].schoolClass.parents],
    ]);
    expect(recipients(item)).toBe(rows[0].schoolClass.parents + rows[1].schoolClass.parents);
  });

  it("rates each class as read out of its parents, never above 100%", () => {
    const rows = readRows(DATASET.notices.find((item) => item.id === "N039")!);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.rate).toBeCloseTo(row.read / row.schoolClass.parents);
      expect(row.rate).toBeLessThanOrEqual(1);
    }
    const grade7 = rows.find((row) => row.schoolClass.name.zh === "七年级1班")!;
    expect([grade7.read, grade7.schoolClass.parents]).toEqual([35, 36]);
    expect(formatPercent(grade7.rate, "zh-CN")).toBe("97%");
  });

  it("rates a class with no parents as 0, not NaN or Infinity", () => {
    const empty = { ...DATASET.classes[0], code: "TEST-EMPTY", parents: 0 };
    DATASET.classes.push(empty);
    try {
      const [row] = readRows(notice("z", { classes: [empty.code], reads: { [empty.code]: 0 } }));
      expect(row.rate).toBe(0);
    } finally {
      DATASET.classes.splice(DATASET.classes.indexOf(empty), 1);
    }
  });

  it("gives the share of everyone reached who confirmed, over sent notices", () => {
    const item = notice("r", { reads: { "P01-3-1": 20 } });
    expect(overallReadRate([item])).toBeCloseTo(20 / recipients(item));
    expect(overallReadRate([])).toBe(0);
  });
});

describe("formatting", () => {
  it("shows the send time in China time", () => {
    expect(formatTime("2026-12-18T09:15:00.000Z")).toBe("17:15");
    expect(formatNoticeDate("2026-12-18T09:15:00.000Z", "zh")).toBe("2026-12-18 17:15");
    expect(formatNoticeDate("2026-12-18T09:15:00.000Z", "en")).toBe("2026-12-18, 17:15");
  });

  it("formats percentages as whole numbers", () => {
    expect(formatPercent(0.864, "en")).toBe("86%");
  });
});
