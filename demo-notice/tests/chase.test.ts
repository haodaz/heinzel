import { describe, expect, it } from "vitest";
import { seatLabel, stableHash, unreadParents } from "@/lib/chase";

describe("the chase list", () => {
  it("picks as many distinct seats as parents have not read, in order", () => {
    const people = unreadParents("N039", "J03-8-2", 45, 10);
    const seats = people.map((person) => person.seat);
    expect(seats).toHaveLength(10);
    expect(new Set(seats).size).toBe(10);
    expect([...seats].sort((a, b) => a - b)).toEqual(seats);
    expect(seats.every((seat) => seat >= 1 && seat <= 45)).toBe(true);
    expect(people[0].surname.zh).toBeTruthy();
    expect(people[0].surname.en).toMatch(/^[A-Z][a-z]+$/);
  });

  it("gives the same people every time, and different people for another notice", () => {
    expect(unreadParents("N039", "J03-8-2", 45, 10)).toEqual(unreadParents("N039", "J03-8-2", 45, 10));
    expect(unreadParents("N045", "J03-8-2", 45, 10)).not.toEqual(unreadParents("N039", "J03-8-2", 45, 10));
  });

  it("never lists more parents than the class has", () => {
    expect(unreadParents("N1", "P01-3-1", 5, 9)).toHaveLength(5);
    expect(unreadParents("N1", "P01-3-1", 5, 0)).toEqual([]);
  });

  it("writes seat numbers with two digits and hashes stably", () => {
    expect(seatLabel(7)).toBe("07");
    expect(seatLabel(42)).toBe("42");
    expect(stableHash("abc")).toBe(stableHash("abc"));
    expect(stableHash("abc")).not.toBe(stableHash("abd"));
  });
});
