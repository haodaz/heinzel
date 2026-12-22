import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DeskView } from "@/components/desk/DeskView";
import { LanguageProvider } from "@/components/LanguageProvider";
import { DESK_CHATS_KEY } from "@/lib/desk/conversation";
import { finishTicket } from "@/lib/desk/ticket";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";
import type { IntakeRequest } from "@/lib/types";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const navigation = vi.hoisted(() => ({ to: vi.fn() }));
vi.mock("@/lib/navigate", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/navigate")>()),
  navigateTo: navigation.to,
}));

const ticket = finishTicket(
  { title: "Read button does nothing", type: "bug", projectId: "notice", summary: "Read does nothing", done: "Read works", details: [], openQuestions: [] },
  [],
);
const created: IntakeRequest = {
  id: "11111111-1111-4111-8111-000000000042",
  requestNumber: 42,
  createdAt: "2026-12-21T10:00:00Z",
  updatedAt: "2026-12-21T10:00:00Z",
  sender: "Ada",
  text: "Read button does nothing",
  language: "en",
  status: "new",
  projectId: "notice",
  attachments: [],
};

interface Backend {
  answers: unknown[];
  running?: boolean;
}

/** A stand-in server: the desk answers in turn, the list is empty, a POST to /api/requests creates HZ-0042. */
function serve(backend: Backend) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/desk") return Response.json(backend.answers.shift());
    if (url === "/api/requests" && init?.method === "POST") return Response.json({ request: created }, { status: 201 });
    if (url === "/api/requests") return Response.json({ requests: [] });
    if (url === "/api/crew/live") return Response.json({ running: backend.running === true });
    if (url.startsWith("/api/crew/live?request=")) {
      return Response.json({ running: true, steps: [{ step: "triage", status: "started", at: "2026-12-21T10:01:00Z" }], release: null, status: "triaged" });
    }
    if (url === "/api/desk/history") return Response.json({ available: false, conversations: [] });
    return new Response("{}", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function renderDesk(props: Parameters<typeof DeskView>[0] = {}) {
  render(
    <LanguageProvider>
      <DeskView {...props} />
    </LanguageProvider>,
  );
  await act(async () => undefined);
}

async function say(text: string) {
  fireEvent.change(screen.getByLabelText("Your message to the Requirements elf"), { target: { value: text } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
  });
}

const posts = (fetchMock: ReturnType<typeof serve>, url: string) =>
  fetchMock.mock.calls.filter(([u, init]) => u === url && (init as RequestInit | undefined)?.method === "POST");

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
  navigation.to.mockReset();
});

describe("the request desk with a product preselected (?project=)", () => {
  it("names the product under her job line and sends it with every turn", async () => {
    const fetchMock = serve({ answers: [{ reply: "Where is it?", intent: "request", ticket: null, provider: "rules" }] });
    await renderDesk({ project: "notice" });
    expect(screen.getByRole("link", { name: "Product: Yunxi Parent Messenger" }).getAttribute("href")).toBe("/projects/notice");
    await say("The read button does nothing");
    const [, init] = posts(fetchMock, "/api/desk")[0];
    expect(JSON.parse(String((init as RequestInit).body))).toMatchObject({ project: "notice" });
  });

  it("shows no product without one", async () => {
    serve({ answers: [] });
    await renderDesk();
    expect(screen.queryByRole("link", { name: /^Product:/ })).toBeNull();
  });
});

