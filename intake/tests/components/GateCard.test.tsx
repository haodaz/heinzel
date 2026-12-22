import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GateCard } from "@/components/GateCard";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { SIGNED_IN_KEY, defaultGateTab } from "@/lib/gate";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
// the gate starts the 3D download after signing in; the engine itself is not needed here
vi.mock("@/lib/world3d/loadEngine", () => ({ prefetchEngine: vi.fn(), loadEngine: vi.fn() }));

const DEMO = "https://demo.aiyeban.com/";
const INBOX = "/inbox?from=https%3A%2F%2Fdemo.aiyeban.com%2F";

function renderGate() {
  render(
    <LanguageProvider>
      <LanguageSwitch />
      <GateCard source={DEMO} />
    </LanguageProvider>,
  );
}

function tab(name: RegExp) {
  return screen.getByRole("tab", { name });
}

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function click(name: string | RegExp) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

beforeEach(() => {
  router.replace.mockReset();
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
});

describe("defaultGateTab", () => {
  it("opens on sign-up on a device that never came in, on sign-in otherwise", () => {
    expect(defaultGateTab(() => null)).toBe("signup");
    expect(defaultGateTab((key) => (key === SIGNED_IN_KEY ? "1" : null))).toBe("signin");
    expect(defaultGateTab((key) => (key === "heinzel.senderName" ? "Ada" : null))).toBe("signin");
  });
});

describe("GateCard", () => {
  it("is one card with two tabs, sign-up first on a new device, and says who gives the invite code", () => {
    renderGate();
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    expect(tab(/First time/).getAttribute("aria-selected")).toBe("true");
    expect(tab(/I have an account/).getAttribute("aria-selected")).toBe("false");
    expect(screen.getByLabelText(/Invite code/)).toBeTruthy();
    expect(screen.getByLabelText(/What should we call you/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign up and enter" })).toBeTruthy();
    expect(screen.getByText("Ask 好大壮 for the invite code")).toBeTruthy();
    // the code-only way in is a small link, not a primary button
    expect(screen.getByRole("button", { name: "Just look around with the invite code" }).className).toContain("button-link");
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    expect(tab(/第一次来 · 注册/)).toBeTruthy();
    expect(tab(/已有账号 · 登录/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "注册并进入工坊" })).toBeTruthy();
    expect(screen.getByText("邀请码找好大壮要")).toBeTruthy();
  });

  it("opens on the sign-in tab on a device that came in before", () => {
    window.localStorage.setItem(SIGNED_IN_KEY, "1");
    renderGate();
    expect(tab(/I have an account/).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByLabelText(/Invite code/)).toBeNull();
  });

  it("signs up with invite code, login, name and password in one request, then picks a look and enters", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url === "/api/account"
        ? Response.json({ user: { id: "u1", name: "Ada", login: "ada@example.com", look: null } }, { status: 201 })
        : new Response("{}", { status: 404 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderGate();
    type(/Invite code/, " night-crew ");
    type(/^Login/, "Ada@Example.com");
    type(/What should we call you/, "Ada");
    type(/^Password/, "lantern-moon-7");
    await click("Sign up and enter");

    expect(fetchMock.mock.calls[0][0]).toBe("/api/account");
    const sent = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string) as Record<string, string>;
    expect(sent).toEqual({ login: "ada@example.com", displayName: "Ada", password: "lantern-moon-7", inviteCode: "night-crew" });
    expect(window.localStorage.getItem(SIGNED_IN_KEY)).toBe("1");
    // the look picker comes next, as after registering at reception; closing it enters the workshop
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it.each([
    [403, "wrong_invite", "That invite code is not right."],
    [409, "login_taken", "That login is already taken. Sign in, or pick another."],
    [400, "invalid_request", "Check the login, a name of 1 to 60 characters and a password of at least 8."],
  ])("explains a %i sign-up answer", async (status, error, message) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error }, { status })));
    renderGate();
    type(/Invite code/, "night-crew");
    type(/^Login/, "ada");
    type(/What should we call you/, "Ada");
    type(/^Password/, "lantern-moon-7");
    await click("Sign up and enter");
    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("checks the login before sending", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderGate();
    type(/Invite code/, "night-crew");
    type(/^Login/, "a");
    type(/What should we call you/, "Ada");
    type(/^Password/, "lantern-moon-7");
    await click("Sign up and enter");
    expect(screen.getByRole("alert").textContent).toMatch(/^Enter an email address/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("signs in with login and password and goes to the inbox, keeping the demo page", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ user: { id: "u1", name: "Ada", login: "ada@example.com", look: null } }));
    vi.stubGlobal("fetch", fetchMock);
    renderGate();
    fireEvent.click(tab(/I have an account/));
    type(/^Login/, "ada@example.com");
    type(/^Password/, "lantern-moon-7");
    await click("Sign in");
    expect(fetchMock).toHaveBeenCalledWith("/api/account/login", expect.objectContaining({ method: "POST" }));
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body as string) as Record<string, string>;
    expect(sent).toEqual({ login: "ada@example.com", password: "lantern-moon-7" });
    expect(router.replace).toHaveBeenCalledWith(INBOX);
    expect(window.localStorage.getItem(SIGNED_IN_KEY)).toBe("1");
  });

  it("on a wrong login points to the sign-up tab, keeping the login typed", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "zh");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "wrong_credentials" }, { status: 401 })));
    renderGate();
    fireEvent.click(tab(/已有账号/));
    type(/^登录名/, "xiaoman@example.com");
    type(/^密码/, "lantern-moon-7");
    await click("登录");
    expect(screen.getByRole("alert").textContent).toBe("登录名或密码不对。第一次来？ 请切到「注册」。");
    expect(router.replace).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "请切到「注册」。" }));
    expect(tab(/第一次来/).getAttribute("aria-selected")).toBe("true");
    expect((screen.getByLabelText(/^登录名/) as HTMLInputElement).value).toBe("xiaoman@example.com");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    [429, "too_many_attempts", "Too many tries. Please wait a few minutes."],
    [503, "accounts_unavailable", "Something went wrong. Please try again."],
  ])("explains a %i sign-in answer", async (status, error, message) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error }, { status })));
    renderGate();
    fireEvent.click(tab(/I have an account/));
    type(/^Login/, "ada");
    type(/^Password/, "lantern-moon-7");
    await click("Sign in");
    expect(screen.getByRole("alert").textContent).toBe(message);
  });

  it("lets a guest in with the invite code alone, from the small link", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    renderGate();
    await click("Just look around with the invite code");
    expect(screen.getByRole("alert").textContent).toBe("Enter the invite code first.");
    expect(fetchMock).not.toHaveBeenCalled();

    type(/Invite code/, "night-crew");
    await click("Just look around with the invite code");
    expect(fetchMock).toHaveBeenCalledWith("/api/session", expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ code: "night-crew" });
    expect(router.replace).toHaveBeenCalledWith(INBOX);
  });

  it("says when the guest's invite code is wrong", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    renderGate();
    type(/Invite code/, "day-crew");
    await click("Just look around with the invite code");
    expect(screen.getByRole("alert").textContent).toBe("That invite code is not right.");
    expect(router.replace).not.toHaveBeenCalled();
  });
});
