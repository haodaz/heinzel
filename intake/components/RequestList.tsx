"use client";

import type { ReactNode } from "react";
import { formatBytes } from "@/lib/format";
import { htmlLang } from "@/lib/i18n/locale";
import { formatReceiptTime, formatRequestNumber } from "@/lib/receipt";
import type { IntakeRequest } from "@/lib/types";
import { textWithoutNotes } from "@/lib/requestProject";
import { EmptyState } from "./EmptyState";
import { useLanguage } from "./LanguageProvider";
import { ProjectTag } from "./ProjectTag";
import { StatusBadge } from "./StatusBadge";
import type { RequestsState } from "./useRequests";

interface RequestItemProps {
  request: IntakeRequest;
  onViewReceipt: (request: IntakeRequest) => void;
}

function RequestItem({ request, onViewReceipt }: Readonly<RequestItemProps>) {
  const { t, locale } = useLanguage();
  const lang = htmlLang(locale);

  return (
    <li className="request-item">
      <div className="request-item-top">
        <span className="request-id">
          <span className="request-number">{formatRequestNumber(request.requestNumber)}</span>
          <ProjectTag request={request} />
        </span>
        <StatusBadge status={request.status} />
      </div>
      <p className="request-meta">
        <strong>{request.sender}</strong> ·{" "}
        <time dateTime={request.createdAt}>{formatReceiptTime(request.createdAt, locale)}</time>{" "}
        <span className="time-zone">{t("listTimeZone")}</span>
      </p>
      <p className="request-text">{textWithoutNotes(request.text)}</p>
      {request.statusNote && (
        <p className="status-note">
          <span>{t("listCrewNote")}</span> {request.statusNote}
        </p>
      )}
      {request.attachments.length > 0 && (
        <ul className="attachments">
          {request.attachments.map((attachment) => (
            <li key={attachment.id}>
              <a href={`/api/attachments/${attachment.id}`}>{attachment.fileName}</a>{" "}
              <span>({formatBytes(attachment.sizeBytes, lang)})</span>
            </li>
          ))}
        </ul>
      )}
      <div className="request-item-actions">
        <button className="button button-small" type="button" onClick={() => onViewReceipt(request)}>
          {t("receiptView")}
        </button>
      </div>
    </li>
  );
}

interface RequestListProps {
  state: RequestsState;
  refreshing: boolean;
  onRefresh: () => void;
  onViewReceipt: (request: IntakeRequest) => void;
}

export function RequestList({ state, refreshing, onRefresh, onViewReceipt }: Readonly<RequestListProps>) {
  const { t } = useLanguage();

  let body: ReactNode;
  if (state.status === "loading") {
    body = (
      <div className="state">
        <span className="spinner" aria-hidden="true" />
        <p>{t("listLoading")}</p>
      </div>
    );
  } else if (state.status === "error") {
    body = (
      <div className="state">
        <span className="state-icon" aria-hidden="true">
          !
        </span>
        <p className="state-title" role="alert">
          {t("listFailed")}
        </p>
      </div>
    );
  } else if (state.requests.length === 0) {
    body = (
      <EmptyState
        art="triage"
        line={`${t("listEmpty")} ${t("listEmptyHint")}`}
        action={
          <a className="button button-small" href="/desk">
            {t("mineGoDesk")}
          </a>
        }
      />
    );
  } else {
    body = (
      <ul className="request-list-items">
        {state.requests.map((request) => (
          <RequestItem key={request.id} request={request} onViewReceipt={onViewReceipt} />
        ))}
      </ul>
    );
  }

  return (
    <section className="card request-list" aria-labelledby="request-list-title">
      <div className="list-header">
        <h2 id="request-list-title" className="card-title">
          {t("listTitle")}
        </h2>
        <button
          className="button button-small"
          type="button"
          onClick={onRefresh}
          disabled={refreshing || state.status === "loading"}
        >
          {refreshing ? t("listRefreshing") : t("listRefresh")}
        </button>
      </div>
      {body}
    </section>
  );
}
