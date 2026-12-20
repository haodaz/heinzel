"use client";

import { useRouter } from "next/navigation";
import { useLanguage } from "./LanguageProvider";

export function SignOutButton() {
  const { t } = useLanguage();
  const router = useRouter();

  async function signOut() {
    await fetch("/api/session", { method: "DELETE" });
    router.replace("/");
  }

  return (
    <button type="button" onClick={() => signOut().catch(() => router.replace("/"))}>
      {t("signOut")}
    </button>
  );
}
