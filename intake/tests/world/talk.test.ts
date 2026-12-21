import { describe, expect, it } from "vitest";
import { dictionary, type MessageKey } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import { cardsByStation } from "@/lib/office/stations";
import type { IntakeRequest, RequestStatus } from "@/lib/types";
import { NPCS, buildTalk, talkFor, targetFor, type NpcId, type TalkContext } from "@/lib/world/talk";

function request(requestNumber: number, status: RequestStatus, text = "text"): IntakeRequest {
  return {
    id: `r${requestNumber}`,
    requestNumber,
    createdAt: "2026-12-20T10:00:00Z",
    updatedAt: "2026-12-20T10:00:00Z",
    sender: "Ada",
    text,
    language: "zh",
    status,
    attachments: [],
  };
}

const all = [
  request(1, "new", "导出按钮点了没反应，控制台报错"),
  request(2, "in_progress", "想看三年级数学平均分的趋势"),
  request(3, "needs_you", "首页的颜色太暗了"),
  request(4, "done", "帮我写一份使用说明"),
];

function ctx(locale: Locale, extra: Partial<TalkContext> = {}): TalkContext {
  return {
    locale,
    t: (key: MessageKey) => dictionary[locale][key],
    stacks: cardsByStation(all),
    all,
    mine: [all[3], all[0]],
    name: "Ada",
    creatorAwake: false,
    ...extra,
  };
}

