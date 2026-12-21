import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { RequestForm } from "@/components/RequestForm";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function renderForm(onSubmitted = vi.fn()) {
  render(
    <LanguageProvider>
      <LanguageSwitch />
      <RequestForm onSubmitted={onSubmitted} />
    </LanguageProvider>,
  );
  return onSubmitted;
}

function typeAndSend(text: string) {
  fireEvent.change(screen.getByLabelText("What should the night crew do?"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send request" }));
}

function respondWith(status: number) {
  const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  router.replace.mockReset();
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
});

describe("RequestForm", () => {
  it("asks for a name first", () => {
    window.localStorage.removeItem(SENDER_NAME_STORAGE_KEY);
    renderForm();
    expect(screen.getByText("Enter your name above before sending a request.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send request" })).toBeNull();
  });

  it("keeps the button disabled until there is text", () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("What should the night crew do?"), { target: { value: "   " } });
    expect(screen.getByRole("button", { name: "Send request" })).toHaveProperty("disabled", true);
  });

  it("sends the request with the saved name and language, then clears the form", async () => {
    const fetchMock = respondWith(201);
    const onSubmitted = renderForm();

    typeAndSend("Fix the login button");

    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Sent. The night crew will pick it up tonight.");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      sender: "Ada",
      text: "Fix the login button",
      language: "en",
      projectId: "other",
      projectSource: "guessed",
    });
    expect(screen.getByLabelText("What should the night crew do?")).toHaveProperty("value", "");
    expect(onSubmitted).toHaveBeenCalledTimes(1);
  });

  it("guesses the product from the text and lets the sender change it", async () => {
    const fetchMock = respondWith(201);
    renderForm();
    fireEvent.change(screen.getByLabelText("What should the night crew do?"), {
      target: { value: "Parents never see the announcement" },
    });
    const select = screen.getByLabelText("Which product is it about?") as HTMLSelectElement;
    expect(select.value).toBe("notice");
    expect(screen.getByText("Our guess from what you wrote; change it if it is wrong.")).toBeTruthy();
    fireEvent.change(select, { target: { value: "afterschool" } });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    await screen.findByRole("status");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ projectId: "afterschool", projectSource: "picked" });
  });

  it("sends the Chinese UI language with the request", async () => {
    const fetchMock = respondWith(201);
    renderForm();
    fireEvent.click(screen.getByRole("button", { name: "中文" }));

    fireEvent.change(screen.getByLabelText("要夜班做什么？"), { target: { value: "修复登录按钮" } });
    fireEvent.click(screen.getByRole("button", { name: "发送请求" }));

    await screen.findByRole("status");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).language).toBe("zh");
  });

  it("shows a message and keeps the text when the request is rejected", async () => {
    respondWith(400);
    const onSubmitted = renderForm();

    typeAndSend("Fix it");

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Please check your request and try again.");
    expect(screen.getByLabelText("What should the night crew do?")).toHaveProperty("value", "Fix it");
    expect(onSubmitted).not.toHaveBeenCalled();
  });

  it("shows a general message when the network fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    renderForm();

    typeAndSend("Fix it");

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Could not send the request. Please try again.");
    expect(screen.getByRole("button", { name: "Send request" })).toHaveProperty("disabled", false);
  });

  it("lists chosen files and lets the sender remove one", () => {
    renderForm();
    const input = screen.getByLabelText("Attachments (optional)");

    fireEvent.change(input, {
      target: { files: [new File(["png"], "shot.png"), new File(["a,b,c"], "data.csv")] },
    });

    expect(screen.getByText("shot.png")).toBeTruthy();
    expect(screen.getByText("(3 B)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove: shot.png" }));
    expect(screen.queryByText("shot.png")).toBeNull();
    expect(screen.getByText("data.csv")).toBeTruthy();
  });

  it("does not add the same file twice", () => {
    renderForm();
    const input = screen.getByLabelText("Attachments (optional)");
    const file = new File(["png"], "shot.png");

    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.change(input, { target: { files: [file] } });

    expect(screen.getAllByText("shot.png")).toHaveLength(1);
  });

  it.each([
    ["a forbidden type", [new File(["x"], "run.exe")], "This file type is not accepted."],
    ["an empty file", [new File([], "empty.csv")], "One of the files is empty."],
    ["more than five files", Array.from({ length: 6 }, (_, i) => new File(["x"], `f${i}.png`)), "You can attach up to 5 files."],
  ])("refuses %s with a message", (_label, files, message) => {
    renderForm();

    fireEvent.change(screen.getByLabelText("Attachments (optional)"), { target: { files } });

    expect(screen.getByRole("alert").textContent).toContain(message);
    expect(screen.queryByRole("listitem")).toBeNull();
  });

  it("refuses a file over 10 MB", () => {
    renderForm();
    const big = new File(["x"], "big.pdf");
    Object.defineProperty(big, "size", { value: 10 * 1024 * 1024 + 1 });

    fireEvent.change(screen.getByLabelText("Attachments (optional)"), { target: { files: [big] } });

    expect(screen.getByRole("alert").textContent).toBe("Each file must be 10 MB or smaller.");
  });

  it("uploads the chosen files with the request and clears them after sending", async () => {
    const plan = {
      requestId: "r1",
      uploads: [{ attachmentId: "a1", fileName: "shot.png", mimeType: "image/png", signedUrl: "https://storage.test/a1" }],
    };
    const fetchMock = vi.fn(async (url: string) =>
      url === "/api/uploads" ? Response.json(plan, { status: 201 }) : new Response("{}", { status: 201 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderForm();
    fireEvent.change(screen.getByLabelText("Attachments (optional)"), {
      target: { files: [new File(["png"], "shot.png")] },
    });

    typeAndSend("See screenshot");

    await screen.findByRole("status");
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/uploads", "https://storage.test/a1", "/api/requests"]);
    expect(screen.queryByText("shot.png")).toBeNull();
  });

  it("shows a message when an upload fails", async () => {
    const plan = {
      requestId: "r1",
      uploads: [{ attachmentId: "a1", fileName: "shot.png", mimeType: "image/png", signedUrl: "https://storage.test/a1" }],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url === "/api/uploads" ? Response.json(plan, { status: 201 }) : new Response("{}", { status: 500 }),
      ),
    );
    renderForm();
    fireEvent.change(screen.getByLabelText("Attachments (optional)"), {
      target: { files: [new File(["png"], "shot.png")] },
    });

    typeAndSend("See screenshot");

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "A file could not be uploaded. Please try again.");
    expect(screen.getByText("shot.png")).toBeTruthy();
  });

  it("starts the text with the demo page in both languages until the sender edits it", () => {
    render(
      <LanguageProvider>
        <LanguageSwitch />
        <RequestForm source="https://demo.aiyeban.com/query?store=3" />
      </LanguageProvider>,
    );

    expect(screen.getByLabelText("What should the night crew do?")).toHaveProperty(
      "value",
      "Page: https://demo.aiyeban.com/query?store=3\n\n",
    );
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    const textarea = screen.getByLabelText("要夜班做什么？");
    expect(textarea).toHaveProperty("value", "页面: https://demo.aiyeban.com/query?store=3\n\n");

    fireEvent.change(textarea, { target: { value: "页面: https://demo.aiyeban.com/query?store=3\n\n合计不对" } });
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByLabelText("What should the night crew do?")).toHaveProperty(
      "value",
      "页面: https://demo.aiyeban.com/query?store=3\n\n合计不对",
    );
  });

  it("sends the page line with the request", async () => {
    const fetchMock = respondWith(201);
    render(
      <LanguageProvider>
        <RequestForm source="https://demo.aiyeban.com/" />
      </LanguageProvider>,
    );
    const textarea = screen.getByLabelText("What should the night crew do?");

    fireEvent.change(textarea, { target: { value: `${(textarea as HTMLTextAreaElement).value}Totals look wrong` } });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));

    await screen.findByRole("status");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).text).toBe("Page: https://demo.aiyeban.com/\n\nTotals look wrong");
    expect(textarea).toHaveProperty("value", "");
  });

  it("shows the page only as text, never as markup", () => {
    const { container } = render(
      <LanguageProvider>
        <RequestForm source='https://demo.aiyeban.com/"><img src=x onerror=alert(1)>' />
      </LanguageProvider>,
    );

    expect(container.querySelector("img")).toBeNull();
    expect((screen.getByLabelText("What should the night crew do?") as HTMLTextAreaElement).value).toContain("<img");
  });

  it("keeps the demo page when the session has expired", async () => {
    respondWith(401);
    render(
      <LanguageProvider>
        <RequestForm source="https://demo.aiyeban.com/" />
      </LanguageProvider>,
    );

    typeAndSend("Fix it");

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/?from=https%3A%2F%2Fdemo.aiyeban.com%2F"));
  });

  it("returns to the gate when the session has expired", async () => {
    respondWith(401);
    renderForm();

    typeAndSend("Fix it");

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });
});