describe("the request desk", () => {
  it("belongs to the 需求精灵: her standing portrait, name plate and job line, the way back, her lines and the attachment button", async () => {
    serve({ answers: [] });
    await renderDesk();
    expect(screen.getByRole("heading", { name: "Requirements elf" })).toBeTruthy();
    expect(screen.getByText("I turn your idea into a clear ticket")).toBeTruthy();
    expect(document.querySelector(".desk-portrait")?.getAttribute("src")).toBe("/world/portraits/requirements.png");
    expect(screen.getByRole("link", { name: "Back to the workshop" }).getAttribute("href")).toBe("/inbox");
    expect(screen.getByText(/^Hi, Ada! I'm the Requirements elf/)).toBeTruthy();
    // she is the speaker: one large portrait with her name plate, her lines without little avatars, on paper
    expect(document.querySelector(".desk-portrait")?.closest("figure")?.querySelector("figcaption h1")?.textContent).toBe("Requirements elf");
    expect(document.querySelectorAll(".desk img")).toHaveLength(1);
    expect(screen.getByText(/^Hi, Ada! I'm the Requirements elf/).classList.contains("desk-line")).toBe(true);
    expect(document.querySelector(".desk-msgs")?.closest(".desk-flow")?.classList.contains("paper")).toBe(true);
    expect(screen.getByLabelText(/Attach files/)).toBeTruthy();
    expect(screen.getByLabelText("Your message to the Requirements elf").tagName).toBe("TEXTAREA");
    // nothing to show yet: the app area is closed, its toggle among the scene's top-right controls
    expect(screen.queryByRole("complementary", { name: "App area" })).toBeNull();
    const controls = within(screen.getByRole("group", { name: "Desk controls" }));
    expect(controls.getByRole("button", { name: /Open the app area/ }).getAttribute("aria-pressed")).toBe("false");
    expect(controls.getByRole("button", { name: "New conversation" })).toBeTruthy();
  });

  it("offers quick starts above the input: they prefill the input or send the question", async () => {
    const fetchMock = serve({ answers: [{ reply: "Here is how your requests are doing.", intent: "progress", ticket: null, provider: "rules" }] });
    await renderDesk();
    const quick = within(screen.getByRole("group", { name: "Quick starts" }));
    fireEvent.click(quick.getByRole("button", { name: "Report a bug" }));
    const input = screen.getByLabelText("Your message to the Requirements elf") as HTMLTextAreaElement;
    expect(input.value).toBe("I want to report a bug: ");
    expect(document.activeElement).toBe(input);
    // "why is it designed this way?" prefills too, and sends nothing
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.click(within(screen.getByRole("group", { name: "Quick starts" })).getByRole("button", { name: "Why is it designed this way?" }));
    expect(input.value).toBe("Why is it designed this way? ");
    expect(posts(fetchMock, "/api/desk")).toHaveLength(0);
    // a typed input hides them
    expect(screen.queryByRole("group", { name: "Quick starts" })).toBeNull();
    fireEvent.change(input, { target: { value: "" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "How are my requests?" }));
    });
    const body = JSON.parse(String(posts(fetchMock, "/api/desk")[0][1]?.body)) as { messages: { content: string }[] };
    expect(body.messages.map((m) => m.content)).toEqual(["How are my requests doing?"]);
    expect(screen.getByRole("region", { name: "Your requests" })).toBeTruthy();
    // after the visitor has spoken in this turn they stay away
    expect(screen.queryByRole("group", { name: "Quick starts" })).toBeNull();
  });

  it("types her newest line out and shows it whole on a click; the whole line is in the document from the start", async () => {
    serve({ answers: [] });
    await renderDesk();
    const line = screen.getByText(/^Hi, Ada!/);
    expect(line.classList.contains("is-typing")).toBe(true);
    expect(line.querySelector(".desk-typed")?.getAttribute("aria-hidden")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Show the whole line" }));
    expect(line.classList.contains("is-typing")).toBe(false);
    expect(line.querySelector(".desk-typed")).toBeNull();
  });

  it("opens the ticket in the app area with the product card and the visitor's open requests; closes and reopens it", async () => {
    const fetchMock = serve({ answers: [] });
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === "/api/desk") return Response.json({ reply: "I've put it on a ticket.", intent: "request", ticket, provider: "rules" });
      if (url === "/api/requests" && !init?.method) {
        return Response.json({ requests: [{ ...created, id: "r7", requestNumber: 7, text: "Older notice problem", status: "fixing" }] });
      }
      return new Response("{}", { status: 404 });
    });
    await renderDesk();
    await say("The read button on notices does nothing");
    const apps = within(screen.getByRole("complementary", { name: "App area" }));
    expect(apps.getByRole("article", { name: "Read button does nothing" })).toBeTruthy();
    const product = within(apps.getByRole("region", { name: "Product" }));
    expect(product.getByRole("heading").textContent).toContain("Yunxi Parent Messenger");
    expect(product.getByRole("link", { name: /Open it live/ }).getAttribute("href")).toMatch(/^https:\/\//);
    expect(within(apps.getByRole("region", { name: "Your open requests" })).getByText(/Older notice problem/)).toBeTruthy();
    // the chat keeps an entry for the ticket
    expect(screen.getByRole("button", { name: /Ticket\s*Read button does nothing\s*See the ticket/ })).toBeTruthy();

    // the app area's own controls, top-right: expand and close
    fireEvent.click(apps.getByRole("button", { name: "Expand" }));
    expect(document.querySelector(".desk-body")?.classList.contains("is-app-full")).toBe(true);
    fireEvent.click(apps.getAllByRole("button", { name: "Close the app area" })[0]);
    expect(screen.queryByRole("complementary", { name: "App area" })).toBeNull();
    // the entry in the chat opens it again
    fireEvent.click(screen.getByRole("button", { name: /See the ticket/ }));
    expect(screen.getByRole("complementary", { name: "App area" })).toBeTruthy();
  });

  it("keeps the app area closed on phones until asked: a bottom sheet opened from the chat", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener() {}, removeEventListener() {} }));
    serve({ answers: [{ reply: "Here it is.", intent: "request", ticket, provider: "rules" }] });
    await renderDesk();
    await say("The read button is broken");
    expect(screen.queryByRole("complementary", { name: "App area" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /See the ticket/ }));
    expect(screen.getByRole("complementary", { name: "App area" })).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("asks one question, drafts a ticket card, and creates nothing until Submit; then shows the receipt", async () => {
    const fetchMock = serve({
      answers: [
        { reply: "Got it. Which page, and where on it, does it happen?", intent: "request", ticket: null, provider: "rules" },
        { reply: "I've put it on a ticket. Does it look right?", intent: "request", ticket, provider: "rules" },
      ],
    });
    await renderDesk();
    await say("The read button on notices does nothing");
    expect(screen.getByText("Got it. Which page, and where on it, does it happen?")).toBeTruthy();
    const first = JSON.parse(String(posts(fetchMock, "/api/desk")[0][1]?.body)) as { messages: { role: string }[] };
    // her greeting is not sent: the conversation starts with the visitor
    expect(first.messages.map((m) => m.role)).toEqual(["user"]);

    await say("The notice detail page");
    const card = within(screen.getByRole("article", { name: "Read button does nothing" }));
    expect(posts(fetchMock, "/api/requests")).toHaveLength(0);

    await act(async () => {
      fireEvent.click(card.getByRole("button", { name: "Submit" }));
    });
    const sent = JSON.parse(String(posts(fetchMock, "/api/requests")[0][1]?.body)) as Record<string, unknown>;
    expect(sent).toMatchObject({ sender: "Ada", projectId: "notice", kind: "request" });
    expect(String(sent.text)).toContain("Done when: Read works");
    expect(screen.getByText("HZ-0042")).toBeTruthy();
    expect(screen.getByText(/the fixer elf will take it\. It is handled in tonight's night shift/)).toBeTruthy();
    expect(screen.queryByRole("complementary", { name: "Live progress" })).toBeNull();
    // the conversation is kept on the device
    expect(window.localStorage.getItem(DESK_CHATS_KEY)).toContain("Read button does nothing");
  });

  it("opens the live progress panel beside the chat when the night crew is running", async () => {
    serve({ answers: [{ reply: "Here it is.", intent: "request", ticket, provider: "claude" }], running: true });
    await renderDesk();
    await say("The read button is broken on the detail page");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    });
    expect(screen.getByText(/The crew is awake now/)).toBeTruthy();
    const live = within(await screen.findByRole("complementary", { name: "Live progress" }));
    expect(live.getByText("Updates every 10 seconds")).toBeTruthy();
    expect(live.getByRole("list", { name: "Progress" })).toBeTruthy();
  });

  it("creates nothing with Not now and starts the next request fresh", async () => {
    const fetchMock = serve({
      answers: [
        { reply: "Here it is.", intent: "request", ticket, provider: "rules" },
        { reply: "Hi again", intent: "chat", ticket: null, provider: "rules" },
      ],
    });
    await renderDesk();
    await say("The read button is broken");
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.getByText("Not submitted. Nothing was created.")).toBeTruthy();
    expect(posts(fetchMock, "/api/requests")).toHaveLength(0);
    await say("Something else");
    const body = JSON.parse(String(posts(fetchMock, "/api/desk")[1][1]?.body)) as { messages: { content: string }[] };
    expect(body.messages.map((m) => m.content)).toEqual(["Something else"]);
  });

  it("lists the visitor's requests for a progress question, and says when the daily limit is reached", async () => {
    const fetchMock = serve({ answers: [{ reply: "Here is how your requests are doing.", intent: "progress", ticket: null, provider: "rules" }] });
    await renderDesk();
    await say("How are my requests?");
    const progress = within(screen.getByRole("region", { name: "Your requests" }));
    expect(progress.getByText("Nothing under your name yet. Tell me what you need!")).toBeTruthy();
    expect(progress.getByRole("link", { name: "Open My requests" }).getAttribute("href")).toBe("/mine");

    fetchMock.mockImplementation(async (url: string) =>
      url === "/api/desk" ? Response.json({ error: "daily_limit" }, { status: 429 }) : Response.json({ requests: [] }),
    );
    await say("One more");
    expect(screen.getByText(/We have reached today's chat limit/)).toBeTruthy();
    // the plain form opens as its own card in the app area, never inside the chat, starting with what was said
    const apps = within(screen.getByRole("complementary", { name: "App area" }));
    const card = within(apps.getByRole("region", { name: "Plain form" }));
    expect((card.getByLabelText("What should the night crew do?") as HTMLTextAreaElement).value).toBe("One more");
    expect(card.getAllByRole("button", { name: "Cancel, back to chat" })).toHaveLength(2);
    expect(document.querySelector(".desk-flow .request-form")).toBeNull();
  });
});

