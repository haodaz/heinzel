"use client";

import { useId } from "react";
import { parseIdList, useStoredValue } from "@/lib/storage";
import { ChaseArt } from "./Illustrations";

export const REMINDED_KEY = "notice.reminded";

export interface ChaseGroup {
  code: string;
  heading: string;
  listLabel: string;
  names: string[];
  /** "等 8 位 / +8 more" when the list is cut short, else null. */
  more: string | null;
}

export type ChaseLabel = "title" | "headline" | "messageLabel" | "remind" | "sent" | "undo" | "namesNote" | "demo";

interface ChasePanelProps {
  noticeId: string;
  groups: ChaseGroup[];
  message: string;
  labels: Record<ChaseLabel, string>;
}

/** The unread parents per class with a generated reminder; "sending" it is only remembered on this device. */
export function ChasePanel({ noticeId, groups, message, labels }: Readonly<ChasePanelProps>) {
  const headingId = useId();
  const [stored, save] = useStoredValue(REMINDED_KEY);
  const reminded = parseIdList(stored);
  const sent = reminded.includes(noticeId);

  return (
    <section className="chase-panel" aria-labelledby={headingId}>
      <div className="chase-head">
        <ChaseArt className="chase-art" />
        <div>
          <h2 id={headingId}>{labels.title}</h2>
          <p className="chase-headline">{labels.headline}</p>
          <p className="fine-print">{labels.demo}</p>
        </div>
      </div>
      {groups.map((group) => (
        <div key={group.code} className="chase-group">
          <h3>{group.heading}</h3>
          <ul className="name-chips" aria-label={group.listLabel}>
            {group.names.map((name) => (
              <li key={name}>{name}</li>
            ))}
            {group.more && <li className="more">{group.more}</li>}
          </ul>
        </div>
      ))}
      <figure className="reminder-preview">
        <figcaption>{labels.messageLabel}</figcaption>
        <blockquote>{message}</blockquote>
      </figure>
      {sent ? (
        <p className="sent-stamp" role="status">
          <span aria-hidden="true">✓</span> {labels.sent}{" "}
          <button type="button" className="link-button" onClick={() => save(JSON.stringify(reminded.filter((id) => id !== noticeId)))}>
            {labels.undo}
          </button>
        </p>
      ) : (
        <button type="button" className="primary" onClick={() => save(JSON.stringify([...reminded, noticeId]))}>
          {labels.remind}
        </button>
      )}
      <p className="fine-print">{labels.namesNote}</p>
    </section>
  );
}
