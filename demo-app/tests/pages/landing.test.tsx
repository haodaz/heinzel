import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LandingPage from "@/app/page";
import { useLocale } from "../helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

describe("landing page", () => {
  it("introduces the product in Chinese by default", async () => {
    useLocale();
    render(await LandingPage());
    expect(screen.getByRole("heading", { level: 1, name: "云溪学情雷达" })).toBeTruthy();
    expect(screen.getByText("问一句，就有答案。")).toBeTruthy();
    expect(screen.getByText("给区教研员、校长和教育局数据科使用。")).toBeTruthy();
    expect(screen.getByText(/^演示版：规则生成/)).toBeTruthy();
  });

  it("has three feature cards that lead into the app", async () => {
    useLocale();
    render(await LandingPage());
    const features = screen.getByRole("heading", { name: "雷达能做什么" }).parentElement;
    const cards = within(features ?? document.body).getAllByRole("listitem");
    expect(cards).toHaveLength(3);
    expect(within(features ?? document.body).getByRole("link", { name: "问数据" }).getAttribute("href")).toBe("/ask");
    expect(within(features ?? document.body).getByRole("link", { name: "全区驾驶舱" }).getAttribute("href")).toBe("/overview");
  });

  it("offers a try-it path, example questions and the feedback link", async () => {
    useLocale();
    render(await LandingPage());
    const tryLinks = screen.getAllByRole("link", { name: "试一试：问数据" });
    expect(tryLinks[0]?.getAttribute("href")).toBe(`/ask?q=${encodeURIComponent("哪所学校数学进步最大？")}`);
    expect(screen.getByRole("search", { name: "向全区考试数据提一个问题" }).getAttribute("action")).toBe("/ask");
    expect(screen.getByRole("link", { name: "三年级英语及格率" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "发现问题？去提需求" }).getAttribute("href")).toBe("https://www.aiyeban.com/inbox");
    expect(screen.getByRole("heading", { name: "在这里你可以测试" })).toBeTruthy();
  });

  it("speaks English when chosen", async () => {
    useLocale("en");
    render(await LandingPage());
    expect(screen.getByRole("heading", { level: 1, name: "Yunxi Learning Radar" })).toBeTruthy();
    expect(screen.getByText("Ask a question. See the answer.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Grade 3 English pass rate" })).toBeTruthy();
  });
});
