import { describe, expect, it } from "vitest";
import { DATASET, classByCode, noticeById, schoolByCode } from "@/lib/data";

describe("the seeded notices", () => {
  it("has 8 schools, 3 classes each and 60 notices over the autumn term", () => {
    expect(DATASET.schools).toHaveLength(8);
    expect(DATASET.classes).toHaveLength(24);
    expect(DATASET.notices).toHaveLength(60);
    const days = DATASET.notices.map((notice) => notice.sentAt.slice(0, 10)).sort((a, b) => a.localeCompare(b));
    expect(days[0] >= "2026-08-31").toBe(true);
    expect(days.at(-1)! <= "2026-12-19").toBe(true);
  });

  it("sends every notice to classes of its own school, with read counts no higher than the parents", () => {
    for (const notice of DATASET.notices) {
      expect(schoolByCode(notice.school), notice.id).toBeTruthy();
      for (const code of notice.classes) {
        const schoolClass = classByCode(code);
        expect(schoolClass?.school, notice.id).toBe(notice.school);
        expect(notice.reads[code]).toBeLessThanOrEqual(schoolClass?.parents ?? 0);
      }
      expect(notice.title.zh && notice.title.en && notice.body.zh && notice.body.en).toBeTruthy();
    }
  });

  it("keeps a few drafts, which nobody has read", () => {
    const drafts = DATASET.notices.filter((notice) => notice.status === "draft");
    expect(drafts.length).toBeGreaterThan(0);
    for (const draft of drafts) expect(Object.values(draft.reads).every((count) => count === 0)).toBe(true);
  });

  it("finds notices, schools and classes by their code", () => {
    expect(noticeById("N001")?.id).toBe("N001");
    expect(noticeById("N999")).toBeUndefined();
    expect(classByCode("P01-3-1")?.name.zh).toBe("三年级1班");
    expect(schoolByCode("J02")?.name.en).toBe("Yunxi Experimental Middle");
  });
});
