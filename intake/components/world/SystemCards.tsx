"use client";

import { useId, useState, type FormEvent } from "react";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { fill } from "@/lib/office/bubbles";
import { MIN_PASSWORD_LENGTH } from "@/lib/passwordRules";
import { MAX_SENDER_NAME_LENGTH, normalizeSenderName } from "@/lib/senderName";
import { sendFollowUp } from "@/lib/threads";
import { VISITOR_LOOKS, type VisitorLook } from "@/lib/world/manifest";
import { MAX_LOGIN_LENGTH, normalizeLogin, signInLogin } from "@/lib/loginName";
import { useLanguage } from "../LanguageProvider";
import { accountError, registerAccount, signInAccount, type AccountError } from "../useAccount";
import { SpriteThumb } from "./SpriteThumb";

interface CheckInCardProps {
  initialName: string | null;
  initialLook: VisitorLook;
  /** Accounts are on (migration 0003): check-in registers an account with a password, or signs in to one. */
  accounts?: boolean;
  /** Accounts have a login apart from the display name (migration 0004). */
  logins?: boolean;
  /** Called once checked in (and, with accounts, registered or signed in), with the display name. */
  onSave: (name: string, look: VisitorLook) => void;
  onCancel: () => void;
}

const ACCOUNT_ERRORS: Record<AccountError, MessageKey> = {
  name_taken: "accountNameTaken",
  login_taken: "accountLoginTaken",
  wrong_credentials: "accountWrong",
  too_many_attempts: "accountTooMany",
  invalid_request: "accountInvalid",
  failed: "accountFailed",
};

/**
 * Check-in at reception, in a system card above the dialogue box. Registering: (with migration 0004) a login to sign
 * in with, never shown to others, then what we should call the person, a password and the look to walk around in;
 * before 0004 the name is the login. "I already have an account" signs in with login and password.
 */
export function CheckInCard({
  initialName,
  initialLook,
  accounts = false,
  logins = false,
  onSave,
  onCancel,
}: Readonly<CheckInCardProps>) {
  const { t } = useLanguage();
  const id = useId();
  const [name, setName] = useState(initialName ?? "");
  const [login, setLogin] = useState("");
  const [look, setLook] = useState<VisitorLook>(initialLook);
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"register" | "signin">("register");
  const [invalid, setInvalid] = useState<"name" | "login" | null>(null);
  const [error, setError] = useState<AccountError | null>(null);
  const [busy, setBusy] = useState(false);
  const signingIn = accounts && mode === "signin";
  const askLogin = accounts && (signingIn || logins);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = signingIn ? "" : normalizeSenderName(name);
    const cleanLogin = signingIn ? signInLogin(login) : normalizeLogin(login);
    if (clean === null) {
      setInvalid("name");
      return;
    }
    if (askLogin && cleanLogin === null) {
      setInvalid("login");
      return;
    }
    setInvalid(null);
    if (!accounts) {
      onSave(clean, look);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const user = signingIn
        ? await signInAccount(cleanLogin as string, password)
        : await registerAccount({ login: logins ? (cleanLogin as string) : undefined, displayName: clean, password, look });
      onSave(user.name, user.look ?? look);
    } catch (caught) {
      setError(accountError(caught));
      setBusy(false);
    }
  }

  return (
    <form className="system-card" aria-labelledby={`${id}-title`} onSubmit={(event) => void submit(event)}>
      <p id={`${id}-title`} className="caps">
        {t(signingIn ? "accountSignInTitle" : "checkInTitle")}
      </p>
      {askLogin && (
        <label className="field">
          {t("accountLogin")}
          <input
            className="input"
            name="login"
            autoComplete="username"
            maxLength={MAX_LOGIN_LENGTH}
            aria-invalid={invalid === "login"}
            value={login}
            onChange={(event) => setLogin(event.target.value)}
          />
          {!signingIn && <span className="hint">{t("accountLoginHint")}</span>}
        </label>
      )}
      {!signingIn && (
        <label className="field">
          {t(accounts && logins ? "accountDisplayName" : "nameLabel")}
          <input
            className="input"
            name="senderName"
            autoComplete="nickname"
            maxLength={MAX_SENDER_NAME_LENGTH}
            aria-invalid={invalid === "name"}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
      )}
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
          {t(invalid === "login" ? "accountLoginInvalid" : "nameInvalid")}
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
