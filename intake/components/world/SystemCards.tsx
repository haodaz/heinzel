"use client";

import { useId, useState, type FormEvent } from "react";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { fill } from "@/lib/office/bubbles";
import { MIN_PASSWORD_LENGTH } from "@/lib/passwordRules";
import { MAX_SENDER_NAME_LENGTH, normalizeSenderName } from "@/lib/senderName";
import { sendFollowUp } from "@/lib/threads";
import { VISITOR_LOOKS, type VisitorLook } from "@/lib/world/manifest";
import { useLanguage } from "../LanguageProvider";
import { accountError, registerAccount, signInAccount, type AccountError } from "../useAccount";
import { SpriteThumb } from "./SpriteThumb";

interface CheckInCardProps {
  initialName: string | null;
  initialLook: VisitorLook;
  /** Accounts are on (migration 0003): check-in registers a name + password, or signs in to an account. */
  accounts?: boolean;
  /** Called once checked in (and, with accounts, registered or signed in). */
  onSave: (name: string, look: VisitorLook) => void;
  onCancel: () => void;
}

const ACCOUNT_ERRORS: Record<AccountError, MessageKey> = {
  name_taken: "accountNameTaken",
  wrong_credentials: "accountWrong",
  too_many_attempts: "accountTooMany",
  invalid_request: "accountInvalid",
  failed: "accountFailed",
};

/**
 * Check-in at reception, in a system card above the dialogue box: the name and the look to walk around in. With
 * accounts on, a password too (registration), or "I already have an account" to sign in with name and password.
 */
export function CheckInCard({ initialName, initialLook, accounts = false, onSave, onCancel }: Readonly<CheckInCardProps>) {
  const { t } = useLanguage();
  const id = useId();
  const [name, setName] = useState(initialName ?? "");
  const [look, setLook] = useState<VisitorLook>(initialLook);
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"register" | "signin">("register");
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<AccountError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = normalizeSenderName(name);
    if (clean === null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (!accounts) {
      onSave(clean, look);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const user = mode === "register" ? await registerAccount(clean, password, look) : await signInAccount(clean, password);
      onSave(user.name, user.look ?? look);
    } catch (caught) {
      setError(accountError(caught));
      setBusy(false);
    }
  }

  return (
    <form className="system-card" aria-labelledby={`${id}-title`} onSubmit={(event) => void submit(event)}>
      <p id={`${id}-title`} className="caps">
        {t(mode === "signin" ? "accountSignInTitle" : "checkInTitle")}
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
      {accounts && (
        <label className="field">
          {t("accountPassword")}
          <input
            className="input"
            type="password"
            name="password"
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            minLength={mode === "register" ? MIN_PASSWORD_LENGTH : 1}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {mode === "register" && <span className="hint">{t("accountPasswordHint")}</span>}
        </label>
      )}
      {mode === "register" && (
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
      )}
      {invalid && (
        <p className="notice notice-error" role="alert">
          {t("nameInvalid")}
        </p>
      )}
      {error && (
        <p className="notice notice-error" role="alert">
          {t(ACCOUNT_ERRORS[error])}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="button button-primary" disabled={busy}>
          {t(mode === "signin" ? "accountSignIn" : "checkInSave")}
        </button>
        <button type="button" className="button" onClick={onCancel}>
          {t("nameCancel")}
        </button>
        {accounts && (
          <button
            type="button"
            className="button button-link"
            onClick={() => {
              setMode(mode === "register" ? "signin" : "register");
              setError(null);
            }}
          >
            {t(mode === "register" ? "accountHave" : "accountNew")}
          </button>
        )}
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
