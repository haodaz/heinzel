"use client";

import { SignOutButton } from "./SignOutButton";
import { useLanguage } from "./LanguageProvider";

export function InboxView() {
  const { t } = useLanguage();

  return (
    <section>
      <h2>{t("inboxTitle")}</h2>
      <SignOutButton />
    </section>
  );
}
