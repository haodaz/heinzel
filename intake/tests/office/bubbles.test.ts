import { describe, expect, it } from "vitest";
import { dictionary, type MessageKey } from "@/lib/i18n/dictionary";
import { elfBubble, elfName, fill } from "@/lib/office/bubbles";
import { ELF_ROLES } from "@/lib/office/stations";
import type { IntakeRequest } from "@/lib/types";

const en = (key: MessageKey) => dictionary.en[key];
const zh = (key: MessageKey) => dictionary.zh[key];

function card(requestNumber: number): IntakeRequest {
  return {
    id: `r${requestNumber}`,
    requestNumber,
    createdAt: "2026-12-20T10:00:00Z",
    updatedAt: "2026-12-20T10:00:00Z",
    sender: "Ada",
    text: "text",
    language: "zh",
    status: "triaged",
    attachments: [],
  };
}

describe("elf bubbles", () => {
  it("says who the elf is and what it is doing, in Chinese", () => {
    expect(elfBubble("triage", [card(3)], zh)).toBe("分诊精灵：正在给 HZ-0003 分类");
    expect(elfBubble("checker", [card(12)], zh)).toBe("检查精灵：正在用 SonarQube 和 Tirion 检查 HZ-0012");
    expect(elfBubble("reporter", [card(1)], zh)).toBe("晨报精灵：正在把 HZ-0001 写进晨报");
  });

  it("says who the elf is and what it is doing, in English", () => {
    expect(elfBubble("triage", [card(3)], en)).toBe("Triage elf: sorting HZ-0003");
    expect(elfBubble("fixer", [card(7)], en)).toBe("Fixer elf: working on HZ-0007");
  });

  it("mentions how many more cards are waiting", () => {
    expect(elfBubble("fixer", [card(3), card(4), card(9)], en)).toBe("Fixer elf: working on HZ-0003 (+2 more)");
    expect(elfBubble("fixer", [card(3), card(4)], zh)).toBe("修理精灵：正在处理 HZ-0003（还有 1 张）");
  });

  it("has a resting line in both languages when there is no work", () => {
    expect(elfBubble("analyst", [], en)).toBe("Analyst elf: studying the wall board");
    expect(elfBubble("analyst", [], zh)).toBe("分析精灵：对着墙板琢磨");
    for (const role of ELF_ROLES) {
      for (const t of [en, zh]) {
        const line = elfBubble(role, [], t);
        expect(line.startsWith(elfName(role, t)), line).toBe(true);
        expect(line).not.toMatch(/[{}]/);
      }
    }
  });

  it("fills only the placeholders it is given", () => {
    expect(fill("{a} and {b}", { a: 1 })).toBe("1 and {b}");
    expect(fill("{line}", { line: "{count}", count: 2 })).toBe("{count}");
  });
});
