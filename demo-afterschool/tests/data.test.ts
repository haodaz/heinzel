import { describe, expect, it } from "vitest";
import { DATASET, categoryByCode, courseById, schoolByCode, slotById } from "@/lib/data";

describe("the seeded courses", () => {
  it("has 8 schools and 40 courses, five per school", () => {
    expect(DATASET.schools).toHaveLength(8);
    expect(DATASET.courses).toHaveLength(40);
    for (const school of DATASET.schools) {
      expect(DATASET.courses.filter((course) => course.school === school.code)).toHaveLength(5);
    }
  });

  it("gives every course a known category, a grade range for its school and one or two school-day slots", () => {
    for (const course of DATASET.courses) {
      const school = schoolByCode(course.school);
      expect(categoryByCode(course.category), course.id).toBeTruthy();
      expect(course.grades[0]).toBeLessThanOrEqual(course.grades[1]);
      expect(school?.level === "primary" ? course.grades[1] <= 6 : course.grades[0] >= 7).toBe(true);
      expect(course.slots.length).toBeGreaterThanOrEqual(1);
      expect(course.slots.length).toBeLessThanOrEqual(2);
      for (const slot of course.slots) {
        expect(slot.weekday).toBeGreaterThanOrEqual(1);
        expect(slot.weekday).toBeLessThanOrEqual(5);
        expect(slot.start < slot.end).toBe(true);
      }
      expect(course.name.zh && course.name.en && course.teacher.zh && course.room.en).toBeTruthy();
    }
  });

  it("finds courses and slots by their id", () => {
    expect(courseById("C001")?.id).toBe("C001");
    expect(courseById("C999")).toBeUndefined();
    expect(slotById("C001-1")?.course.id).toBe("C001");
    expect(slotById("nope")).toBeUndefined();
  });
});
