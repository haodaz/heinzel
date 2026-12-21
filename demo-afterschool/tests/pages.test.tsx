import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CoursesPage from "@/app/courses/page";
import MinePage from "@/app/mine/page";
import HomePage from "@/app/page";
import SignupPage from "@/app/signup/page";
import { useLocale } from "./helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

describe("pages", () => {
  it("shows the overview in Chinese when no language is saved", async () => {
    useLocale();
    render(await HomePage());
    expect(screen.getByRole("heading", { name: "概览" })).toBeTruthy();
    expect(screen.getByText("课程", { selector: ".kpi-label" }).previousElementSibling?.textContent).toBe("40");
  });

  it("lists the courses of a school with their slots and sign-up links", async () => {
    useLocale("en");
    render(await CoursesPage({ searchParams: Promise.resolve({ school: "J02" }) }));
    expect(screen.getByText("5 courses")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(5);
    expect(screen.getAllByRole("link", { name: "Sign up" })[0].getAttribute("href")).toMatch(/^\/signup\?slot=C\d{3}-\d$/);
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
