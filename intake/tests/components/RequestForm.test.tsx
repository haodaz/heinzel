import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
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
  vi.spyOn(window.navigator, "language", "get").mockReturnValue("en-US");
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
    });
    expect(screen.getByLabelText("What should the night crew do?")).toHaveProperty("value", "");
    expect(onSubmitted).toHaveBeenCalledTimes(1);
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

  it("returns to the gate when the session has expired", async () => {
    respondWith(401);
    renderForm();

    typeAndSend("Fix it");

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });
});
