import { describe, expect, it } from "vitest";
import { guessProjectFromText, loadProjects, projectFolder, routeProject } from "../src/projects.ts";
import { createHash } from "node:crypto";
import { branchName, compareUrl, DEFAULT_PREVIEW_PATTERN, previewUrl, vercelSlug } from "../src/tools.ts";
import { nextStep } from "../src/night.ts";
import { SAMPLE_REQUESTS } from "../src/fixtures.ts";

describe("project routing", () => {
  it("knows each product's folder from projects.json", () => {
    expect(projectFolder("edu-dashboard")).toBe("demo-app");
    expect(projectFolder("notice")).toBe("demo-notice");
    expect(projectFolder("afterschool")).toBe("demo-afterschool");
    expect(projectFolder("heinzel")).toBe("intake");
    expect(projectFolder("other")).toBeNull();
    expect(projectFolder("nope")).toBeNull();
    expect(loadProjects().map((p) => p.id)).toEqual(["edu-dashboard", "notice", "afterschool", "heinzel", "other"]);
  });

  it("guesses from the page host, then from keywords naming one product", () => {
    expect(guessProjectFromText("页面: https://notice.aiyeban.com/parents\n看不到")).toBe("notice");
    expect(guessProjectFromText("课后服务报名页打不开")).toBe("afterschool");
    expect(guessProjectFromText("the attendance chart is wrong")).toBe("edu-dashboard");
    expect(guessProjectFromText("something is off")).toBeNull();
  });

  it("prefers triage's confirmed product, then the requester's choice, then a guess, else other", () => {
    expect(routeProject("notice", "edu-dashboard", "")).toBe("notice");
    expect(routeProject("made-up", "afterschool", "")).toBe("afterschool");
    expect(routeProject(null, null, "成绩查询有问题")).toBe("edu-dashboard");
    expect(routeProject(null, null, "hmm")).toBe("other");
  });
});

describe("branches and links", () => {
  it("names branches heinzel/<HZ number>-<slug>", () => {
    expect(branchName(7, "Fix pass rate rounding on the scores page", "bug")).toBe("heinzel/HZ-0007-fix-pass-rate-rounding-on");
    expect(branchName(12, "修正及格率", "bug")).toBe("heinzel/HZ-0012-bug");
  });

  it("builds the compare and preview URLs", () => {
    expect(compareUrl("haodaz/heinzel", "heinzel/HZ-0007-fix")).toBe("https://github.com/haodaz/heinzel/compare/main...heinzel/HZ-0007-fix");
    expect(previewUrl(DEFAULT_PREVIEW_PATTERN, "heinzel-notice", "heinzel/HZ-0007-fix", "elodie1")).toBe(
      "https://heinzel-notice-git-heinzel-hz-0007-fix-elodie1.vercel.app",
    );
    expect(previewUrl(DEFAULT_PREVIEW_PATTERN, null, "heinzel/HZ-0007-fix", "elodie1")).toBeNull();
  });

  it("slugs branches like Vercel: lower case, odd characters to one dash", () => {
    expect(vercelSlug("heinzel/HZ-0007__Fix..It")).toBe("heinzel-hz-0007-fix-it");
  });

  it("shortens a host label over 63 characters the way Vercel does", () => {
    const branch = "heinzel/HZ-0042-fix-the-sign-up-form-on-wednesday-slots";
    const url = previewUrl(DEFAULT_PREVIEW_PATTERN, "heinzel-afterschool", branch, "elodie1") as string;
    const label = new URL(url).host.replace(/\.vercel\.app$/, "");
    const hash = createHash("sha256").update(`git-${branch}heinzel-afterschool`).digest("hex").slice(0, 6);
    const full = `heinzel-afterschool-git-${vercelSlug(branch)}-elodie1`;
    expect(label.length).toBeLessThanOrEqual(63);
    expect(label).toBe(`${full.slice(0, 61 - `${hash}-elodie1`.length)}-${hash}-elodie1`);
  });
});

describe("next step", () => {
  it("starts with triage only for new requests", () => {
    expect(nextStep(SAMPLE_REQUESTS[0], [])).toEqual({ step: "triage", agent: "triage", attempt: 1 });
    expect(nextStep({ ...SAMPLE_REQUESTS[0], status: "done" }, [])).toBeNull();
  });
});
