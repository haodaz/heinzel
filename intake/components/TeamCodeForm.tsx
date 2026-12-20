"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useLanguage } from "./LanguageProvider";

export function TeamCodeForm() {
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
      router.replace("/inbox");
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
    <form onSubmit={handleSubmit}>
      <h2>{t("gateTitle")}</h2>
      <label>
        {t("gateCodeLabel")}
        <input
          type="password"
          name="code"
          autoComplete="current-password"
          required
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </label>
      <button type="submit" disabled={busy || code.trim() === ""}>
        {busy ? t("gateChecking") : t("gateSubmit")}
      </button>
      {error && <p role="alert">{t(error)}</p>}
    </form>
  );
}
