// Test helpers for server components that call getI18n(); the test file must vi.mock("next/headers").
import { cookies, headers } from "next/headers";
import { vi } from "vitest";
import type { Locale } from "@/lib/i18n/locale";

type CookieStore = Awaited<ReturnType<typeof cookies>>;
type HeaderList = Awaited<ReturnType<typeof headers>>;

export function useLocale(locale: Locale) {
  vi.mocked(cookies).mockResolvedValue({ get: () => ({ name: "demo_locale", value: locale }) } as unknown as CookieStore);
  vi.mocked(headers).mockResolvedValue(new Headers() as unknown as HeaderList);
}
