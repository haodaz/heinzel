import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { composeBrief, ruleBriefFields } from "../src/brief.ts";
import { briefAppendix, intentSectionsFor, OWNER_INTENT_FILE, readOwnerIntent } from "../src/intent.ts";
import { productRef } from "../src/projects.ts";

const NOTE = [
  "# 好大壮's product intent",
  "Intro line.",
  "",
  "## Heinzel 夜班工坊 (the workshop itself)",
  "- Release rule: small fixes go live; taste waits for her.",
  "",
  "## 云溪家校信使 · Yunxi Parent Messenger (notice.aiyeban.com)",
  "- Decided: read rate per class = parents who read ÷ parents in the class, never above 100%.",
  "",
  "## 云溪课后伙伴 · Yunxi After-school Buddy (afterschool.aiyeban.com)",
  "- Parents sign their children up for after-school courses (Monday to Friday).",
].join("\n");

const WORDS = "已读率怎么会超过 100%？\n三班显示 130%";

describe("the owner's intent in the fixer's brief", () => {
  it("reads the note from the checkout at run time, null when it is missing", () => {
    const repo = mkdtempSync(join(tmpdir(), "heinzel-intent-"));
    expect(readOwnerIntent(repo)).toBeNull();
    mkdirSync(join(repo, "intake", "content"), { recursive: true });
    writeFileSync(join(repo, OWNER_INTENT_FILE), NOTE);
    expect(readOwnerIntent(repo)).toBe(NOTE);
    writeFileSync(join(repo, OWNER_INTENT_FILE), `${NOTE}\n- Later edit.`);
    expect(readOwnerIntent(repo)).toContain("Later edit.");
  });

  it("picks the workshop's section and the product's section only", () => {
    const parts = intentSectionsFor(NOTE, productRef("notice"));
    expect(parts).toHaveLength(2);
    expect(parts[0]).toMatch(/^### Heinzel 夜班工坊/);
    expect(parts[1]).toMatch(/^### 云溪家校信使 · Yunxi Parent Messenger/);
    expect(parts.join("\n")).toContain("never above 100%");
    expect(parts.join("\n")).not.toContain("After-school Buddy");
    expect(intentSectionsFor(NOTE, productRef("heinzel"))).toHaveLength(1);
  });

  it("the brief carries the owner's intent and the requester's words verbatim", () => {
    const product = { ...productRef("notice"), folder: "demo-notice" };
    const ctx = { hz: "HZ-0011", kind: "bug", product, sender: "李老师", text: `页面: https://notice.aiyeban.com/receipts\n${WORDS}` };
    const brief = composeBrief(ruleBriefFields(ctx), ctx, NOTE);
    const intentAt = brief.indexOf("Owner's intent (follow it):");
    const wordsAt = brief.indexOf("Requester's words (李老师, verbatim):");
    expect(intentAt).toBeGreaterThan(brief.indexOf("Done when:"));
    expect(wordsAt).toBeGreaterThan(intentAt);
    expect(brief.slice(intentAt, wordsAt)).toContain("Release rule: small fixes go live");
    expect(brief.slice(intentAt, wordsAt)).toContain("never above 100%");
    expect(brief.slice(wordsAt)).toContain("> 已读率怎么会超过 100%？\n> 三班显示 130%");
  });

  it("says so when the note is not available, and still quotes the requester", () => {
    const text = briefAppendix(null, productRef("afterschool"), "陈老师", "星期筛选里没有周五");
    expect(text).toContain("(The owner's intent note is not available; follow the brief.)");
    expect(text).toContain("> 星期筛选里没有周五");
  });

  it("the dispatcher reads the real note from this checkout by default", () => {
    const note = readOwnerIntent();
    expect(note).toContain("## Heinzel");
    const parts = intentSectionsFor(note as string, productRef("afterschool"));
    expect(parts.map((p) => p.split("\n")[0])).toEqual(["### Heinzel 夜班工坊 (the workshop itself)", "### 云溪课后伙伴 · Yunxi After-school Buddy (afterschool.aiyeban.com)"]);
  });
});