describe("NPC conversations", () => {
  it("opens the right NPC for each thing in the room", () => {
    expect(talkFor({ kind: "crew", role: "triage" })).toEqual({ npc: "reception", node: "root" });
    expect(talkFor({ kind: "spot", id: "TRIAGE" })).toEqual({ npc: "reception", node: "root" });
    expect(talkFor({ kind: "spot", id: "ANALYST" })).toEqual({ npc: "analyst", node: "root" });
    expect(talkFor({ kind: "spot", id: "CREATOR_BED" })).toEqual({ npc: "creator", node: "bed" });
    expect(targetFor("analyst")).toEqual({ kind: "crew", role: "analyst" });
    expect(targetFor("reception")).toEqual({ kind: "crew", role: "triage" });
    expect(targetFor("creator")).toEqual({ kind: "spot", id: "CREATOR_DESK" });
  });

  it("speaks every topic of every NPC in both languages, with no placeholder left and a way out", () => {
    for (const locale of ["zh", "en"] as const) {
      for (const [id, npc] of Object.entries(NPCS) as [NpcId, (typeof NPCS)[NpcId]][]) {
        for (const node of Object.keys(npc.nodes)) {
          for (const variant of [
            ctx(locale),
            ctx(locale, { name: null, mine: [], creatorAwake: true }),
          ]) {
            const talk = buildTalk({ npc: id, node }, variant);
            expect(talk.lines.length, `${id}.${node}`).toBeGreaterThan(0);
            for (const line of [...talk.lines, ...talk.choices.map((c) => c.label)]) {
              expect(line, `${id}.${node}`).toBeTruthy();
              expect(line, `${id}.${node}: ${line}`).not.toMatch(/\{\w+\}/);
            }
            expect(talk.choices.length, `${id}.${node}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("talks in the dialogue box with six choices; only 我要提需求 hands over to the 需求精灵's desk", () => {
    const first = buildTalk({ npc: "reception", node: "root" }, ctx("zh", { name: null }));
    expect(first.lines[0]).toBe("我是前台精灵：迎接大家、回答工坊的问题、给好大壮捎留言、帮你看进度；有新需求，我交给需求精灵。");
    expect(first.lines.join("")).not.toMatch(/我问清楚|写成需求单/);
    expect(first.lines[1]).toContain("给好大壮留言");
    expect(first.choices).toEqual([
      { label: "你们是谁？", action: { kind: "node", node: "who" } },
      { label: "你们能做什么？", action: { kind: "node", node: "what" } },
      { label: "我的需求进度", action: { kind: "mine" } },
      { label: "给好大壮留言", action: { kind: "message" } },
      { label: "我要提需求 / I have a request", action: { kind: "node", node: "handoff" } },
      { label: "再见", action: { kind: "leave" } },
    ]);
    const handoff = buildTalk({ npc: "reception", node: "handoff" }, ctx("zh"));
    expect(handoff.lines).toEqual(["我请需求精灵来帮你把需求理清楚，稍等～"]);
    expect(handoff.choices[0].action).toEqual({ kind: "desk" });
    // no other topic of hers goes to the desk
    for (const node of ["root", "who", "what", "message", "messageSent", "progress"]) {
      const talk = buildTalk({ npc: "reception", node }, ctx("zh"));
      expect(talk.choices.map((c) => c.action.kind), node).not.toContain("desk");
    }
    const back = buildTalk({ npc: "reception", node: "root" }, ctx("en"));
    expect(back.lines[1]).toMatch(/^Ada, Welcome to the night workshop/);
    expect(back.choices.map((c) => c.label)).toContain("Who are you?");
    // the furniture tour names each prop's one job; the bell is gone and the mail slot is a shortcut to her
    const tour = buildTalk({ npc: "reception", node: "what" }, ctx("zh")).lines.join("");
    expect(tour).not.toContain("铃");
    expect(tour).toContain("意见箱只收对 Heinzel 本身的意见");
    // she greets, answers, takes messages and shows progress; the 需求精灵 asks the questions and writes the ticket
    expect(tour).toContain("有新需求，我就交给需求精灵");
    expect(tour).not.toMatch(/我在前台把你的事问清楚|写成需求单/);
    expect(buildTalk({ npc: "reception", node: "what" }, ctx("en")).lines.join(" ")).toContain("Requirements elf");
  });

  it("has every other elf say its job and what it is doing now, and point to the reception elf for new things", () => {
    for (const npc of ["fixer", "checker", "analyst", "reporter"] as const) {
      const talk = buildTalk({ npc, node: "root" }, ctx("zh"));
      expect(talk.lines).toHaveLength(3);
      expect(talk.lines[2]).toContain("前台精灵");
      expect(talk.choices.map((c) => c.action)).toContainEqual({ kind: "desk" });
    }
  });

  it("tells the Heinzel legend and introduces the crew", () => {
    expect(buildTalk({ npc: "reception", node: "who" }, ctx("zh")).lines.join("")).toContain("好大壮");
    expect(buildTalk({ npc: "reception", node: "what" }, ctx("en")).lines.join(" ")).toContain("SonarQube");
  });

  it("opens every elf's conversation with its one-line job", () => {
    expect(buildTalk({ npc: "fixer", node: "root" }, ctx("zh")).lines[0]).toBe("我是修理精灵：改代码：修 bug、做小改动，开分支出预览。");
    expect(buildTalk({ npc: "checker", node: "root" }, ctx("zh")).lines[0]).toContain("每个改动都过一遍测试、SonarQube 和 Tirion 审查");
    expect(buildTalk({ npc: "analyst", node: "root" }, ctx("zh")).lines[0]).toContain("把所有人的反馈汇总成主题和建议");
    expect(buildTalk({ npc: "reporter", node: "root" }, ctx("en")).lines[0]).toContain("writes the morning report every day");
  });

  it("explains the release rule: small fixes go live after the checks, bigger changes wait for 好大壮", () => {
    const lines = [
      ...buildTalk({ npc: "fixer", node: "how" }, ctx("zh")).lines,
      ...buildTalk({ npc: "reception", node: "what" }, ctx("zh")).lines,
    ].join("");
    expect(lines).toContain("小修小补过了全部检查就直接上线");
    expect(lines).toContain("等好大壮点头");
    for (const locale of ["zh", "en"] as const) {
      for (const [id, npc] of Object.entries(NPCS) as [NpcId, (typeof NPCS)[NpcId]][]) {
        for (const node of Object.keys(npc.nodes)) {
          const text = buildTalk({ npc: id, node }, ctx(locale)).lines.join(" ");
          expect(text, `${id}.${node}`).not.toMatch(/什么都不(会)?上线|Nothing goes live/);
        }
      }
    }
  });

  it("meets 好大壮 as a visitor: asleep she mumbles in bed, awake she works and does not chat; both offer a message", () => {
    const bed = buildTalk({ npc: "creator", node: "bed" }, ctx("zh"));
    expect(bed.lines[1]).toBe("好大壮在睡觉。有事可以到前台给她留言，她醒来会看到。");
    expect(bed.choices.map((c) => c.label)).toEqual(["给她留言", "好的"]);
    expect(bed.choices[0].action).toEqual({ kind: "desk", topic: "message" });
    const desk = buildTalk({ npc: "creator", node: "root" }, ctx("zh", { creatorAwake: true }));
    expect(desk.lines).toEqual(["好大壮正在埋头干活，有事请到前台留言。"]);
    expect(desk.choices[0]).toEqual({ label: "留言", action: { kind: "desk", topic: "message" } });
    // no queue of what waits for her, in any of her topics
    for (const node of Object.keys(NPCS.creator.nodes)) {
      expect(buildTalk({ npc: "creator", node }, ctx("zh")).lines.join(""), node).not.toContain("HZ-0003");
    }
  });

  it("lets the creatures say one line each and the closed doors answer a knock", () => {
    for (const id of ["dragon", "fox", "owl", "rabbit"] as const) {
      expect(talkFor({ kind: "creature", id })).toEqual({ npc: id, node: "root" });
      expect(buildTalk({ npc: id, node: "root" }, ctx("zh")).lines).toHaveLength(1);
      expect(buildTalk({ npc: id, node: "root" }, ctx("en")).lines[0]).toMatch(/[a-z]/);
    }
    expect(talkFor({ kind: "spot", id: "PRESS_DOOR" })).toEqual({ npc: "door", node: "press" });
    expect(buildTalk({ npc: "door", node: "archive" }, ctx("zh")).lines[0]).toContain("咚咚");
  });

  it("reads the visitor's own requests and their status", () => {
    expect(buildTalk({ npc: "fixer", node: "progress" }, ctx("zh")).lines[0]).toBe("Ada，你名下有 2 件：HZ-0004 已完成、HZ-0001 新。");
    // her own request waiting for the Product Creator reads "等好大壮决定"
    expect(buildTalk({ npc: "fixer", node: "progress" }, ctx("zh", { mine: [all[2]] })).lines[0]).toBe("Ada，你名下有 1 件：HZ-0003 等好大壮决定。");
    expect(buildTalk({ npc: "fixer", node: "progress" }, ctx("en", { name: null })).lines[0]).toContain("sign in");
    expect(buildTalk({ npc: "fixer", node: "progress" }, ctx("zh")).choices[0]).toEqual({ label: "打开我的需求", action: { kind: "mine" } });
  });

  it("answers with live work: the fixer's bench, the analyst's themes, the sleepy Product Creator", () => {
    expect(buildTalk({ npc: "fixer", node: "working" }, ctx("en")).lines[0]).toContain("HZ-0002");
    expect(buildTalk({ npc: "analyst", node: "themes" }, ctx("zh")).lines[0]).toContain("故障 1");
    const bed = buildTalk({ npc: "creator", node: "bed" }, ctx("zh"));
    expect(bed.lines[0]).toContain("再睡五分钟");
    expect(bed.heading).toBe("产品主创的卧室");
  });

  it("names the product in crew lines (修理精灵：正在修 家校信使 · HZ-0009)", () => {
    const withProject = [{ ...request(9, "in_progress"), projectId: "notice" }];
    const talk = buildTalk({ npc: "fixer", node: "root" }, ctx("zh", { stacks: cardsByStation(withProject) }));
    expect(talk.lines[1]).toContain("家校信使 · HZ-0009");
    const en = buildTalk({ npc: "fixer", node: "working" }, ctx("en", { stacks: cardsByStation(withProject) }));
    expect(en.lines[0]).toContain("Messenger · HZ-0009");
  });

  it("falls back to the opening for an unknown topic", () => {
    expect(buildTalk({ npc: "checker", node: "nope" }, ctx("en")).node).toBe("root");
  });
});
