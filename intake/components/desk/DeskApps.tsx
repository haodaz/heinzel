"use client";

import { useId, type ReactNode } from "react";
import type { DeskItem } from "@/lib/desk/conversation";
import type { Ticket } from "@/lib/desk/ticket";
import { projectById, type ProjectId } from "@/lib/projects";
import { formatRequestNumber } from "@/lib/receipt";
import { textWithoutNotes } from "@/lib/requestProject";
import type { IntakeRequest } from "@/lib/types";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { ProjectTag } from "../ProjectTag";
import { StatusBadge } from "../StatusBadge";
import { LiveProgress } from "./LiveProgress";
import { TicketCard } from "./TicketCard";

export type TicketItem = Extract<DeskItem, { kind: "ticket" }>;

/** Requests still on their way (not finished). */
export function openRequests(requests: readonly IntakeRequest[]): IntakeRequest[] {
  return requests.filter((request) => request.status !== "done");
}

/** The visitor's open requests, those about `projectId` first, without the one just submitted. */
export function relatedRequests(mine: readonly IntakeRequest[], projectId: ProjectId | null, exclude: string | null): IntakeRequest[] {
  const open = openRequests(mine).filter((request) => request.id !== exclude);
  if (projectId === null) return open;
  return [...open.filter((r) => r.projectId === projectId), ...open.filter((r) => r.projectId !== projectId)];
}

interface DeskAppsProps {
  /** The conversation's latest ticket (draft, editing, submitted: the receipt), or null. */
  ticket: TicketItem | null;
  /** The submitted request the night crew is working on right now. */
  live: IntakeRequest | null;
  onHideLive: () => void;
  mine: readonly IntakeRequest[];
  /** The visitor asked how their requests are doing: the requests card leads. */
  progress: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
  onSubmit: (item: TicketItem) => void;
  onEdit: (item: TicketItem) => void;
  onSave: (id: string, ticket: Ticket) => void;
  onCancelEdit: (item: TicketItem) => void;
  onDismiss: (item: TicketItem) => void;
  /** The plain form (its own card, first in the app area), or null when it is not open. */
  plainForm?: ReactNode;
  onCancelForm?: () => void;
}

/**
 * The desk's app area, after the AI workspace principles: an inner framed card panel inside the chat area (not a line
 * splitting the page) holding the cards the 需求精灵 opens or changes: the ticket draft (editable), the receipt after
 * Submit, the live progress, the product card of the request's product (name, one line, live link) and the visitor's
 * related open requests. Its own controls (expand, close) sit in its top-right. On phones it is a bottom sheet.
 */
export function DeskApps(props: Readonly<DeskAppsProps>) {
  const { ticket, live, onHideLive, mine, progress, expanded, onToggleExpand, onClose, plainForm = null, onCancelForm } = props;
  const { t, locale } = useLanguage();
  const titleId = useId();
  const formTitleId = useId();
  const projectId = ticket?.ticket.projectId ?? null;
  const product = projectId && projectId !== "other" ? projectById(projectId) : null;
  const submittedId = ticket?.state === "submitted" ? (ticket.request?.id ?? null) : null;
  const related = relatedRequests(mine, projectId, submittedId);
  const empty = !ticket && !live && !progress && plainForm === null;

  const requestsCard = (
    <section className="desk-app-card paper" aria-label={progress ? t("deskProgressTitle") : t("deskAppRelated")}>
      <h3 className="desk-app-card-title">{progress ? t("deskProgressTitle") : t("deskAppRelated")}</h3>
      {progress && mine.length === 0 && <EmptyState art="reporter" line={t("deskProgressEmpty")} compact />}
      {!progress && related.length === 0 && <p className="hint">{t("deskAppRelatedEmpty")}</p>}
      {(progress ? mine : related).length > 0 && (
        <ul className="mine-list">
          {(progress ? mine : related).slice(0, 6).map((request) => (
            <li key={request.id} className="mine-item">
              <span className="request-number">{formatRequestNumber(request.requestNumber)}</span>
              <StatusBadge status={request.status} />
              <span className="mine-text">
                <ProjectTag request={request} /> {textWithoutNotes(request.text).split("\n")[0]}
              </span>
            </li>
          ))}
        </ul>
      )}
      <a className="button button-small" href="/mine">
        {t("deskSeeMine")}
      </a>
    </section>
  );

  return (
    <aside className={`desk-apps${expanded ? " is-expanded" : ""}`} aria-labelledby={titleId}>
      <header className="desk-apps-head">
        <h2 id={titleId} className="desk-apps-title">
          {t("deskAppArea")}
        </h2>
        <div className="desk-apps-controls">
          <button
            type="button"
            className="desk-icon-button"
            aria-pressed={expanded}
            aria-label={t(expanded ? "deskAppShrink" : "deskAppExpand")}
            title={t(expanded ? "deskAppShrink" : "deskAppExpand")}
            onClick={onToggleExpand}
          >
            <span aria-hidden="true">{expanded ? "⇲" : "⤢"}</span>
          </button>
          <button type="button" className="desk-icon-button" aria-label={t("deskAppClose")} title={t("deskAppClose")} onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </header>
      <div className="desk-apps-body">
        {empty && <p className="hint desk-apps-empty">{t("deskAppEmpty")}</p>}
        {plainForm !== null && (
          <section className="desk-app-card paper desk-plain-card" aria-labelledby={formTitleId}>
            <header className="desk-plain-head">
              <h3 id={formTitleId} className="desk-app-card-title">
                {t("deskPlainTitle")}
              </h3>
              <button type="button" className="button button-small" onClick={onCancelForm}>
                {t("deskPlainCancel")}
              </button>
            </header>
            {plainForm}
          </section>
        )}
        {progress && requestsCard}
        {ticket && (
          <section className="desk-app-card is-ticket" aria-label={t(ticket.state === "submitted" ? "deskAppReceipt" : "deskAppTicket")}>
            <TicketCard
              ticket={ticket.ticket}
              state={ticket.state}
              request={ticket.request}
              onSubmit={() => props.onSubmit(ticket)}
              onEdit={() => props.onEdit(ticket)}
              onSave={(next) => props.onSave(ticket.id, next)}
              onCancelEdit={() => props.onCancelEdit(ticket)}
              onDismiss={() => props.onDismiss(ticket)}
            />
          </section>
        )}
        {live && <LiveProgress request={live} onHide={onHideLive} />}
        {product && (
          <section className="desk-app-card paper desk-product" aria-label={t("deskAppProduct")}>
            <p className="caps">{t("deskAppProduct")}</p>
            <h3 className="desk-app-card-title">
              <span className="desk-product-dot" style={{ background: product.color }} aria-hidden="true" />
              {product.name[locale]}
            </h3>
            <p className="desk-product-line">{product.description[locale]}</p>
            {product.url && (
              <a className="button button-small" href={product.url} target="_blank" rel="noreferrer">
                {t("deskAppProductOpen")} ↗
              </a>
            )}
          </section>
        )}
        {!progress && ticket && requestsCard}
      </div>
    </aside>
  );
}