describe("the plain form card", () => {
  it("opens from Use a form in the chat area's top-right, in the app area, and leaves the chat untouched", async () => {
    serve({ answers: [{ reply: "Which page is it on?", intent: "request", ticket: null, provider: "rules" }] });
    await renderDesk();
    await say("The read button is broken");
    const input = screen.getByLabelText("Your message to the Requirements elf") as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "half-typed thought" } });

    const useForm = within(screen.getByRole("group", { name: "App area" })).getByRole("button", { name: "Use a form" });
    // the entry is no longer under the input
    expect(within(document.querySelector(".desk-composer") as HTMLElement).queryByRole("button", { name: /form/i })).toBeNull();
    fireEvent.click(useForm);

    const apps = within(screen.getByRole("complementary", { name: "App area" }));
    const card = within(apps.getByRole("region", { name: "Plain form" }));
    expect(card.getByRole("heading", { name: "Plain form" })).toBeTruthy();
    expect(card.getByRole("button", { name: "Send request" })).toBeTruthy();
    expect(card.getAllByRole("button", { name: "Cancel, back to chat" })).toHaveLength(2);
    // nothing of the form is inside the chat card; the chat keeps its history and the typed text
    const flow = document.querySelector(".desk-flow") as HTMLElement;
    expect(flow.querySelector("form.request-form")).toBeNull();
    expect(within(flow).getByText("Which page is it on?")).toBeTruthy();
    expect(input.value).toBe("half-typed thought");
  });

  it.each([0, 1])("cancel (button %i) closes the card, restores the chat and puts the focus back in the input", async (which) => {
    serve({ answers: [{ reply: "Which page is it on?", intent: "request", ticket: null, provider: "rules" }] });
    await renderDesk();
    await say("The read button is broken");
    const input = screen.getByLabelText("Your message to the Requirements elf") as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "still here" } });
    fireEvent.click(screen.getByRole("button", { name: "Use a form" }));
    const card = within(screen.getByRole("region", { name: "Plain form" }));
    await act(async () => {
      fireEvent.click(card.getAllByRole("button", { name: "Cancel, back to chat" })[which]);
    });
    expect(screen.queryByRole("region", { name: "Plain form" })).toBeNull();
    // the form opened the app area, so it closes again
    expect(screen.queryByRole("complementary", { name: "App area" })).toBeNull();
    expect(screen.getByText("Which page is it on?")).toBeTruthy();
    expect(input.value).toBe("still here");
    expect(document.activeElement).toBe(input);
  });

  it("keeps the app area open with the ticket when the form is cancelled", async () => {
    serve({ answers: [{ reply: "Here it is.", intent: "request", ticket, provider: "rules" }] });
    await renderDesk();
    await say("The read button is broken");
    fireEvent.click(screen.getByRole("button", { name: "Use a form" }));
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: "Cancel, back to chat" })[0]);
    });
    expect(screen.getByRole("article", { name: "Read button does nothing" })).toBeTruthy();
  });
});

