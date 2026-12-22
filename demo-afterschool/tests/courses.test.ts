import { describe, expect, it } from "vitest";
import {
  canSignUp,
  coursesHref,
  filterCourses,
  gradeName,
  gradeRange,
  parseCourseFilters,
  seatsLeft,
  slotLabel,
  weekdayName,
  weekdayOptions,
} from "@/lib/courses";
import { DATASET, type Course } from "@/lib/data";

function course(id: string, extra: Partial<Course> = {}): Course {
  return {
    id,
    school: "P01",
    category: "art",
    name: { zh: "水彩", en: "Watercolour" },
    teacher: { zh: "王老师", en: "Teacher Wang" },
    grades: [1, 6],
    room: { zh: "1号楼", en: "Building 1" },
    fee: 100,
    slots: [{ id: `${id}-1`, weekday: 2, start: "16:00", end: "17:30", capacity: 20, taken: 5 }],
    ...extra,
  };
}

describe("the course list", () => {
  it("shows every course without filters, by school", () => {
    const all = filterCourses(DATASET.courses, { school: "", grade: 0, weekday: 0 }, "zh");
    expect(all).toHaveLength(40);
    const schools = all.map((item) => item.school);
    expect([...schools].sort((a, b) => a.localeCompare(b))).toEqual(schools);
  });

  it("filters by school, by grade and by weekday", () => {
    const courses = [
      course("a"),
      course("b", { school: "P02" }),
      course("c", { grades: [7, 9], school: "J01" }),
      course("d", { slots: [{ id: "d-1", weekday: 3, start: "16:00", end: "17:00", capacity: 10, taken: 1 }] }),
    ];
    expect(filterCourses(courses, { school: "P02", grade: 0, weekday: 0 }, "en").map((c) => c.id)).toEqual(["b"]);
    expect(filterCourses(courses, { school: "", grade: 8, weekday: 0 }, "en").map((c) => c.id)).toEqual(["c"]);
    expect(filterCourses(courses, { school: "", grade: 0, weekday: 3 }, "en").map((c) => c.id)).toEqual(["d"]);
  });

  it("reads the filters from the address and writes them back", () => {
    const filters = parseCourseFilters({ school: "P03", grade: "4", weekday: "2" }, DATASET);
    expect(filters).toEqual({ school: "P03", grade: 4, weekday: 2 });
    expect(coursesHref(filters)).toBe("/courses?school=P03&grade=4&weekday=2");
    expect(parseCourseFilters({ school: "X", grade: "12", weekday: "sunday" }, DATASET)).toEqual({
      school: "",
      grade: 0,
      weekday: 0,
    });
    expect(coursesHref({ school: "", grade: 0, weekday: 0 })).toBe("/courses");
  });

  it("offers Monday to Friday in the 星期 filter, and no weekend", () => {
    const labels = weekdayOptions().map((day) => weekdayName(day, "zh"));
    expect(labels).toEqual(["周一", "周二", "周三", "周四", "周五"]);
    expect(labels).toHaveLength(5);
    expect(labels).toContain("周五");
    expect(labels).not.toContain("周六");
    expect(labels).not.toContain("周日");
    expect(parseCourseFilters({ weekday: "5" }, DATASET).weekday).toBe(5);
    const friday = course("f", { slots: [{ id: "f-1", weekday: 5, start: "16:00", end: "17:00", capacity: 10, taken: 1 }] });
    expect(filterCourses([course("a"), friday], { school: "", grade: 0, weekday: 5 }, "zh").map((c) => c.id)).toEqual([
      "f",
    ]);
  });
});

describe("names and seats", () => {
  it("names grades, grade ranges and weekdays in both languages", () => {
    expect(gradeName(3, "zh")).toBe("三年级");
    expect(gradeRange([3, 6], "zh")).toBe("三–六年级");
    expect(gradeRange([7, 9], "en")).toBe("Grades 7–9");
    expect(gradeRange([5, 5], "en")).toBe("Grade 5");
    expect(weekdayName(1, "zh")).toBe("周一");
    expect(weekdayName(3, "en")).toBe("Wednesday");
  });

  it("labels a slot and counts its free seats", () => {
    const slot = { id: "x", weekday: 2, start: "16:00", end: "17:30", capacity: 20, taken: 15 };
    expect(slotLabel(slot, "zh")).toBe("周二 16:00–17:30");
    expect(seatsLeft(slot)).toBe(5);
  });

  it("never counts fewer than 0 seats and takes no sign-ups on a full slot", () => {
    const slot = { id: "x", weekday: 4, start: "16:00", end: "17:30", capacity: 10, taken: 10 };
    expect(seatsLeft({ ...slot, taken: 12 })).toBe(0);
    expect(seatsLeft({ ...slot, taken: 11 })).toBe(0);
    expect(seatsLeft(slot)).toBe(0);
    expect(canSignUp({ ...slot, taken: 12 })).toBe(false);
    expect(canSignUp({ ...slot, taken: 11 })).toBe(false);
    expect(canSignUp(slot)).toBe(false);
    expect(canSignUp({ ...slot, taken: 8 })).toBe(true);
  });
});
