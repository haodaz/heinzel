"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { withFeedbackSource } from "@/lib/feedbackSource";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useLanguage } from "./LanguageProvider";

interface TeamCodeFormProps {
  /** The demo page the visitor came from (already checked), kept for the inbox. */
  source?: string | null;
}

export function TeamCodeForm({ source = null }: Readonly<TeamCodeFormProps>) {
  const { t } = useLanguage();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    setError(null);
    const response = await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    if (response.ok) {
      router.replace(withFeedbackSource("/inbox", source));
      return;
    }
    setError(response.status === 401 ? "gateWrongCode" : "gateFailed");
    setBusy(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    signIn().catch(() => {
      setError("gateFailed");
      setBusy(false);
    });
  }

  return (
    <form className="card gate" onSubmit={handleSubmit}>
      <h2 className="card-title">{t("gateTitle")}</h2>
      <label className="field">
        {t("gateCodeLabel")}
        <input
          className="input"
          type="password"
          name="code"
          autoComplete="current-password"
          required
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </label>
      <p className="hint field-hint">{t("gateIntro")}</p>
      <button className="button button-primary button-wide" type="submit" disabled={busy || code.trim() === ""}>
        {busy ? t("gateChecking") : t("gateSubmit")}
      </button>
      {error && (
        <p className="notice notice-error" role="alert">
          {t(error)}
        </p>
      )}
    </form>
  );
}
