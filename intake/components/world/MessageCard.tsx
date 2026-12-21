"use client";

import { useId, useState, type FormEvent } from "react";
import type { Locale } from "@/lib/i18n/locale";
import { failureOf, submitRequest } from "@/lib/submitRequest";
import type { IntakeRequest } from "@/lib/types";

const TEXT = {
  title: { zh: "给好大壮留言", en: "A message for Hao Dazhuang" },
  name: { zh: "你的称呼", en: "Your name" },
  message: { zh: "留言", en: "Message" },
  placeholder: { zh: "想对好大壮说的话……", en: "What you'd like to tell her…" },
  send: { zh: "放到她桌上", en: "Put it on her desk" },
  sending: { zh: "正在送过去…", en: "Taking it over…" },
  cancel: { zh: "算了", en: "Never mind" },
  failed: { zh: "没送出去，请再试一次。", en: "It didn't go through. Please try again." },
  unauthorized: { zh: "请先在门口用团队口令或账号进来。", en: "Please come in with the team code or your account first." },
} as const;

interface MessageCardProps {
  locale: Locale;
  /** The visitor's name (an account's display name); null asks for one. */
  name: string | null;
  onSent: (request: IntakeRequest | null) => void;
  onCancel: () => void;
}

/**
 * The receptionist's "给好大壮留言": a system card above the dialogue box (never inside it) with one text field; it
 * is saved as a request of kind "message" filed under the workshop, which 好大壮 answers in My requests.
 */
export function MessageCard({ locale, name, onSent, onCancel }: Readonly<MessageCardProps>) {
  const id = useId();
  const [sender, setSender] = useState(name ?? "");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const say = (key: keyof typeof TEXT) => TEXT[key][locale];

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const who = (name ?? sender).trim();
    if (!who || !text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await submitRequest({
        sender: who,
        text: text.trim(),
        language: locale,
        kind: "message",
        projectId: "heinzel",
        projectSource: "picked",
      });
      onSent(created);
    } catch (caught) {
      setError(say(failureOf(caught) === "unauthorized" ? "unauthorized" : "failed"));
      setBusy(false);
    }
  }

  return (
    <form className="talk-card system-card message-card" aria-labelledby={`${id}-title`} onSubmit={send}>
      <h3 id={`${id}-title`} className="caps">
        {say("title")}
      </h3>
      {name === null && (
        <label className="field" htmlFor={`${id}-name`}>
          <span>{say("name")}</span>
          <input id={`${id}-name`} value={sender} maxLength={40} onChange={(event) => setSender(event.target.value)} required />
        </label>
      )}
      <label className="field" htmlFor={`${id}-text`}>
        <span>{say("message")}</span>
        <textarea
          id={`${id}-text`}
          rows={4}
          maxLength={2000}
          value={text}
          placeholder={say("placeholder")}
          onChange={(event) => setText(event.target.value)}
          required
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="message-card-actions">
        <button type="button" className="button button-small" onClick={onCancel}>
          {say("cancel")}
        </button>
        <button type="submit" className="button button-cta" disabled={busy}>
          {say(busy ? "sending" : "send")}
        </button>
      </div>
    </form>
  );
}
