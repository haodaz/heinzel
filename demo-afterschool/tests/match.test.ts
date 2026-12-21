import { describe, expect, it } from "vitest";
import { DATASET, type Course, type Slot } from "@/lib/data";
import {
  SCORE,
  isReady,
  matchHref,
  matchReason,
  parseMatchRequest,
  planByWeekday,
  planWeek,
  slotsClash,
  suggestCourses,
  type MatchRequest,
} from "@/lib/match";

function slot(id: string, weekday: number, start: string, end: string, taken = 5): Slot {
  return { id, weekday, start, end, capacity: 20, taken };
}

function course(id: string, extra: Partial<Course> = {}): Course {
  return {
    id,
    school: "P01",
    category: "football",
    name: { zh: `课程${id}`, en: `Course ${id}` },
    teacher: { zh: "王老师", en: "Teacher Wang" },
    grades: [1, 6],
    room: { zh: "操场", en: "Field" },
    fee: 300,
    slots: [slot(`${id}-1`, 2, "16:00", "17:00")],
    ...extra,
  };
}

const request = (extra: Partial<MatchRequest> = {}): MatchRequest => ({
  interests: ["sport"],
  days: [],
  grade: 3,
  school: "",
  ...extra,
});

describe("reading the Match me form", () => {
  it("keeps up to three known interests, the known weekdays, the grade and the school", () => {
    const parsed = parseMatchRequest(
      { interest: ["sport", "nope", "sport", "art", "tech", "music"], day: ["3", "1", "9", "x"], grade: "4", school: "P01" },
      DATASET,
    );
    expect(parsed).toEqual({ interests: ["sport", "art", "tech"], days: [1, 3], grade: 4, school: "P01" });
    expect(matchHref(parsed)).toBe("/match?interest=sport&interest=art&interest=tech&day=1&day=3&grade=4&school=P01");
  });

  it("is not ready without an interest or a grade", () => {
    const empty = parseMatchRequest({ grade: "12", school: "X" }, DATASET);
    expect(empty).toEqual({ interests: [], days: [], grade: 0, school: "" });
    expect(matchHref(empty)).toBe("/match");
    expect(isReady(empty)).toBe(false);
    expect(isReady(request({ grade: 0 }))).toBe(false);
    expect(suggestCourses(DATASET.courses, request({ interests: [] }))).toEqual([]);
  });
});

describe("ranking", () => {
  it("ranks by score, then by seats left, then by course", () => {
    const courses = [
      course("a", { slots: [slot("a-1", 2, "16:00", "17:00", 15)] }),
      course("b", { slots: [slot("b-1", 2, "16:00", "17:00", 5)] }),
      course("c", { fee: 0 }),
      course("d", { slots: [slot("d-1", 2, "16:00", "17:00", 15)] }),
      course("e", { category: "choir", fee: 0 }),
    ];
    const ranked = suggestCourses(courses, request());
    expect(ranked.map((item) => item.course.id)).toEqual(["c", "b", "a", "d"]);
    expect(ranked.map((item) => item.score)).toEqual([90, 80, 75, 75]);
  });

  it("scores interests, free days, seats and fees, and picks the best slot", () => {
    const coding = course("x", {
      category: "coding",
      fee: 150,
      slots: [slot("x-1", 1, "16:00", "17:00", 18), slot("x-2", 3, "16:00", "17:00", 2)],
    });
    const [pick] = suggestCourses([coding], request({ interests: ["tech", "puzzle"], days: [1, 3] }));
    expect(pick.interests).toEqual(["tech", "puzzle"]);
    expect(pick.slot.id).toBe("x-2");
    expect(pick.slots.map((item) => item.id)).toEqual(["x-2", "x-1"]);
    expect(pick.score).toBe(SCORE.interest + SCORE.extraInterest + SCORE.freeDay + SCORE.seatsMax + SCORE.cheap);
  });

  it("leaves out other schools, other interests and slots on busy days", () => {
    const courses = [course("a", { school: "P02" }), course("b", { category: "art" }), course("c")];
    expect(suggestCourses(courses, request({ school: "P01", days: [3] }))).toEqual([]);
    expect(suggestCourses(courses, request({ school: "P01", days: [2] })).map((item) => item.course.id)).toEqual(["c"]);
  });

  it("ranks the seeded courses of a school for a child", () => {
    const ranked = suggestCourses(
      DATASET.courses,
      request({ interests: ["sport", "art", "tech"], days: [1, 2, 4], grade: 4, school: "P01" }),
    );
    expect(ranked.map((item) => [item.course.id, item.slot.id, item.score])).toEqual([
      ["C003", "C003-2", 81],
      ["C002", "C002-1", 80],
      ["C001", "C001-1", 78],
    ]);
  });
});

