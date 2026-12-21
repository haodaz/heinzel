import { describe, expect, it } from "vitest";
import { FEATURES } from "@/lib/world/features";
import { HINT_SEEN_KEY, helpLine, helpVerbs, hintSeen } from "@/lib/world/help";
import { ROLE_IDS, ROLE_JOBS, jobLine } from "@/lib/world/roles";
import { VERBS, verbFor, verbIdFor } from "@/lib/world/verbs";

describe("the prompt's verbs", () => {
  it("talks to people and creatures", () => {
    expect(verbFor({ kind: "crew", role: "analyst" }, { creatorAwake: false })).toEqual({ zh: "交谈", en: "Talk" });
    expect(verbIdFor({ kind: "creature", id: "dragon" }, { creatorAwake: false })).toBe("talk");
    expect(verbIdFor({ kind: "spot", id: "FIXER" }, { creatorAwake: false })).toBe("talk");
  });

  it("views things you read and uses each operated thing's own action", () => {
    const of = (id: (typeof FEATURES)[number]["spot"]) => verbFor({ kind: "spot", id }, { creatorAwake: false }).zh;
    expect(of("BOARD")).toBe("查看");
    expect(of("CORKBOARD")).toBe("查看");
    expect(of("ARCHIVE_SHELF")).toBe("查看");
    expect(of("PRINTING_PRESS")).toBe("看晨报");
    expect(of("INSPECTION")).toBe("看检查记录");
    expect(of("INBOX")).toBe("投递");
    expect(of("BELL")).toBe("摇铃找好大壮");
    expect(verbFor({ kind: "spot", id: "PRESS_DOOR" }, { creatorAwake: false })).toEqual(VERBS.knock);
    expect(verbFor({ kind: "spot", id: "BELL" }, { creatorAwake: false, editMode: true })).toEqual(VERBS.place);
  });

  it("views the Product Creator while she works and talks to her mumbling in bed", () => {
    expect(verbIdFor({ kind: "spot", id: "CREATOR_DESK" }, { creatorAwake: true })).toBe("view");
    expect(verbIdFor({ kind: "spot", id: "CREATOR_BED" }, { creatorAwake: false })).toBe("talk");
    expect(verbIdFor({ kind: "spot", id: "CREATOR_BED" }, { creatorAwake: true })).toBe("view");
  });

  it("has every verb in both languages", () => {
    for (const verb of Object.values(VERBS)) expect(verb.zh && verb.en).toBeTruthy();
  });
});

describe("the help card and the first-visit hint", () => {
  it("shows the hint until it was dismissed on this device", () => {
    expect(HINT_SEEN_KEY).toBe("heinzel.worldHintSeen");
    expect(hintSeen(null)).toBe(false);
    expect(hintSeen("")).toBe(false);
    expect(hintSeen("1")).toBe(true);
  });

  it("uses the same verbs as the prompt", () => {
    expect(helpVerbs("zh")).toMatchObject({ drop: "投递", ring: "摇铃找好大壮", view: "查看", knock: "敲门" });
    expect(helpLine("{verb}: {drop} / {report}", "en")).toBe("Talk: Drop a request / Read the report");
  });
});

describe("the roles", () => {
  it("gives every role one plain line in both languages", () => {
    for (const role of ROLE_IDS) {
      expect(ROLE_JOBS[role].zh).toBeTruthy();
      expect(ROLE_JOBS[role].en).toBeTruthy();
    }
    expect(ROLE_JOBS.reception.zh).toBe("接待你、登记需求、看懂是哪类问题，再带你去找对的人");
    expect(ROLE_JOBS.creator.zh).toBe("产品主创，拍板方向和审美");
  });

  it("turns a job into an NPC's first line", () => {
    expect(jobLine({ zh: "晨报精灵", en: "Reporter elf" }, "reporter", "zh")).toBe(
      "我是晨报精灵：每天早上写一份晨报：做了什么、要好大壮定什么。",
    );
    expect(jobLine({ zh: "检查精灵", en: "Checker elf" }, "checker", "en")).toBe(
      "Checker elf here. My job: runs every change through the tests, SonarQube and a Tirion review.",
    );
  });
});
