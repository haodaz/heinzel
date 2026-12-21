"use client";

import { useEffect, useId, useRef } from "react";
import type { IntakeRequest } from "@/lib/types";
import { useLanguage } from "./LanguageProvider";
import { ReceiptCard } from "./ReceiptCard";

interface ReceiptDialogProps {
  request: IntakeRequest;
  onClose: () => void;
}

/** Opens a dialog as a modal where the browser can; otherwise simply shows it. */
function openDialog(dialog: HTMLDialogElement) {
  if (dialog.open) {
    return;
  }
  if (typeof dialog.showModal === "function") {
    dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }
}

/** The receipt of one request, opened after sending and from "View receipt" in the list. */
export function ReceiptDialog({ request, onClose }: Readonly<ReceiptDialogProps>) {
  const { t } = useLanguage();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (dialogRef.current) {
      openDialog(dialogRef.current);
    }
  }, []);

  return (
    <dialog ref={dialogRef} className="receipt-dialog" aria-labelledby={titleId} onClose={onClose}>
      <div className="receipt-dialog-body">
        <ReceiptCard ref={cardRef} request={request} titleId={titleId} />
        <div className="actions receipt-actions">
          <button className="button" type="button" onClick={onClose}>
            {t("receiptClose")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
