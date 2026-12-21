import { describe, expect, it } from "vitest";
import { dictionary, type MessageKey } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import { cardsByStation } from "@/lib/office/stations";
import type { IntakeRequest, RequestStatus } from "@/lib/types";
import { NPCS, buildTalk, talkFor, targetFor, type NpcId, type TalkContext } from "@/lib/world/talk";
import type { RequestKind } from "@/lib/world/triage";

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
    last: null,
    ...extra,
  };
}

describe("NPC conversations", () => {
  it("opens the right NPC for each thing in the room", () => {
    expect(talkFor({ kind: "crew", role: "triage" })).toEqual({ npc: "reception", node: "root" });
    expect(talkFor({ kind: "spot", id: "TRIAGE" })).toEqual({ npc: "reception", node: "root" });
    expect(talkFor({ kind: "spot", id: "ANALYST" })).toEqual({ npc: "analyst", node: "root" });
    expect(talkFor({ kind: "spot", id: "INBOX" })).toEqual({ npc: "mailslot", node: "root" });
    expect(talkFor({ kind: "spot", id: "CREATOR_BED" })).toEqual({ npc: "creator", node: "bed" });
    expect(targetFor("analyst")).toEqual({ kind: "crew", role: "analyst" });
    expect(targetFor("reception")).toEqual({ kind: "crew", role: "triage" });
    expect(targetFor("creator")).toEqual({ kind: "spot", id: "CREATOR_DESK" });
  });

  it("speaks every topic of every NPC in both languages, with no placeholder left and a way out", () => {
    const kinds: RequestKind[] = ["bug", "taste", "data", "document", "question", "vague"];
    for (const locale of ["zh", "en"] as const) {
      for (const [id, npc] of Object.entries(NPCS) as [NpcId, (typeof NPCS)[NpcId]][]) {
        for (const node of Object.keys(npc.nodes)) {
          for (const variant of [
            ctx(locale),
            ctx(locale, { name: null, mine: [], creatorAwake: true }),
            ctx(locale, { name: null, mine: [], logins: true }),
            ...kinds.map((kind) => ctx(locale, { last: { request: all[0], kind } })),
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

  it("checks in a first-time visitor and greets a returning one by name, after saying what she does", () => {
    const first = buildTalk({ npc: "reception", node: "root" }, ctx("zh", { name: null }));
    expect(first.lines[0]).toBe("我是前台精灵：接待你、登记需求、看懂是哪类问题，再带你去找对的人。");
    expect(first.lines[1]).toContain("第一次来");
    expect(first.choices[0].action).toEqual({ kind: "register" });
    expect(first.lines[1]).not.toContain("登录名");
    const withLogin = buildTalk({ npc: "reception", node: "root" }, ctx("zh", { name: null, logins: true }));
    expect(withLogin.lines[1]).toContain("登录名");
    expect(withLogin.lines[1]).toContain("怎么称呼你");
    const back = buildTalk({ npc: "reception", node: "root" }, ctx("en"));
    expect(back.lines[0]).toBe(
      "Reception elf here. My job: welcomes you, logs your request, works out what kind it is and takes you to the right elf.",
    );
    expect(back.lines[1]).toBe("Welcome back, Ada! What can we do for you?");
    expect(back.choices[0].action).toEqual({ kind: "send" });
    expect(back.choices.map((c) => c.label)).toContain("Who are you?");
  });

  it("tells the Heinzel legend and introduces the crew", () => {
    expect(buildTalk({ npc: "reception", node: "who" }, ctx("zh")).lines.join("")).toContain("好大壮");
    expect(buildTalk({ npc: "reception", node: "what" }, ctx("en")).lines.join(" ")).toContain("SonarQube");
  });

  it("gives the receipt, reads the request and offers to walk the visitor to the right crew member", () => {
    const data = buildTalk({ npc: "reception", node: "received" }, ctx("zh", { last: { request: all[1], kind: "data" } }));
    expect(data.lines).toEqual(["收到！回执号 HZ-0002，我先替你收好。", "这像是个数据问题，去分析墙找老法师聊聊细节吧。"]);
    expect(data.choices[0]).toEqual({ label: "带我去", action: { kind: "guide", to: "analyst", node: "followup" } });
    expect(data.choices[1].action).toEqual({ kind: "receipt", requestId: "r2" });
    const vague = buildTalk({ npc: "reception", node: "received" }, ctx("en", { last: { request: all[0], kind: "vague" } }));
    expect(vague.choices[0].action).toMatchObject({ kind: "answer", requestId: "r1" });
  });

  it("asks the matching follow-up and answers it in a system card", () => {
    const analyst = buildTalk({ npc: "analyst", node: "followup" }, ctx("en", { last: { request: all[1], kind: "data" } }));
    expect(analyst.lines[1]).toBe("Which data should I look at, and what result would count as answering your question?");
    expect(analyst.choices[0].action).toEqual({ kind: "answer", requestId: "r2", question: analyst.lines[1] });
    const fixer = buildTalk({ npc: "fixer", node: "followup" }, ctx("zh", { last: { request: all[0], kind: "bug" } }));
    expect(fixer.lines[0]).toContain("HZ-0001");
    // taste questions stay at the desk: the receptionist asks for an example herself
    const taste = buildTalk({ npc: "reception", node: "received" }, ctx("zh", { last: { request: all[2], kind: "taste" } }));
    expect(taste.lines[1]).toContain("好大壮");
    expect(taste.choices[0].action).toEqual({ kind: "answer", requestId: "r3", question: "有参考的例子吗？为什么想这样改？" });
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
    expect(bed.lines[1]).toBe("好大壮在睡觉。有事可以摇前台的铃给她留言，她醒来会看到。");
    expect(bed.choices.map((c) => c.label)).toEqual(["给她留言", "好的"]);
    expect(bed.choices[0].action).toEqual({ kind: "panel", panel: "message" });
    const desk = buildTalk({ npc: "creator", node: "root" }, ctx("zh", { creatorAwake: true }));
    expect(desk.lines).toEqual(["好大壮正在埋头干活，有事请摇前台的铃留言。"]);
    expect(desk.choices[0]).toEqual({ label: "留言", action: { kind: "panel", panel: "message" } });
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
    expect(buildTalk({ npc: "fixer", node: "progress" }, ctx("en", { name: null })).lines[0]).toContain("Check in");
  });

  it("answers with live work: the fixer's bench, the analyst's themes, the sleepy Product Creator", () => {
    expect(buildTalk({ npc: "fixer", node: "working" }, ctx("en")).lines[0]).toContain("HZ-0002");
    expect(buildTalk({ npc: "analyst", node: "themes" }, ctx("zh")).lines[0]).toContain("故障 1");
    const bed = buildTalk({ npc: "creator", node: "bed" }, ctx("zh"));
    expect(bed.lines[0]).toContain("再睡五分钟");
    expect(bed.heading).toBe("产品主创的卧室");
  });

  it("asks which product it is about: says a confident guess aloud, lists the candidates when torn, else asks", () => {
    const sure = buildTalk(
      { npc: "reception", node: "project" },
      ctx("zh", { asking: { project: "notice", confident: true, reason: "page", candidates: ["notice"] } }),
    );
    expect(sure.lines).toEqual(["听起来是家校通知的问题，对吗？"]);
    expect(sure.choices[0]).toEqual({ label: "对，是家校通知", action: { kind: "project", project: "notice", source: "guessed" } });
    expect(sure.choices.map((c) => c.label)).toContain("不，是课后服务");
    expect(sure.choices.at(-1)?.action).toEqual({ kind: "project", project: "other", source: "picked" });

    const torn = buildTalk(
      { npc: "reception", node: "project" },
      ctx("en", { asking: { project: null, confident: false, reason: "ambiguous", candidates: ["afterschool", "notice"] } }),
    );
    expect(torn.lines).toEqual(["You mention After-school and Notices. Which product is it about?"]);
    expect(torn.choices.map((c) => c.label)).toEqual(["Dashboard", "Notices", "After-school", "Workshop", "Not sure"]);

    const blank = buildTalk({ npc: "reception", node: "project" }, ctx("zh"));
    expect(blank.lines).toEqual(["是哪个产品的？"]);
  });

  it("names the product in crew lines (修理精灵：正在修 家校通知 · HZ-0009)", () => {
    const withProject = [{ ...request(9, "in_progress"), projectId: "notice" }];
    const talk = buildTalk({ npc: "fixer", node: "root" }, ctx("zh", { stacks: cardsByStation(withProject) }));
    expect(talk.lines[1]).toContain("家校通知 · HZ-0009");
    const en = buildTalk({ npc: "fixer", node: "working" }, ctx("en", { stacks: cardsByStation(withProject) }));
    expect(en.lines[0]).toContain("Notices · HZ-0009");
  });

  it("falls back to the opening for an unknown topic", () => {
    expect(buildTalk({ npc: "checker", node: "nope" }, ctx("en")).node).toBe("root");
  });
});
