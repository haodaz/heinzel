// Test helpers for server components that call getI18n(); the test file must vi.mock("next/headers").
import { cookies } from "next/headers";
import { vi } from "vitest";
import type { Locale } from "@/lib/i18n/locale";

type CookieStore = Awaited<ReturnType<typeof cookies>>;

/** Pretends the visitor saved this language; without a value, nothing is saved. */
export function useLocale(locale?: Locale) {
  const saved = locale === undefined ? undefined : { name: "afterschool_locale", value: locale };
  vi.mocked(cookies).mockResolvedValue({ get: () => saved } as unknown as CookieStore);
}
