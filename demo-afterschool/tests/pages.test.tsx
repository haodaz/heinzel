import { render, screen, within } from "@testing-library/react";
import { DATASET, type Course } from "@/lib/data";
import { describe, expect, it, vi } from "vitest";
import CoursesPage from "@/app/courses/page";
import MinePage from "@/app/mine/page";
import MatchPage from "@/app/match/page";
import HomePage from "@/app/page";
import SignupPage from "@/app/signup/page";
import { useLocale } from "./helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

describe("pages", () => {
  it("introduces the product in Chinese when no language is saved", async () => {
    useLocale();
    render(await HomePage());
    expect(screen.getByRole("heading", { level: 1, name: "云溪课后伙伴" })).toBeTruthy();
    expect(screen.getByText("给正在挑课后课程的家长")).toBeTruthy();
    expect(screen.getByText("门课程", { selector: ".stat-label" }).previousElementSibling?.textContent).toBe("40");
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(3);
    expect(screen.getByText("演示版：规则生成")).toBeTruthy();
  });

  it("says what a tester can try and leads into the app and to feedback", async () => {
    useLocale("en");
    render(await HomePage());
    const tryList = screen.getByRole("heading", { name: "What you can try" }).nextElementSibling;
    expect(tryList?.querySelectorAll("li")).toHaveLength(6);
    expect(screen.getByRole("link", { name: "Try it: Match me →" }).getAttribute("href")).toBe("/match");
    expect(screen.getByRole("link", { name: "Browse all courses" }).getAttribute("href")).toBe("/courses");
    expect(screen.getByRole("link", { name: "or see a ready-made example" }).getAttribute("href")).toMatch(/^\/match\?interest=/);
    expect(screen.getByRole("link", { name: "Send feedback" }).getAttribute("href")).toBe("https://www.aiyeban.com/inbox");
  });

  it("asks about the child before Match me suggests anything", async () => {
    useLocale("zh");
    render(await MatchPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("heading", { level: 1, name: "帮我配课" })).toBeTruthy();
    expect(screen.getByText("先说说孩子的情况")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "运动" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "哪几天有空" })).toBeTruthy();
    expect(screen.getByLabelText("年级")).toBeTruthy();
  });

  it("shows ranked picks with reasons, sign-up links and a week plan", async () => {
    useLocale("en");
    const searchParams = Promise.resolve({ interest: ["sport", "art", "tech"], day: ["1", "2", "4"], grade: "4", school: "P01" });
    render(await MatchPage({ searchParams }));
    expect(screen.getByRole("heading", { name: "3 picks for your child" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Sports" })).toHaveProperty("checked", true);
    expect(screen.getByText("Into sports + Monday works + 6 seats left")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Sign up for this slot" })[0].getAttribute("href")).toBe("/signup?slot=C003-2");
    const week = screen.getByRole("heading", { name: "Week at a glance" }).closest("section");
    expect(week?.querySelectorAll(".week-block")).toHaveLength(3);
    expect(week?.querySelectorAll(".week-free")).toHaveLength(2);
  });

  it("lists the courses of a school with their slots and sign-up links", async () => {
    useLocale("en");
    render(await CoursesPage({ searchParams: Promise.resolve({ school: "J02" }) }));
    expect(screen.getByText("5 courses")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(5);
    expect(screen.getAllByRole("link", { name: "Sign up" })[0].getAttribute("href")).toMatch(/^\/signup\?slot=C\d{3}-\d$/);
  });

  it("shows Full and no Sign up on Thursday courses with no seats left", async () => {
    useLocale("en");
    const thursday = (id: string, en: string, taken: number): Course => ({
      id,
      school: "P01",
      category: "art",
      name: { zh: en, en },
      teacher: { zh: "王老师", en: "Teacher Wang" },
      grades: [1, 6],
      room: { zh: "1号楼", en: "Building 1" },
      fee: 0,
      slots: [{ id: `${id}-1`, weekday: 4, start: "16:00", end: "17:30", capacity: 10, taken }],
    });
    const original = DATASET.courses;
    DATASET.courses = [thursday("T1", "Over by two", 12), thursday("T2", "Over by one", 11), thursday("T3", "Two left", 8)];
    try {
      render(await CoursesPage({ searchParams: Promise.resolve({ weekday: "4" }) }));
    } finally {
      DATASET.courses = original;
    }
    expect(screen.queryByText(/-\d+ seats left/)).toBeNull();
    const card = (name: string) => screen.getByRole("heading", { level: 2, name }).closest("li") as HTMLElement;
    for (const name of ["Over by two", "Over by one"]) {
      expect(within(card(name)).getByText("Full")).toBeTruthy();
      expect(within(card(name)).queryByRole("link", { name: "Sign up" })).toBeNull();
    }
    expect(within(card("Two left")).getByText("2 seats left")).toBeTruthy();
    expect(within(card("Two left")).getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("/signup?slot=T3-1");
  });

  it("opens the sign-up form for a slot, and says so for an unknown one", async () => {
    useLocale("zh");
    const { unmount } = render(await SignupPage({ searchParams: Promise.resolve({ slot: "C001-1" }) }));
    expect(screen.getByLabelText("孩子姓名")).toBeTruthy();
    unmount();
    render(await SignupPage({ searchParams: Promise.resolve({ slot: "nope" }) }));
    expect(screen.getByText("没有这个时段。")).toBeTruthy();
  });

  it("shows my sign-ups (none yet)", async () => {
    useLocale("en");
    render(await MinePage());
    expect(screen.getByRole("heading", { name: "My sign-ups" })).toBeTruthy();
    expect(screen.getByText("No sign-ups yet.")).toBeTruthy();
  });
});
