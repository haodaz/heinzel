import { describe, expect, it } from "vitest";
import { guessProjectFromText, loadProjects, projectFolder, routeProject } from "../src/projects.ts";
import { branchName, compareUrl, previewUrl } from "../src/tools.ts";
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
    expect(previewUrl("https://{project}-git-{branch}-haodaz.vercel.app", "notice", "heinzel/HZ-0007-fix")).toBe(
      "https://notice-git-heinzel-hz-0007-fix-haodaz.vercel.app",
    );
  });
});

describe("next step", () => {
  it("starts with triage only for new requests", () => {
    expect(nextStep(SAMPLE_REQUESTS[0], [])).toEqual({ step: "triage", agent: "triage", attempt: 1 });
    expect(nextStep({ ...SAMPLE_REQUESTS[0], status: "done" }, [])).toBeNull();
  });
});
