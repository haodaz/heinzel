import { describe, expect, it } from "vitest";
import {
  MAX_CONVERSATIONS,
  conversationTitle,
  conversationsFromServer,
  historyRow,
  modelMessages,
  parseConversations,
  saveConversation,
  type Conversation,
} from "@/lib/desk/conversation";
import { finishTicket } from "@/lib/desk/ticket";

const ticket = finishTicket(
  { title: "Fix it", type: "bug", projectId: "notice", summary: "s", done: "d", details: [], openQuestions: [] },
  [],
);

function conversation(id: string, extra: Partial<Conversation> = {}): Conversation {
  return {
    id,
    updatedAt: "2026-12-21T10:00:00Z",
    items: [
      { id: "g", kind: "say", role: "assistant", text: "Hi!" },
      { id: "u1", kind: "say", role: "user", text: "The read button\nis broken", files: ["shot.png"] },
      { id: "a1", kind: "say", role: "assistant", text: "Which page?" },
      { id: "t1", kind: "ticket", ticket, state: "submitting" },
    ],
    turnStart: 1,
    ...extra,
  };
}

describe("the desk conversation", () => {
  it("sends the model only the chat lines of the current request, with attached file names", () => {
    expect(modelMessages(conversation("c"))).toEqual([
      { role: "user", content: "The read button\nis broken\n[shot.png]" },
      { role: "assistant", content: "Which page?" },
    ]);
    // after a ticket was settled, the next request starts fresh
    expect(modelMessages(conversation("c", { turnStart: 4 }))).toEqual([]);
  });

  it("titles a conversation with the visitor's first line", () => {
    expect(conversationTitle(conversation("c"))).toBe("The read button");
  });

  it("keeps recent conversations on the device, newest first, a half-way card back as a draft", () => {
    let list: Conversation[] = [];
    for (let i = 0; i < MAX_CONVERSATIONS + 2; i++) list = saveConversation(list, conversation(`c${i}`));
    expect(list).toHaveLength(MAX_CONVERSATIONS);
    expect(list[0].id).toBe(`c${MAX_CONVERSATIONS + 1}`);
    const back = parseConversations(JSON.stringify(list));
    expect(back[0].items.at(-1)).toMatchObject({ kind: "ticket", state: "draft" });
    expect(parseConversations("not json")).toEqual([]);
    // a conversation with only her greeting is not kept
    expect(saveConversation([], { ...conversation("x"), items: [conversation("x").items[0]] })).toEqual([]);
  });

  it("reads the account's conversations once migration 0008 has run, and stores cards with their JSON", () => {
    expect(conversationsFromServer({ available: false })).toBeNull();
    const card = { id: "t1", kind: "ticket", ticket, state: "submitted" };
    const server = conversationsFromServer({
      available: true,
      conversations: [{ id: "c1", updatedAt: "2026-12-21T10:00:00Z", messages: [{ role: "user", body: "hi" }, { role: "assistant", body: "Fix it", card }] }],
    });
    expect(server?.[0].items.map((i) => i.kind)).toEqual(["say", "ticket"]);
    expect(historyRow(card as never, "en")).toMatchObject({ role: "assistant", body: "Fix it" });
    expect(historyRow({ id: "n", kind: "notice", text: "x" }, "en")).toBeNull();
  });
});
