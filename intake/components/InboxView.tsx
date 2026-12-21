"use client";

import { useCallback, useState } from "react";
import type { IntakeRequest } from "@/lib/types";
import { NamePrompt } from "./NamePrompt";
import { OfficeScene } from "./OfficeScene";
import { ReceiptDialog } from "./ReceiptDialog";
import { RequestForm } from "./RequestForm";
import { RequestList } from "./RequestList";
import { SignOutButton } from "./SignOutButton";
import { useLanguage } from "./LanguageProvider";
import { useRequests } from "./useRequests";

const NO_REQUESTS: readonly IntakeRequest[] = [];

interface InboxViewProps {
  /** The demo page the request is about (already checked), if the visitor came from one. */
  source?: string | null;
}

export function InboxView({ source = null }: Readonly<InboxViewProps>) {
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

  const sceneRequests = state.status === "ready" ? state.requests : NO_REQUESTS;

  return (
    <>
      <OfficeScene requests={sceneRequests} onOpenCard={setReceipt} />
      <section className="stack inbox-body" aria-labelledby="inbox-title">
        <h2 id="inbox-title" className="visually-hidden">
          {t("inboxTitle")}
        </h2>
        <NamePrompt />
        <RequestForm source={source} onSubmitted={handleSubmitted} />
        <RequestList state={state} refreshing={refreshing} onRefresh={reload} onViewReceipt={setReceipt} />
        <div className="sign-out">
          <SignOutButton />
        </div>
        {receipt && <ReceiptDialog key={receipt.id} request={receipt} onClose={closeReceipt} />}
      </section>
    </>
  );
}
