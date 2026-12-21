"use client";

import { useId, useState, type FormEvent } from "react";
import { useStoredValue } from "@/lib/storage";

export const DRAFT_KEY = "notice.draft";

export interface Option {
  value: string;
  label: string;
}

export interface ClassOption extends Option {
  school: string;
}

export type DraftLabel =
  | "school"
  | "target"
  | "wholeSchool"
  | "title"
  | "body"
  | "attachment"
  | "saved"
  | "clear"
  | "send"
  | "sent"
  | "required";

export interface Draft {
  school: string;
  target: string;
  title: string;
  body: string;
  attachment: string;
}

/** The saved draft, or an empty one for the first school. */
export function parseDraft(value: string | null, firstSchool: string): Draft {
  const empty: Draft = { school: firstSchool, target: "", title: "", body: "", attachment: "" };
  if (value === null) return empty;
  try {
    const parsed = JSON.parse(value) as Partial<Record<keyof Draft, unknown>>;
    const text = (field: keyof Draft) => (typeof parsed[field] === "string" ? (parsed[field] as string) : empty[field]);
    return { school: text("school"), target: text("target"), title: text("title"), body: text("body"), attachment: text("attachment") };
  } catch {
    return empty;
  }
}

interface NoticeDraftFormProps {
  schools: Option[];
  classes: ClassOption[];
  labels: Record<DraftLabel, string>;
}

/** The new-notice form; every keystroke is saved on this device, so a half-written notice survives a reload. */
export function NoticeDraftForm({ schools, classes, labels }: Readonly<NoticeDraftFormProps>) {
  const id = useId();
  const [stored, save] = useStoredValue(DRAFT_KEY);
  const [message, setMessage] = useState<"sent" | "required" | null>(null);
  const draft = parseDraft(stored, schools[0]?.value ?? "");
  const schoolClasses = classes.filter((item) => item.school === draft.school);

  function update(change: Partial<Draft>) {
    setMessage(null);
    save(JSON.stringify({ ...draft, ...change }));
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.title.trim() === "" || draft.body.trim() === "") {
      setMessage("required");
      return;
    }
    save(null);
    setMessage("sent");
  }

  return (
    <form className="card notice-form" onSubmit={send}>
      <div className="filter-row">
        <label htmlFor={`${id}-school`}>
          {labels.school}
          <select id={`${id}-school`} value={draft.school} onChange={(event) => update({ school: event.target.value, target: "" })}>
            {schools.map((school) => (
              <option key={school.value} value={school.value}>
                {school.label}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={`${id}-target`}>
          {labels.target}
          <select id={`${id}-target`} value={draft.target} onChange={(event) => update({ target: event.target.value })}>
            <option value="">{labels.wholeSchool}</option>
            {schoolClasses.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field" htmlFor={`${id}-title`}>
        {labels.title}
        <input id={`${id}-title`} value={draft.title} maxLength={80} onChange={(event) => update({ title: event.target.value })} />
      </label>
      <label className="field" htmlFor={`${id}-body`}>
        {labels.body}
        <textarea id={`${id}-body`} rows={6} value={draft.body} maxLength={2000} onChange={(event) => update({ body: event.target.value })} />
      </label>
      <label className="field" htmlFor={`${id}-attachment`}>
        {labels.attachment}
        <input
          id={`${id}-attachment`}
          value={draft.attachment}
          maxLength={120}
          onChange={(event) => update({ attachment: event.target.value })}
        />
      </label>
      {stored !== null && <p className="hint">{labels.saved}</p>}
      {message && (
        <p className="notice" role={message === "required" ? "alert" : "status"}>
          {labels[message]}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="primary">
          {labels.send}
        </button>
        <button
          type="button"
          onClick={() => {
            setMessage(null);
            save(null);
          }}
        >
          {labels.clear}
        </button>
      </div>
    </form>
  );
}
