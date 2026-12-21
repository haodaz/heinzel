"use client";

import { formatReceiptTime, formatRequestNumber } from "@/lib/receipt";
import { RECEIPT_SITE, projectNameOf } from "@/lib/receiptImage";
import { textWithoutProjectNote } from "@/lib/requestProject";
import type { IntakeRequest } from "@/lib/types";
import { useLanguage } from "./LanguageProvider";
import { StatusBadge } from "./StatusBadge";

interface ReceiptCardProps {
  request: IntakeRequest;
  titleId: string;
}

/** The receipt on screen, in the current language; lib/receiptImage draws the same content as the saved image. */
export function ReceiptCard({ request, titleId }: Readonly<ReceiptCardProps>) {
  const { t, locale } = useLanguage();

  return (
    <article className="receipt" aria-labelledby={titleId}>
      <header className="receipt-head">
        <span className="brand-mark receipt-mark" aria-hidden="true">
          H
        </span>
        <div>
          <p className="receipt-app">{t("appName")}</p>
          <h2 id={titleId} className="receipt-title">
            {t("receiptTitle")}
          </h2>
        </div>
      </header>

      <div className="receipt-number-block">
        <p className="receipt-label">{t("receiptNumber")}</p>
        <p className="receipt-number">{formatRequestNumber(request.requestNumber)}</p>
      </div>

      <dl className="receipt-fields">
        <div>
          <dt>{t("receiptProject")}</dt>
          <dd>{projectNameOf(request, locale)}</dd>
        </div>
        <div>
          <dt>{t("receiptSender")}</dt>
          <dd>{request.sender}</dd>
        </div>
        <div>
          <dt>{t("receiptTime")}</dt>
          <dd>
            <time dateTime={request.createdAt}>{formatReceiptTime(request.createdAt, locale)}</time>
          </dd>
        </div>
        <div>
          <dt>{t("receiptStatus")}</dt>
          <dd>
            <StatusBadge status={request.status} />
          </dd>
        </div>
        <div>
          <dt>{t("receiptText")}</dt>
          <dd className="receipt-text">{textWithoutProjectNote(request.text)}</dd>
        </div>
        <div>
          <dt>{t("receiptAttachments")}</dt>
          <dd>
            {request.attachments.length > 0 ? (
              <ul className="receipt-attachments">
                {request.attachments.map((attachment) => (
                  <li key={attachment.id}>{attachment.fileName}</li>
                ))}
              </ul>
            ) : (
              t("receiptNoAttachments")
            )}
          </dd>
        </div>
      </dl>

      <div className="receipt-next">
        <p className="receipt-label">{t("receiptNextTitle")}</p>
        <p>{t("receiptNext")}</p>
      </div>

      <p className="receipt-site">{RECEIPT_SITE}</p>
    </article>
  );
}
