import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import Home from "@/app/page";
import InboxPage from "@/app/inbox/page";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

async function renderInbox(searchParams: Record<string, string | string[] | undefined>) {
  const page = await InboxPage({ searchParams: Promise.resolve(searchParams) });
  render(<LanguageProvider>{page}</LanguageProvider>);
  return screen.getByLabelText("What should the night crew do?");
}

beforeEach(() => {
  router.replace.mockReset();
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
});

describe("inbox page", () => {
  it("prefills the request with a demo page from the address", async () => {
    const textarea = await renderInbox({ from: "https://demo.aiyeban.com/query?store=3" });
    expect(textarea).toHaveProperty("value", "Page: https://demo.aiyeban.com/query?store=3\n\n");
  });

  it.each(["https://evil.example/query", "http://demo.aiyeban.com/", "javascript:alert(1)"])(
    "leaves the request empty for %s",
    async (from) => {
      expect(await renderInbox({ from })).toHaveProperty("value", "");
    },
  );

  it("leaves the request empty without from", async () => {
    expect(await renderInbox({})).toHaveProperty("value", "");
  });
});

describe("gate page", () => {
  it("renders the team code form", async () => {
    const page = await Home({ searchParams: Promise.resolve({ from: "https://demo.aiyeban.com/" }) });
    render(<LanguageProvider>{page}</LanguageProvider>);
    expect(screen.getByLabelText("Team code")).toBeTruthy();
  });
});
