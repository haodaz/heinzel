"use client";

import { useId, useState, type FormEvent } from "react";
import { fill } from "@/lib/office/bubbles";
import { MAX_SENDER_NAME_LENGTH, normalizeSenderName } from "@/lib/senderName";
import { sendFollowUp } from "@/lib/threads";
import { VISITOR_LOOKS, type VisitorLook } from "@/lib/world/manifest";
import { useLanguage } from "../LanguageProvider";
import { SpriteThumb } from "./SpriteThumb";

interface CheckInCardProps {
  initialName: string | null;
  initialLook: VisitorLook;
  /** Saves the name and look (and, with accounts, registers); resolves to an error message key or null. */
  onSave: (name: string, look: VisitorLook) => void;
  onCancel: () => void;
}

/** Check-in at reception, in a system card above the dialogue box: the name, and the look to walk around in. */
export function CheckInCard({ initialName, initialLook, onSave, onCancel }: Readonly<CheckInCardProps>) {
  const { t } = useLanguage();
  const id = useId();
  const [name, setName] = useState(initialName ?? "");
  const [look, setLook] = useState<VisitorLook>(initialLook);
  const [invalid, setInvalid] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = normalizeSenderName(name);
    if (clean === null) {
      setInvalid(true);
      return;
    }
    onSave(clean, look);
  }

  return (
    <form className="system-card" aria-labelledby={`${id}-title`} onSubmit={submit}>
      <p id={`${id}-title`} className="caps">
        {t("checkInTitle")}
      </p>
      <label className="field">
        {t("nameLabel")}
        <input
          className="input"
          name="senderName"
          autoComplete="name"
          maxLength={MAX_SENDER_NAME_LENGTH}
          aria-invalid={invalid}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <fieldset className="look-choice">
        <legend>{t("lookTitle")}</legend>
        {VISITOR_LOOKS.map((option, i) => (
          <button
            key={option}
            type="button"
            className="look-option"
            aria-pressed={option === look}
            aria-label={fill(t("lookOption"), { n: i + 1 })}
            onClick={() => setLook(option)}
          >
            <SpriteThumb id={option} width={56} />
          </button>
        ))}
      </fieldset>
      {invalid && (
        <p className="notice notice-error" role="alert">
          {t("nameInvalid")}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="button button-primary">
          {t("checkInSave")}
        </button>
        <button type="button" className="button" onClick={onCancel}>
          {t("nameCancel")}
        </button>
      </div>
    </form>
  );
}

interface AnswerCardProps {
  requestId: string;
  question: string;
  author: string;
  askedBy: string;
  onSent: () => void;
  onCancel: () => void;
}

/** A follow-up answer, typed in a system card above the dialogue box and added to the request's thread. */
export function AnswerCard({ requestId, question, author, askedBy, onSent, onCancel }: Readonly<AnswerCardProps>) {
  const { t } = useLanguage();
  const id = useId();
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setFailed(false);
    try {
      await sendFollowUp(requestId, { author, askedBy, question, body: body.trim() });
      onSent();
    } catch {
      setFailed(true);
      setSending(false);
    }
  }

  return (
    <form className="system-card" aria-labelledby={`${id}-q`} onSubmit={(event) => void submit(event)}>
      <p className="caps">{t("answerTitle")}</p>
      <p id={`${id}-q`} className="system-question">
        {question}
      </p>
      <label className="visually-hidden" htmlFor={`${id}-a`}>
        {t("answerLabel")}
      </label>
      <textarea
        id={`${id}-a`}
        className="textarea"
        rows={4}
        maxLength={5000}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />
      {failed && (
        <p className="notice notice-error" role="alert">
          {t("answerFailed")}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="button button-primary" disabled={sending || body.trim() === ""}>
          {sending ? t("formSending") : t("answerSend")}
        </button>
        <button type="button" className="button" onClick={onCancel}>
          {t("nameCancel")}
        </button>
      </div>
    </form>
  );
}