describe("reasons", () => {
  const free = request({ interests: ["calm"], days: [3], grade: 2, school: "P02" });

  it("explains a pick in Chinese", () => {
    const [pick] = suggestCourses(DATASET.courses, free);
    expect(pick.course.id).toBe("C009");
    expect(matchReason(pick, free, "zh")).toBe("喜欢安静学习 + 周三有空 + 还剩 7 个名额 + 免费");
  });

  it("explains a pick in English, without a day when any day is fine", () => {
    const anyDay = request({ interests: ["tech", "puzzle"], grade: 4, school: "P01" });
    const [pick] = suggestCourses(DATASET.courses, anyDay);
    expect(matchReason(pick, anyDay, "en")).toBe("Into tech + Into puzzles + 10 seats left");
    expect(matchReason(suggestCourses(DATASET.courses, free)[0], free, "en")).toBe(
      "Into quiet study + Wednesday works + 7 seats left + No fee",
    );
  });
});

describe("the week plan", () => {
  it("tells clashing slots apart from back-to-back ones", () => {
    expect(slotsClash(slot("a", 2, "15:40", "16:40"), slot("b", 2, "16:00", "17:30"))).toBe(true);
    expect(slotsClash(slot("a", 2, "15:40", "16:40"), slot("b", 2, "16:40", "17:40"))).toBe(false);
    expect(slotsClash(slot("a", 2, "15:40", "16:40"), slot("b", 3, "15:40", "16:40"))).toBe(false);
  });

  it("keeps the top picks that don't clash, moving to another slot when it can", () => {
    const courses = [
      course("a", { category: "football", fee: 0, slots: [slot("a-1", 2, "16:00", "17:30")] }),
      course("b", { category: "science", slots: [slot("b-1", 2, "16:30", "17:30"), slot("b-2", 4, "16:00", "17:00", 15)] }),
      course("c", { category: "science", slots: [slot("c-1", 3, "16:00", "17:00")] }),
      course("d", { category: "football", slots: [slot("d-1", 1, "16:00", "17:00")] }),
      course("e", { category: "chess", school: "P02", slots: [slot("e-1", 3, "16:00", "17:00")] }),
      course("f", { category: "chess", slots: [slot("f-1", 5, "16:00", "17:00")] }),
    ];
    const picks = suggestCourses(courses, request({ interests: ["sport", "tech", "puzzle"] }));
    const planned = planWeek(picks);
    expect(planned.map((item) => item.slot.id)).toEqual(["a-1", "b-2", "f-1"]);
    for (const item of planned) {
      expect(planned.filter((other) => other !== item && slotsClash(other.slot, item.slot))).toEqual([]);
    }
    expect(planWeek(picks, 1)).toHaveLength(1);
  });

  it("lays the plan out Monday to Friday", () => {
    const picks = suggestCourses(
      DATASET.courses,
      request({ interests: ["sport", "art", "tech"], days: [1, 2, 4], grade: 4, school: "P01" }),
    );
    const week = planByWeekday(planWeek(picks));
    expect(week.map((day) => day.weekday)).toEqual([1, 2, 3, 4, 5]);
    expect(week.map((day) => day.items.map((item) => item.suggestion.course.id))).toEqual([
      ["C003"],
      ["C002"],
      [],
      ["C001"],
      [],
    ]);
  });
});
