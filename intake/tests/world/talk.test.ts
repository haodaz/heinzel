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

  it("checks in a first-time visitor and greets a returning one by name", () => {
    const first = buildTalk({ npc: "reception", node: "root" }, ctx("zh", { name: null }));
    expect(first.lines[0]).toContain("第一次来");
    expect(first.choices[0].action).toEqual({ kind: "register" });
    expect(first.lines[0]).not.toContain("登录名");
    const withLogin = buildTalk({ npc: "reception", node: "root" }, ctx("zh", { name: null, logins: true }));
    expect(withLogin.lines[0]).toContain("登录名");
    expect(withLogin.lines[0]).toContain("怎么称呼你");
    const back = buildTalk({ npc: "reception", node: "root" }, ctx("en"));
    expect(back.lines[0]).toBe("Welcome back, Ada! What can we do for you?");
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
    const asleep = buildTalk({ npc: "creator", node: "followup" }, ctx("zh", { last: { request: all[2], kind: "taste" } }));
    expect(asleep.name).toBe("产品主创的留言本");
  });

  it("reads the visitor's own requests and their status", () => {
    expect(buildTalk({ npc: "fixer", node: "progress" }, ctx("zh")).lines[0]).toBe("Ada，你名下有 2 件：HZ-0004 已完成、HZ-0001 新。");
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
    expect(talk.lines[0]).toContain("家校通知 · HZ-0009");
    const en = buildTalk({ npc: "fixer", node: "working" }, ctx("en", { stacks: cardsByStation(withProject) }));
    expect(en.lines[0]).toContain("Notices · HZ-0009");
  });

  it("falls back to the opening for an unknown topic", () => {
    expect(buildTalk({ npc: "checker", node: "nope" }, ctx("en")).node).toBe("root");
  });
});