describe("the draft ticket card", () => {
  it("has Submit, Edit and Not now; editing can be cancelled without changes", async () => {
    const fetchMock = serve({ answers: [{ reply: "Here it is.", intent: "request", ticket, provider: "rules" }] });
    await renderDesk();
    await say("The read button is broken");
    const card = within(screen.getByRole("article", { name: "Read button does nothing" }));
    expect(card.getByRole("button", { name: "Submit" })).toBeTruthy();
    expect(card.getByRole("button", { name: "Not now" })).toBeTruthy();
    fireEvent.click(card.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Changed" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel editing" }));
    expect(screen.getByRole("article", { name: "Read button does nothing" })).toBeTruthy();
    expect(posts(fetchMock, "/api/requests")).toHaveLength(0);
  });
});

describe("attachments pasted or dropped into the chat", () => {
  const chatInput = () => screen.getByLabelText("Your message to the Requirements elf") as HTMLTextAreaElement;

  it("attaches a pasted screenshot as 截图-HHMMSS.png and sends it with the next message", async () => {
    const fetchMock = serve({ answers: [{ reply: "Thanks.", intent: "request", ticket: null, provider: "rules" }] });
    await renderDesk();
    const shot = new File(["png"], "image.png", { type: "image/png" });
    const allowed = fireEvent.paste(chatInput(), { clipboardData: { files: [shot], types: ["Files"], getData: () => "" } });
    expect(allowed).toBe(false);
    const remove = screen.getByRole("button", { name: /^Remove: 截图-\d{6}\.png$/ });
    expect(remove.closest(".attach-chip")?.querySelector(".attach-chip-thumb")).toBeTruthy();

    await say("See the screenshot");
    const body = JSON.parse(String(posts(fetchMock, "/api/desk")[0][1]?.body)) as { attachments: string[] };
    expect(body.attachments).toHaveLength(1);
    expect(body.attachments[0]).toMatch(/^截图-\d{6}\.png$/);
    expect(screen.queryByRole("button", { name: /^Remove:/ })).toBeNull();
  });

  it("lets pasted text be text", async () => {
    serve({ answers: [] });
    await renderDesk();
    const allowed = fireEvent.paste(chatInput(), { clipboardData: { files: [], types: ["text/plain"], getData: () => "hello" } });
    expect(allowed).toBe(true);
    expect(screen.queryByRole("button", { name: /^Remove:/ })).toBeNull();
  });

  it("refuses a pasted file of the wrong type with a clear message", async () => {
    serve({ answers: [] });
    await renderDesk();
    fireEvent.paste(chatInput(), { clipboardData: { files: [new File(["x"], "run.exe")], types: ["Files"], getData: () => "" } });
    expect(screen.getByRole("alert").textContent).toMatch(/This file type is not accepted/);
    expect(screen.queryByRole("button", { name: /^Remove:/ })).toBeNull();
  });

  it("shows Drop to attach while files are dragged over the chat card, and attaches dropped files", async () => {
    serve({ answers: [] });
    await renderDesk();
    const flow = document.querySelector(".desk-flow") as HTMLElement;
    fireEvent.dragEnter(flow, { dataTransfer: { types: ["Files"], files: [] } });
    expect(screen.getByText("Drop to attach")).toBeTruthy();
    expect(flow.classList.contains("is-dropping")).toBe(true);
    const files = [new File(["a,b"], "data.csv", { type: "text/csv" }), new File(["pdf"], "spec.pdf", { type: "application/pdf" })];
    fireEvent.drop(flow, { dataTransfer: { types: ["Files"], files } });
    expect(screen.queryByText("Drop to attach")).toBeNull();
    expect(screen.getByRole("button", { name: "Remove: data.csv" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove: spec.pdf" }));
    expect(screen.queryByRole("button", { name: "Remove: spec.pdf" })).toBeNull();
  });

  it("refuses a sixth file", async () => {
    serve({ answers: [] });
    await renderDesk();
    const flow = document.querySelector(".desk-flow") as HTMLElement;
    const files = Array.from({ length: 6 }, (_, i) => new File(["x"], `f${i}.png`, { type: "image/png" }));
    fireEvent.drop(flow, { dataTransfer: { types: ["Files"], files } });
    expect(screen.getByRole("alert").textContent).toBe("You can attach up to 5 files.");
  });

  it("pastes files into the plain form card too", async () => {
    serve({ answers: [] });
    await renderDesk();
    fireEvent.click(screen.getByRole("button", { name: "Use a form" }));
    const card = within(screen.getByRole("region", { name: "Plain form" }));
    fireEvent.paste(card.getByLabelText("What should the night crew do?"), {
      clipboardData: { files: [new File(["png"], "image.png", { type: "image/png" })], types: ["Files"], getData: () => "" },
    });
    expect(card.getByText(/^截图-\d{6}\.png$/)).toBeTruthy();
  });
});
