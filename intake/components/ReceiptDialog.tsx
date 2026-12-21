"use client";

import { useEffect, useId, useRef, useState } from "react";
import { receiptFileName } from "@/lib/receipt";
import { buildReceiptContent, renderReceiptPng } from "@/lib/receiptImage";
import { downloadDataUrl, isWeChatBrowser } from "@/lib/saveImage";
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

/**
 * The receipt of one request, opened after sending and from "View receipt" in the list.
 * "Save receipt" draws it as a PNG in the browser: downloaded where possible; in WeChat, which blocks
 * downloads, the image is shown full size to long-press and save.
 */
export function ReceiptDialog({ request, onClose }: Readonly<ReceiptDialogProps>) {
  const { t, locale } = useLanguage();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    if (dialogRef.current) {
      openDialog(dialogRef.current);
    }
  }, []);

  function save() {
    setSaveFailed(false);
    try {
      const dataUrl = renderReceiptPng(buildReceiptContent(request, t, locale));
      if (isWeChatBrowser(window.navigator.userAgent)) {
        setPreview(dataUrl);
      } else {
        downloadDataUrl(dataUrl, receiptFileName(request.requestNumber));
      }
    } catch {
      setSaveFailed(true);
    }
  }

  return (
    <dialog ref={dialogRef} className="receipt-dialog" aria-labelledby={titleId} onClose={onClose}>
      <div className="receipt-dialog-body">
        {preview === null ? (
          <ReceiptCard request={request} titleId={titleId} />
        ) : (
          <figure className="receipt-preview">
            <h2 id={titleId} className="visually-hidden">
              {t("receiptTitle")}
            </h2>
            <figcaption className="notice receipt-long-press">{t("receiptLongPress")}</figcaption>
            {/* eslint-disable-next-line @next/next/no-img-element -- a data URL drawn in this browser; next/image cannot optimise it */}
            <img src={preview} alt={t("receiptImageAlt")} />
          </figure>
        )}
        {saveFailed && (
          <p className="notice notice-error" role="alert">
            {t("receiptSaveFailed")}
          </p>
        )}
        <div className="actions receipt-actions">
          {preview === null ? (
            <button className="button button-primary" type="button" onClick={save}>
              {t("receiptSave")}
            </button>
          ) : (
            <button className="button" type="button" onClick={() => setPreview(null)}>
              {t("receiptBack")}
            </button>
          )}
          <button className="button" type="button" onClick={onClose}>
            {t("receiptClose")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
