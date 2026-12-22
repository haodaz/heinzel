// @vitest-environment node
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { deskSystemPrompt } from "@/lib/desk/prompt";
import { rulesTurn, type ChatMessage, type DeskContext } from "@/lib/desk/rules";
import { DESK_INTENTS } from "@/lib/desk/ticket";
import { INTENT_QUESTION, intentReply, parseOwnerIntent, sectionsFor } from "@/lib/ownerIntent";
import { loadOwnerIntent, ownerIntentPath, resetOwnerIntentCache } from "@/lib/ownerIntent.server";

afterEach(() => resetOwnerIntentCache());

const real = () => {
  const note = loadOwnerIntent();
  if (!note) throw new Error("content/owner-intent.md should load");
  return note;
};

describe("loading 好大壮's intent note", () => {
  it("reads content/owner-intent.md from the intake folder, with its sections per product and its mtime", () => {
    expect(ownerIntentPath()).toMatch(/content[/\\]owner-intent\.md$/);
    const note = real();
    expect(note.title).toMatch(/好大壮's product intent/);
    expect(note.sections.map((s) => s.projectId)).toEqual(["heinzel", "edu-dashboard", "notice", "afterschool"]);
    const notice = note.sections.find((s) => s.projectId === "notice");
    // wrapped lines are joined into their point
    expect(notice?.points.some((p) => p.includes("read rate per class = parents who read ÷ parents in the class, never above 100%"))).toBe(true);
    expect(note.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(note.text).toContain("## 云溪课后伙伴");
  });

  it("caches the note per process and answers null for a missing or empty file", () => {
    const dir = mkdtempSync(join(tmpdir(), "intent-"));
    const file = join(dir, "owner-intent.md");
    expect(loadOwnerIntent(file)).toBeNull();
    resetOwnerIntentCache();
    writeFileSync(file, "# Title\n\n## Heinzel\n- one\n");
    expect(loadOwnerIntent(file)?.sections[0].points).toEqual(["one"]);
    writeFileSync(file, "# Title\n\n## Heinzel\n- changed\n");
    expect(loadOwnerIntent(file)?.sections[0].points).toEqual(["one"]);
    resetOwnerIntentCache();
    writeFileSync(file, "   \n");
    expect(loadOwnerIntent(file)).toBeNull();
  });

  it("picks the workshop's section and the product's section", () => {
    const note = parseOwnerIntent("## Heinzel 夜班工坊\n- a\n## 云溪家校信使 · Yunxi Parent Messenger\n- b\n## 云溪课后伙伴 · Yunxi After-school Buddy\n- c\n");
    expect(sectionsFor(note, "notice").map((s) => s.points[0])).toEqual(["a", "b"]);
    expect(sectionsFor(note, null).map((s) => s.points[0])).toEqual(["a"]);
  });
});

describe("the Requirements elf answers from the note", () => {
  const ctx = (locale: "zh" | "en", over: Partial<DeskContext> = {}): DeskContext => ({ locale, source: null, attachments: [], ownerIntent: real(), ...over });
  const user = (...texts: string[]): ChatMessage[] => texts.map((content) => ({ role: "user", content }));

  it("puts the note and the rules for using it into the system prompt (Claude and Qwen read the same prompt)", () => {
    const prompt = deskSystemPrompt(ctx("en"), user("Why is it designed this way?"));
    expect(prompt).toContain("<owner_intent>");
    expect(prompt).toContain(real().text);
    expect(prompt).toContain("Hao Dazhuang decided earlier that");
    expect(prompt).toContain("好大壮之前定过");
    expect(prompt).toMatch(/Never invent intent/);
    expect(prompt).toMatch(/suggestion ticket for 好大壮/);
    expect(prompt).toContain('"intent"|"chat"');
    expect(DESK_INTENTS).toContain("intent");
    const without = deskSystemPrompt(ctx("en", { ownerIntent: null }), user("why?"));
    expect(without).not.toContain("<owner_intent>");
    expect(without).toMatch(/never guess her reasons/);
  });

  it("the rules answer a why question from the note, as 好大壮's intent, with no ticket", () => {
    const zh = rulesTurn(user("为什么这样设计？家校信使的已读率为什么不会超过100%"), ctx("zh", { project: "notice" }));
    expect(zh).toMatchObject({ intent: "intent", ticket: null });
    expect(zh.reply).toMatch(/^好大壮之前定过/);
    expect(zh.reply).toContain("100%");
    const en = rulesTurn(user("Is it planned to add waiting lists for full courses?"), ctx("en", { project: "afterschool" }));
    expect(en).toMatchObject({ intent: "intent", ticket: null });
    expect(en.reply).toMatch(/^Hao Dazhuang decided earlier that/);
    expect(en.reply).toContain("waiting lists");
  });

  it("never invents intent the note does not have", () => {
    const reply = intentReply(parseOwnerIntent("## Heinzel\n- Release rule: small fixes go live.\n"), "Why is the logo purple?", null, "en");
    expect(reply).toMatch(/don't cover that, and I won't guess/);
  });

  it("keeps bug reports that say why out of the intent path", () => {
    expect(INTENT_QUESTION.test("为什么点了已读按钮没反应")).toBe(false);
    expect(INTENT_QUESTION.test("Why doesn't the page load?")).toBe(false);
    expect(INTENT_QUESTION.test("为什么这样设计？")).toBe(true);
    expect(INTENT_QUESTION.test("Why is it designed this way?")).toBe(true);
    expect(rulesTurn(user("为什么点了已读按钮没反应"), ctx("zh")).intent).toBe("request");
  });
});
