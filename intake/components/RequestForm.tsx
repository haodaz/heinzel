"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { failureOf, submitRequest, type SubmitFailure } from "@/lib/submitRequest";
import { MAX_TEXT_LENGTH } from "@/lib/types";
import { useLanguage } from "./LanguageProvider";
import { useSenderName } from "./useSenderName";

type Feedback = { kind: "sent" } | { kind: "error"; message: MessageKey } | null;

const FAILURE_MESSAGES: Record<Exclude<SubmitFailure, "unauthorized">, MessageKey> = {
  invalid: "formInvalid",
  failed: "formFailed",
};

export function RequestForm({ onSubmitted }: Readonly<{ onSubmitted?: () => void }>) {
  const { t, locale } = useLanguage();
  const { name } = useSenderName();
  const router = useRouter();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  if (name === null) {
    return <p className="form-needs-name">{t("formNeedsName")}</p>;
  }
  const sender = name;

  async function send() {
    setSending(true);
    setFeedback(null);
    try {
      await submitRequest({ sender, text, language: locale });
      setText("");
      setFeedback({ kind: "sent" });
      onSubmitted?.();
    } catch (error) {
      const reason = failureOf(error);
      if (reason === "unauthorized") {
        router.replace("/");
      } else {
        setFeedback({ kind: "error", message: FAILURE_MESSAGES[reason] });
      }
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send().catch(() => setFeedback({ kind: "error", message: "formFailed" }));
  }

  return (
    <form className="request-form" onSubmit={handleSubmit}>
      <h2>{t("formTitle")}</h2>
      <label>
        {t("formTextLabel")}
        <textarea
          name="text"
          required
          rows={6}
          maxLength={MAX_TEXT_LENGTH}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <button type="submit" disabled={sending || text.trim() === ""}>
        {sending ? t("formSending") : t("formSubmit")}
      </button>
      {feedback?.kind === "sent" && <p role="status">{t("formSent")}</p>}
      {feedback?.kind === "error" && <p role="alert">{t(feedback.message)}</p>}
    </form>
  );
}
