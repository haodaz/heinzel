import { describe, expect, it } from "vitest";
import { dictionary, type MessageKey } from "@/lib/i18n/dictionary";
import { cardsByStation } from "@/lib/office/stations";
import type { IntakeRequest, RequestStatus } from "@/lib/types";
import { crewLine, doingLine, inboxLine, sameTarget, sayNumbers, targetKey, type DialogueContext } from "@/lib/world/dialogue";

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
  it("lets the triage elf say how many letters it has and which one it is sorting, in both languages", () => {
    expect(crewLine("triage", busy, zh)).toBe("我这里有 3 封新信，HZ-0007 正在分类！收件盘里还有 1 封在等。");
    expect(crewLine("triage", busy, en)).toBe("3 letters on my desk; I'm sorting HZ-0007 now! 1 more waiting in the in-tray.");
  });

  it("lets the triage elf count the in-tray too: only its desk, only the in-tray, neither", () => {
    const ownOnly = context([request(3, "triaged")]);
    expect(crewLine("triage", ownOnly, en)).toBe("1 letters on my desk; I'm sorting HZ-0003 now!");
    const inboxOnly = context([request(6, "new"), request(5, "new")]);
    expect(crewLine("triage", inboxOnly, en)).toBe("2 new in the in-tray, HZ-0005 on top. I'll fetch it next!");
    expect(crewLine("triage", inboxOnly, zh)).toBe("收件盘里有 2 封新信，最上面是 HZ-0005，我这就去取！");
    expect(crewLine("triage", empty, en)).toBe("All quiet at the slot. I'm waiting for the next letter!");
    // other elves do not count the in-tray
    expect(crewLine("fixer", inboxOnly, en)).toBe("Nothing to fix right now, so I'm sharpening my tools.");
  });

  it("has an idle line when the station is empty", () => {
    expect(crewLine("fixer", empty, zh)).toBe("暂时没有要修的，我在磨工具。");
    expect(crewLine("checker", empty, en)).toBe("Nothing to check. Just polishing the magnifier.");
  });

  it("lets the mail slot count the in-tray", () => {
    expect(inboxLine(busy, zh)).toBe("收件盘里有 1 封新信，最上面是 HZ-0002。要投递一个需求吗？");
  });

  it("says what an elf is doing now for its hover card, without a doubled 正在", () => {
    expect(doingLine("fixer", empty, zh)).toBe("磨磨工具，暂时没有要修的");
    expect(doingLine("triage", busy, zh)).toBe("给 HZ-0007 分类");
    expect(doingLine("triage", context([request(6, "new")]), en)).toBe("sorting HZ-0006");
    expect(doingLine("checker", empty, en)).toBe("polishing the magnifying glass");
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

  it("keys targets stably, creatures included", () => {
    expect(targetKey({ kind: "crew", role: "analyst" })).toBe("crew:analyst");
    expect(targetKey({ kind: "spot", id: "INBOX" })).toBe("spot:INBOX");
    expect(targetKey({ kind: "creature", id: "fox" })).toBe("creature:fox");
    expect(sameTarget({ kind: "creature", id: "fox" }, { kind: "creature", id: "fox" })).toBe(true);
    expect(sameTarget({ kind: "creature", id: "fox" }, null)).toBe(false);
    expect(sameTarget(null, null)).toBe(true);
  });
});
