"use client";

import type { ReactNode } from "react";
import { formatBytes, formatDateTime } from "@/lib/format";
import { htmlLang } from "@/lib/i18n/locale";
import type { IntakeRequest } from "@/lib/types";
import { useLanguage } from "./LanguageProvider";
import { StatusBadge } from "./StatusBadge";
import type { RequestsState } from "./useRequests";

function RequestItem({ request }: Readonly<{ request: IntakeRequest }>) {
  const { t, locale } = useLanguage();
  const lang = htmlLang(locale);

  return (
    <li className="request-item">
      <StatusBadge status={request.status} />
      <p className="request-meta">
        <strong>{request.sender}</strong> ·{" "}
        <time dateTime={request.createdAt}>{formatDateTime(request.createdAt, lang)}</time>
      </p>
      <p className="request-text">{request.text}</p>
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
    </li>
  );
}

interface RequestListProps {
  state: RequestsState;
  refreshing: boolean;
  onRefresh: () => void;
}

export function RequestList({ state, refreshing, onRefresh }: Readonly<RequestListProps>) {
  const { t } = useLanguage();

  let body: ReactNode;
  if (state.status === "loading") {
    body = <p>{t("listLoading")}</p>;
  } else if (state.status === "error") {
    body = <p role="alert">{t("listFailed")}</p>;
  } else if (state.requests.length === 0) {
    body = <p>{t("listEmpty")}</p>;
  } else {
    body = (
      <ul className="request-list-items">
        {state.requests.map((request) => (
          <RequestItem key={request.id} request={request} />
        ))}
      </ul>
    );
  }

  return (
    <section className="request-list" aria-labelledby="request-list-title">
      <h2 id="request-list-title">{t("listTitle")}</h2>
      <button type="button" onClick={onRefresh} disabled={refreshing || state.status === "loading"}>
        {refreshing ? t("listRefreshing") : t("listRefresh")}
      </button>
      {body}
    </section>
  );
}
