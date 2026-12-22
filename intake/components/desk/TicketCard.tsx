"use client";

import { useId, useState, type ReactNode } from "react";
import type { TicketState } from "@/lib/desk/conversation";
import { HANDLER_LABELS, RELEASE_LABELS, TICKET_TYPES, TYPE_LABELS, routeTicket, type Ticket, type TicketType } from "@/lib/desk/ticket";
import { PROJECTS, projectById, type ProjectId } from "@/lib/projects";
import { receiptFileName } from "@/lib/receipt";
import { buildReceiptContent, renderReceiptPng } from "@/lib/receiptImage";
import { downloadDataUrl, isWeChatBrowser } from "@/lib/saveImage";
import type { IntakeRequest } from "@/lib/types";
import { useLanguage } from "../LanguageProvider";
import { ReceiptCard } from "../ReceiptCard";

const MESSAGE_PROJECTS: readonly ProjectId[] = ["heinzel", "other"];

interface TicketCardProps {
  ticket: Ticket;
  state: TicketState;
  /** The created request, once submitted (the card becomes its receipt). */
  request?: IntakeRequest;
  onSubmit: () => void;
  onEdit: () => void;
  onSave: (ticket: Ticket) => void;
  /** Leaves editing without changes (back to the draft). */
  onCancelEdit?: () => void;
  onDismiss: () => void;
}

function lines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * The ticket the receptionist drafts in the chat: title, type, product, summary, what done looks like, details,
 * attachments, open questions, who it goes to and the release rule. 确认提交 creates it (then the card turns into
 * the receipt with its HZ number and a saveable PNG), 修改 edits the fields inline, 先不了 creates nothing.
 */
