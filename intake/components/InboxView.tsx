"use client";

import { useCallback, useState } from "react";
import type { IntakeRequest } from "@/lib/types";
import { NamePrompt } from "./NamePrompt";
import { ReceiptDialog } from "./ReceiptDialog";
import { RequestForm } from "./RequestForm";
import { RequestList } from "./RequestList";
import { SignOutButton } from "./SignOutButton";
import { useLanguage } from "./LanguageProvider";
import { useRequests } from "./useRequests";

export function InboxView() {
  const { t } = useLanguage();
  const { state, refreshing, reload } = useRequests();
  const [receipt, setReceipt] = useState<IntakeRequest | null>(null);

  const handleSubmitted = useCallback(
    (created: IntakeRequest | null) => {
      reload();
      setReceipt(created);
    },
    [reload],
  );
  const closeReceipt = useCallback(() => setReceipt(null), []);

  return (
    <section className="stack" aria-labelledby="inbox-title">
      <h2 id="inbox-title" className="visually-hidden">
        {t("inboxTitle")}
      </h2>
      <NamePrompt />
      <RequestForm onSubmitted={handleSubmitted} />
      <RequestList state={state} refreshing={refreshing} onRefresh={reload} onViewReceipt={setReceipt} />
      <div className="sign-out">
        <SignOutButton />
      </div>
      {receipt && <ReceiptDialog key={receipt.id} request={receipt} onClose={closeReceipt} />}
    </section>
  );
}
