import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import Home from "@/app/page";
import DeskPage from "@/app/desk/page";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

/** The desk page; the demo page from the address prefills its plain form (the chat sends it along as `from`). */
async function renderInbox(searchParams: Record<string, string | string[] | undefined>) {
  const page = await DeskPage({ searchParams: Promise.resolve(searchParams) });
  render(<LanguageProvider>{page}</LanguageProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Rather fill in a form?" }));
  return screen.getByLabelText("What should the night crew do?");
}

beforeEach(() => {
  router.replace.mockReset();
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
});

describe("desk page", () => {
  it("starts the input with a message for 好大壮 from ?topic=message", async () => {
    const page = await DeskPage({ searchParams: Promise.resolve({ topic: "message" }) });
    render(<LanguageProvider>{page}</LanguageProvider>);
    expect(screen.getByLabelText("Your message to the Requirements elf")).toHaveProperty("value", "A message for Hao Dazhuang: ");
  });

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
  it("renders one card with the sign-up and sign-in tabs", async () => {
    window.localStorage.clear(); // a device that never came in: sign-up first
    const page = await Home({ searchParams: Promise.resolve({ from: "https://demo.aiyeban.com/" }) });
    render(<LanguageProvider>{page}</LanguageProvider>);
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    expect(screen.getByLabelText(/Invite code|邀请码/)).toBeTruthy();
  });
});
