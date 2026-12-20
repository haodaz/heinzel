// @vitest-environment node
import { cookies } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/app/actions";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const set = vi.fn();

function form(locale: string) {
  const data = new FormData();
  data.set("locale", locale);
  return data;
}

beforeEach(() => {
  set.mockReset();
  vi.mocked(cookies).mockResolvedValue({ set } as unknown as Awaited<ReturnType<typeof cookies>>);
});

describe("setLocale", () => {
  it("saves the choice in a long-lived, httpOnly, secure cookie", async () => {
    await setLocale(form("zh"));
    expect(set).toHaveBeenCalledWith("demo_locale", "zh", {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 31_536_000,
    });
  });

  it("ignores an unknown language", async () => {
    await setLocale(form("fr"));
    expect(set).not.toHaveBeenCalled();
  });
});
