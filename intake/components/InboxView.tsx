"use client";

import { NamePrompt } from "./NamePrompt";
import { RequestForm } from "./RequestForm";
import { RequestList } from "./RequestList";
import { SignOutButton } from "./SignOutButton";
import { useLanguage } from "./LanguageProvider";
import { useRequests } from "./useRequests";

export function InboxView() {
  const { t } = useLanguage();
  const { state, refreshing, reload } = useRequests();

  return (
    <section>
      <h2>{t("inboxTitle")}</h2>
      <NamePrompt />
      <RequestForm onSubmitted={reload} />
      <RequestList state={state} refreshing={refreshing} onRefresh={reload} />
      <SignOutButton />
    </section>
  );
}
