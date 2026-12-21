import { describe, expect, it } from "vitest";
import { dictionary, type MessageKey } from "@/lib/i18n/dictionary";
import { cardsByStation } from "@/lib/office/stations";
import type { IntakeRequest, RequestStatus } from "@/lib/types";
import { buildDialogue, sayNumbers, targetKey, type DialogueContext } from "@/lib/world/dialogue";

const en = (key: MessageKey) => dictionary.en[key];
const zh = (key: MessageKey) => dictionary.zh[key];

function request(requestNumber: number, status: RequestStatus): IntakeRequest {
  return {
    id: `r${requestNumber}`,
    requestNumber,
    createdAt: "2026-12-20T10:00:00Z",
    updatedAt: "2026-12-20T10:00:00Z",
    sender: "Ada",
    text: "text",
    language: "zh",
    status,
    attachments: [],
  };
}

function context(requests: IntakeRequest[], creatorAwake = false): DialogueContext {
  return { stacks: cardsByStation(requests), creatorAwake };
}

const busy = context([
  request(9, "triaged"),
  request(7, "triaged"),
  request(8, "triaged"),
  request(2, "new"),
  request(4, "needs_you"),
  request(5, "needs_you"),
  request(1, "done"),
]);
const empty = context([]);

describe("dialogue lines", () => {
  it("lets the triage elf say how many letters it has and which one it is sorting, in Chinese", () => {
    const dialogue = buildDialogue({ kind: "crew", role: "triage" }, busy, zh);
    expect(dialogue.name).toBe("分诊精灵");
    expect(dialogue.line).toBe("我这里有 3 封新信，HZ-0007 正在分类！收件盘里还有 1 封在等。");
    expect(dialogue.portrait).toBe("triage");
    expect(dialogue.choices.map((choice) => choice.label)).toEqual(["查看清单", "再见"]);
  });

  it("says the same in English, and the station spot speaks for its elf", () => {
    const dialogue = buildDialogue({ kind: "spot", id: "TRIAGE" }, busy, en);
    expect(dialogue.name).toBe("Triage elf");
    expect(dialogue.line).toBe("3 letters on my desk; I'm sorting HZ-0007 now! 1 more waiting in the in-tray.");
  });

  it("lets the triage elf count the in-tray too: only its desk, only the in-tray, neither", () => {
    const ownOnly = context([request(3, "triaged")]);
    expect(buildDialogue({ kind: "crew", role: "triage" }, ownOnly, en).line).toBe(
      "1 letters on my desk; I'm sorting HZ-0003 now!",
    );
    const inboxOnly = context([request(6, "new"), request(5, "new")]);
    expect(buildDialogue({ kind: "crew", role: "triage" }, inboxOnly, en).line).toBe(
      "2 new in the in-tray, HZ-0005 on top. I'll fetch it next!",
    );
    expect(buildDialogue({ kind: "spot", id: "TRIAGE" }, inboxOnly, zh).line).toBe(
      "收件盘里有 2 封新信，最上面是 HZ-0005，我这就去取！",
    );
    expect(buildDialogue({ kind: "crew", role: "triage" }, empty, en).line).toBe(
      "All quiet at the slot. I'm waiting for the next letter!",
    );
    // other elves do not count the in-tray
    expect(buildDialogue({ kind: "crew", role: "fixer" }, inboxOnly, en).line).toBe(
      "Nothing to fix right now, so I'm sharpening my tools.",
    );
  });

  it("has an idle line when the station is empty", () => {
    expect(buildDialogue({ kind: "crew", role: "fixer" }, empty, zh).line).toBe("暂时没有要修的，我在磨工具。");
    expect(buildDialogue({ kind: "spot", id: "CHECKER" }, empty, en).line).toBe(
      "Nothing to check. Just polishing the magnifier.",
    );
  });

  it("offers to send a request at the mail slot, with the in-tray count", () => {
    const dialogue = buildDialogue({ kind: "spot", id: "INBOX" }, busy, zh);
    expect(dialogue.portrait).toBeNull();
    expect(dialogue.name).toBe("收件箱 · 铜信槽");
    expect(dialogue.line).toBe("收件盘里有 1 封新信，最上面是 HZ-0002。要投递一个需求吗？");
    expect(dialogue.choices.map((choice) => choice.id)).toEqual(["send", "list", "leave"]);
    expect(buildDialogue({ kind: "spot", id: "INBOX" }, empty, en).choices[0].label).toBe("Send a request");
  });

  it("lets the reporter offer the full list", () => {
    const dialogue = buildDialogue({ kind: "spot", id: "REPORTER" }, busy, en);
    expect(dialogue.line).toBe(
      "1 done; writing HZ-0001 into the morning report. Want to see every request and its receipt?",
    );
    expect(dialogue.choices[0]).toEqual({ id: "list", label: "See the list" });
  });

  it("tells the Product Creator's status and what waits for her, awake and asleep", () => {
    expect(buildDialogue({ kind: "spot", id: "CREATOR_DESK" }, { ...busy, creatorAwake: true }, zh).line).toBe(
      "我在岗。桌上有 2 件等我决定：HZ-0004、HZ-0005。",
    );
    expect(buildDialogue({ kind: "spot", id: "CREATOR_DESK" }, busy, en).line).toBe(
      "She is asleep in the little room. 2 waiting on her desk for the morning: HZ-0004, HZ-0005.",
    );
    expect(buildDialogue({ kind: "spot", id: "CREATOR_BED" }, busy, zh).line).toBe(
      "嘘……产品主创睡着了。有 2 件等她醒来：HZ-0004、HZ-0005。",
    );
    expect(buildDialogue({ kind: "spot", id: "CREATOR_BED" }, empty, en).line).toBe(
      "Shh… the Product Creator is asleep. Nothing is waiting for her.",
    );
    expect(buildDialogue({ kind: "spot", id: "CREATOR_BED" }, { ...empty, creatorAwake: true }, zh).line).toBe(
      "床铺整整齐齐，产品主创在外面的书桌前。",
    );
    expect(buildDialogue({ kind: "spot", id: "CREATOR_DESK" }, { ...empty, creatorAwake: true }, en).name).toBe(
      "Product Creator",
    );
  });

  it("reads out at most three numbers", () => {
    const four = [1, 2, 3, 4].map((n) => request(n, "needs_you"));
    expect(sayNumbers(four, zh)).toBe("HZ-0001、HZ-0002、HZ-0003…");
    expect(sayNumbers(four.slice(0, 2), en)).toBe("HZ-0001, HZ-0002");
  });

  it("has every line in both languages", () => {
    for (const key of Object.keys(dictionary.en) as MessageKey[]) {
      expect(dictionary.zh[key], key).toBeTruthy();
    }
  });

  it("keys targets stably", () => {
    expect(targetKey({ kind: "crew", role: "analyst" })).toBe("crew:analyst");
    expect(targetKey({ kind: "spot", id: "INBOX" })).toBe("spot:INBOX");
  });
});
