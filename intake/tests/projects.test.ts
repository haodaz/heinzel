// @vitest-environment node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseFeedbackSource } from "@/lib/feedbackSource";
import { guessProject } from "@/lib/projectGuess";
import {
  FEEDBACK_HOSTS,
  PROJECTS,
  PROJECT_IDS,
  PRODUCTS,
  feedbackLinkFor,
  isProjectId,
  projectById,
  projectForUrl,
} from "@/lib/projects";
import { projectNote, projectOf, textWithoutNotes } from "@/lib/requestProject";

const repoRoot = resolve(process.cwd(), "..");

describe("project registry", () => {
  it("lists the three Yunxi products, the workshop itself and 'other', each complete in both languages", () => {
    expect(PROJECTS.map((p) => p.id)).toEqual(["edu-dashboard", "notice", "afterschool", "heinzel", "other"]);
    expect(PROJECT_IDS).toEqual(PROJECTS.map((p) => p.id));
    for (const project of PROJECTS) {
      for (const text of [project.name, project.short, project.description]) {
        expect(text.zh, project.id).toBeTruthy();
        expect(text.en, project.id).toBeTruthy();
      }
      expect(project.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(project.id).toMatch(/^[a-z0-9-]{1,40}$/);
    }
    for (const product of PRODUCTS) {
      expect(product.url).toMatch(/^https:\/\/[a-z.]+$/);
      expect(product.folder).toMatch(/^[a-z-]+\/$/);
      expect(product.keywords.length).toBeGreaterThan(3);
    }
    expect(projectById("notice").folder).toBe("demo-notice/");
    expect(projectById("edu-dashboard").url).toBe("https://demo.aiyeban.com");
    expect(isProjectId("notice")).toBe(true);
    expect(isProjectId("toString")).toBe(false);
  });

  it("points at folders that exist, except the two apps being built next", () => {
    expect(existsSync(resolve(repoRoot, "demo-app"))).toBe(true);
    expect(existsSync(resolve(repoRoot, "intake"))).toBe(true);
  });

  it("is exported for the night crew as projects.json at the repository root", () => {
    const json = `${JSON.stringify({ projects: PROJECTS }, null, 2)}\n`;
    const file = resolve(repoRoot, "projects.json");
    if (process.env.UPDATE_PROJECTS_JSON === "1") writeFileSync(file, json);
    expect(readFileSync(file, "utf8"), "projects.json is stale: run UPDATE_PROJECTS_JSON=1 npm test").toBe(json);
  });

  it("accepts feedback links from every product page, and builds them the same way", () => {
    expect(FEEDBACK_HOSTS).toEqual(["demo.aiyeban.com", "notice.aiyeban.com", "afterschool.aiyeban.com"]);
    expect(parseFeedbackSource("https://notice.aiyeban.com/sent?id=3")).toBe("https://notice.aiyeban.com/sent?id=3");
    expect(parseFeedbackSource("https://afterschool.aiyeban.com/")).toBe("https://afterschool.aiyeban.com/");
    expect(parseFeedbackSource("https://www.aiyeban.com/inbox")).toBeNull();
    expect(parseFeedbackSource("https://notice.aiyeban.com.evil.example/")).toBeNull();
    expect(feedbackLinkFor("https://notice.aiyeban.com/sent?id=3")).toBe(
      "https://www.aiyeban.com/inbox?from=https%3A%2F%2Fnotice.aiyeban.com%2Fsent%3Fid%3D3",
    );
    expect(projectForUrl("https://notice.aiyeban.com/x")).toBe("notice");
    expect(projectForUrl("not a url")).toBeNull();
  });
});

describe("the receptionist's product guess", () => {
  it("decides by the page's host, from the prefilled page line or the ?from= page", () => {
    expect(guessProject("页面: https://notice.aiyeban.com/list\n\n这里成绩不对")).toEqual({
      project: "notice",
      confident: true,
      reason: "page",
      candidates: ["notice"],
    });
    expect(guessProject("Page: https://demo.aiyeban.com/query?school=3\n\nThe export does nothing").project).toBe(
      "edu-dashboard",
    );
    expect(guessProject("报名按钮没反应", "https://afterschool.aiyeban.com/").project).toBe("afterschool");
  });

  it.each([
    ["家长说没收到通知，已读状态也不对", "notice"],
    ["Parents never see the announcement", "notice"],
    ["看板上三年级的平均分好像算错了", "edu-dashboard"],
    ["The attendance chart on the dashboard is empty", "edu-dashboard"],
    ["兴趣班报名满了还能报", "afterschool"],
    ["Sign-up for the after-school club fails", "afterschool"],
    ["工坊里的回执图片保存不了", "heinzel"],
  ] as const)("guesses %j as %s, confidently", (text, project) => {
    const guess = guessProject(text);
    expect(guess.project).toBe(project);
    expect(guess.confident).toBe(true);
    expect(guess.reason).toBe("keywords");
  });

  it.each([
    ["学情雷达打不开", "edu-dashboard"],
    ["教育数据看板打不开", "edu-dashboard"],
    ["The Learning Radar is slow", "edu-dashboard"],
    ["家校信使发不出去", "notice"],
    ["Parent Messenger is down", "notice"],
    ["课后伙伴的页面很慢", "afterschool"],
    ["The After-school Buddy page is slow", "afterschool"],
  ] as const)("knows the renamed products by old and new names: %j → %s", (text, project) => {
    expect(guessProject(text).project).toBe(project);
  });

  it("asks when the text points at more than one product", () => {
    const guess = guessProject("课后服务报名的通知家长没收到");
    expect(guess).toMatchObject({ project: null, confident: false, reason: "ambiguous" });
    expect(guess.candidates.sort()).toEqual(["afterschool", "notice"]);
  });

  it("asks when nothing points at a product, and matches latin words whole", () => {
    expect(guessProject("按钮颜色太暗了")).toMatchObject({ project: null, confident: false, reason: "none" });
    expect(guessProject("Something noticeable is wrong").reason).toBe("none");
    expect(guessProject("页面: https://evil.example/\n\nhello").reason).toBe("none");
  });
});

describe("the product note before migration 0003", () => {
  it("is written at the end of the text and read back, and hidden when the text is shown", () => {
    const text = `Fix it${projectNote("notice", "guessed")}`;
    expect(projectOf({ text })).toBe("notice");
    expect(textWithoutNotes(text)).toBe("Fix it");
    expect(projectOf({ text: "Fix it", projectId: "afterschool" })).toBe("afterschool");
    expect(projectOf({ text: "Fix it" })).toBeNull();
    expect(projectOf({ text: "x", projectId: "nonsense" })).toBeNull();
  });
});

describe("migration 0004 (messages, two statuses, login and display name)", () => {
  const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/0004_owner_messages.sql"), "utf8");

  it("adds the kind column and the fixing and checking statuses, in one transaction", () => {
    expect(sql).toContain("add column kind text not null default 'request' check (kind in ('request', 'message'))");
    expect(sql).toContain("'fixing'");
    expect(sql).toContain("'checking'");
    expect(sql).toMatch(/begin;[\s\S]*commit;\s*$/);
  });

  it("adds login and display name, backfilled from the name, with logins unique ignoring case", () => {
    expect(sql).toContain("add column login text");
    expect(sql).toContain("add column display_name text");
    expect(sql).toContain("update public.users set login = lower(name), display_name = name where login is null");
    expect(sql).toContain("create unique index users_login_lower_idx on public.users (lower(login))");
    // the backfill comes before the columns become required
    expect(sql.indexOf("update public.users")).toBeLessThan(sql.indexOf("alter column login set not null"));
  });
});

describe("the pending migration", () => {
  const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/0003_accounts_and_threads.sql"), "utf8");

  it("adds the product columns next to users and request threads, in one transaction", () => {
    expect(sql).toMatch(/add column project_id text check \(project_id is null or project_id ~ '\^\[a-z0-9-\]\{1,40\}\$'\)/);
    expect(sql).toContain("add column project_source text check (project_source is null or project_source in ('guessed', 'picked'))");
    expect(sql).toContain("create table public.users");
    expect(sql).toContain("create table public.request_messages");
    expect(sql).toContain("add column user_id");
    expect(sql.trim().startsWith("--")).toBe(true);
    expect(sql).toMatch(/begin;[\s\S]*commit;\s*$/);
  });
});