export function TicketCard({ ticket, state, request, onSubmit, onEdit, onSave, onCancelEdit, onDismiss }: Readonly<TicketCardProps>) {
  const { t, locale } = useLanguage();
  const id = useId();

  if (state === "submitted" && request) return <TicketReceipt request={request} />;
  if (state === "editing") return <TicketEditor ticket={ticket} onSave={onSave} onCancel={onCancelEdit} />;

  const rows: [string, ReactNode][] = [
    [t("ticketType"), TYPE_LABELS[ticket.type][locale]],
    [t("ticketProduct"), projectById(ticket.projectId).name[locale]],
    [t("ticketSummary"), ticket.summary],
    [t("ticketDone"), ticket.done || "—"],
  ];
  const list = (items: readonly string[]) =>
    items.length === 0 ? "—" : (
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    );
  rows.push([t("ticketDetails"), list(ticket.details)]);
  if (ticket.attachments.length > 0) rows.push([t("ticketFiles"), list(ticket.attachments)]);
  rows.push([t("ticketOpen"), list(ticket.openQuestions)]);
  rows.push([t("ticketGoesTo"), HANDLER_LABELS[ticket.handler][locale]]);
  rows.push([t("ticketRelease"), RELEASE_LABELS[ticket.release][locale]]);

  const closed = state === "dismissed";
  return (
    <article className={`ticket-card is-${state}`} aria-labelledby={`${id}-title`}>
      <p className="caps">{t("ticketHeading")}</p>
      <h3 id={`${id}-title`} className="ticket-title">
        {ticket.title}
      </h3>
      <dl className="ticket-fields">
        {rows.map(([label, value]) => (
          <div key={label} className="ticket-field">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {closed && <p className="hint">{t("ticketDismissed")}</p>}
      {state === "failed" && (
        <p className="notice notice-error" role="alert">
          {t("ticketFailed")}
        </p>
      )}
      {!closed && (
        <div className="actions ticket-actions">
          <button type="button" className="button button-cta" disabled={state === "submitting"} onClick={onSubmit}>
            {state === "submitting" ? t("ticketSubmitting") : t("ticketSubmit")}
          </button>
          <button type="button" className="button" disabled={state === "submitting"} onClick={onEdit}>
            {t("ticketEdit")}
          </button>
          <button type="button" className="button button-link" disabled={state === "submitting"} onClick={onDismiss}>
            {t("ticketNotNow")}
          </button>
        </div>
      )}
    </article>
  );
}

/** The card's fields as inputs; saving re-routes it (type and product decide the handler and the release rule). */
function TicketEditor({ ticket, onSave, onCancel }: Readonly<{ ticket: Ticket; onSave: (ticket: Ticket) => void; onCancel?: () => void }>) {
  const { t, locale } = useLanguage();
  const id = useId();
  const [title, setTitle] = useState(ticket.title);
  const [type, setType] = useState<TicketType>(ticket.type);
  const [projectId, setProjectId] = useState<ProjectId>(ticket.projectId);
  const [summary, setSummary] = useState(ticket.summary);
  const [done, setDone] = useState(ticket.done);
  const [details, setDetails] = useState(ticket.details.join("\n"));
  const [open, setOpen] = useState(ticket.openQuestions.join("\n"));
  const projects = type === "message" ? PROJECTS.filter((p) => MESSAGE_PROJECTS.includes(p.id)) : PROJECTS;

  function save() {
    const project = type === "message" && !MESSAGE_PROJECTS.includes(projectId) ? "heinzel" : projectId;
    onSave({
      ...ticket,
      title: title.trim() || ticket.title,
      type,
      projectId: project,
      summary: summary.trim() || ticket.summary,
      done: done.trim(),
      details: lines(details),
      openQuestions: lines(open),
      ...routeTicket(type, project),
    });
  }

  return (
    <form
      className="ticket-card is-editing stack"
      aria-label={t("ticketEdit")}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <p className="caps">{t("ticketHeading")}</p>
      <label className="field">
        {t("ticketTitle")}
        <input className="input" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="ticket-row">
        <label className="field" htmlFor={`${id}-type`}>
          {t("ticketType")}
          <select id={`${id}-type`} className="input" value={type} onChange={(e) => setType(e.target.value as TicketType)}>
            {TICKET_TYPES.map((option) => (
              <option key={option} value={option}>
                {TYPE_LABELS[option][locale]}
              </option>
            ))}
          </select>
        </label>
        <label className="field" htmlFor={`${id}-product`}>
          {t("ticketProduct")}
          <select id={`${id}-product`} className="input" value={projectId} onChange={(e) => setProjectId(e.target.value as ProjectId)}>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name[locale]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        {t("ticketSummary")}
        <textarea className="textarea" rows={3} maxLength={1500} value={summary} onChange={(e) => setSummary(e.target.value)} />
      </label>
      <label className="field">
        {t("ticketDone")}
        <textarea className="textarea" rows={2} maxLength={600} value={done} onChange={(e) => setDone(e.target.value)} />
      </label>
      <label className="field">
        {t("ticketDetails")}
        <textarea className="textarea" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} />
        <span className="hint">{t("ticketLinesHint")}</span>
      </label>
      <label className="field">
        {t("ticketOpen")}
        <textarea className="textarea" rows={2} value={open} onChange={(e) => setOpen(e.target.value)} />
        <span className="hint">{t("ticketLinesHint")}</span>
      </label>
      <div className="actions">
        <button type="submit" className="button button-primary">
          {t("ticketSave")}
        </button>
        {onCancel && (
          <button type="button" className="button" onClick={onCancel}>
            {t("ticketCancelEdit")}
          </button>
        )}
      </div>
    </form>
  );
}

/** The submitted ticket as its receipt (HZ number), with "Save receipt" as a PNG (shown full size in WeChat). */
function TicketReceipt({ request }: Readonly<{ request: IntakeRequest }>) {
  const { t, locale } = useLanguage();
  const titleId = useId();
  const [image, setImage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  function save() {
    setFailed(false);
    try {
      const dataUrl = renderReceiptPng(buildReceiptContent(request, t, locale));
      if (isWeChatBrowser(window.navigator.userAgent)) setImage(dataUrl);
      else downloadDataUrl(dataUrl, receiptFileName(request.requestNumber));
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="ticket-receipt">
      {image === null ? (
        <ReceiptCard request={request} titleId={titleId} />
      ) : (
        <figure className="receipt-preview">
          <figcaption className="notice receipt-long-press">{t("receiptLongPress")}</figcaption>
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL drawn in this browser */}
          <img src={image} alt={t("receiptImageAlt")} />
        </figure>
      )}
      {failed && (
        <p className="notice notice-error" role="alert">
          {t("receiptSaveFailed")}
        </p>
      )}
      <div className="actions">
        {image === null ? (
          <button type="button" className="button button-primary" onClick={save}>
            {t("receiptSave")}
          </button>
        ) : (
          <button type="button" className="button" onClick={() => setImage(null)}>
            {t("receiptBack")}
          </button>
        )}
      </div>
    </div>
  );
}
