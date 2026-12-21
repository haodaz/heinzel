"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { withFeedbackSource } from "@/lib/feedbackSource";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { MAX_SENDER_NAME_LENGTH } from "@/lib/senderName";
import { useLanguage } from "./LanguageProvider";
import { accountError, signInAccount, type AccountError } from "./useAccount";

const ERRORS: Record<AccountError, MessageKey> = {
  name_taken: "accountFailed",
  wrong_credentials: "accountWrong",
  too_many_attempts: "accountTooMany",
  invalid_request: "accountInvalid",
  failed: "accountFailed",
};

/** On the gate page: sign in with the name and password registered at reception, on any device. */
export function AccountSignInForm({ source = null }: Readonly<{ source?: string | null }>) {
  const { t } = useLanguage();
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<AccountError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInAccount(name, password);
      router.replace(withFeedbackSource("/inbox", source));
    } catch (caught) {
      setError(accountError(caught));
      setBusy(false);
    }
  }

  return (
    <form className="card gate gate-account" onSubmit={(event) => void submit(event)}>
      <h2 className="card-title">{t("gateAccountTitle")}</h2>
      <label className="field">
        {t("nameLabel")}
        <input
          className="input"
          name="accountName"
          autoComplete="username"
          maxLength={MAX_SENDER_NAME_LENGTH}
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="field">
        {t("accountPassword")}
        <input
          className="input"
          type="password"
          name="accountPassword"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <p className="hint field-hint">{t("gateAccountHint")}</p>
      <button className="button button-wide" type="submit" disabled={busy || name.trim() === "" || password === ""}>
        {t("accountSignIn")}
      </button>
      {error && (
        <p className="notice notice-error" role="alert">
          {t(ERRORS[error])}
        </p>
      )}
    </form>
  );
}
