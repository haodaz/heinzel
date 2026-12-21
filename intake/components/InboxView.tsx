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
    <section className="stack" aria-labelledby="inbox-title">
      <h2 id="inbox-title" className="visually-hidden">
        {t("inboxTitle")}
      </h2>
      <NamePrompt />
      <RequestForm onSubmitted={reload} />
      <RequestList state={state} refreshing={refreshing} onRefresh={reload} />
      <div className="sign-out">
        <SignOutButton />
      </div>
    </section>
  );
}
