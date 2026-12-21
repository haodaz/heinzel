"use client";

import { useId, useState, type FormEvent } from "react";
import { formatRequestNumber } from "@/lib/receipt";
import { MAX_SENDER_NAME_LENGTH, normalizeSenderName } from "@/lib/senderName";
import type { IntakeRequest } from "@/lib/types";
import { useLanguage } from "../LanguageProvider";
import { sendHeinzelFeedback } from "../profile/accountRequests";
import { CtaButton, Panel } from "../ui/kit";
import { PageFrame } from "../ui/PageFrame";
import { useAccount } from "../useAccount";
import { useSenderName } from "../useSenderName";

/**
 * The mail slot's one job: feedback on Heinzel itself (this workshop and platform), a small framed page. It is saved
 * as a request about project 'heinzel'; requests about the products and messages for 好大壮 go to the reception desk.
 */
export function FeedbackView() {
  const { t, locale } = useLanguage();
  const id = useId();
  const account = useAccount();
  const { name: localName, saveName } = useSenderName();
  const known = account.user?.name ?? localName;
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "failed" | "invalid">("idle");
  const [sent, setSent] = useState<IntakeRequest | null | "saved">(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const sender = known ?? normalizeSenderName(name);
    const body = text.trim();
    if (!sender || body === "") {
      setState("invalid");
      return;
    }
    setState("sending");
    try {
      if (!known) saveName(sender);
      const saved = await sendHeinzelFeedback(sender, body, locale);
      setSent(saved ?? "saved");
      setText("");
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  return (
    <PageFrame scene="mushrooms" icon="envelope" title={t("feedbackTitle")} subtitle={t("feedbackSubtitle")} narrow>
      <Panel icon="envelope" title={t("feedbackPanel")} lights>
        <p className="hint">{t("feedbackLine")}</p>
        {sent ? (
          <div className="feedback-sent" role="status">
            <p>
              <strong>{t("feedbackThanks")}</strong>
            </p>
            {sent !== "saved" && <p className="hint">{formatRequestNumber(sent.requestNumber)}</p>}
            <div className="actions">
              <button type="button" className="button" onClick={() => setSent(null)}>
                {t("feedbackAnother")}
              </button>
              <a className="button" href="/inbox">
                {t("deskBack")}
              </a>
            </div>
          </div>
        ) : (
          <form className="stack" onSubmit={(event) => void submit(event)} aria-label={t("feedbackPanel")}>
            {!known && (
              <label className="field" htmlFor={`${id}-name`}>
                {t("nameLabel")}
                <input id={`${id}-name`} className="input" maxLength={MAX_SENDER_NAME_LENGTH} value={name} onChange={(event) => setName(event.target.value)} />
              </label>
            )}
            <label className="field" htmlFor={`${id}-text`}>
              {t("feedbackLabel")}
              <textarea id={`${id}-text`} className="input" rows={6} maxLength={5000} placeholder={t("feedbackPlaceholder")} value={text} onChange={(event) => setText(event.target.value)} />
            </label>
            {state === "invalid" && (
              <p className="notice notice-error" role="alert">
                {t("feedbackInvalid")}
              </p>
            )}
            {state === "failed" && (
              <p className="notice notice-error" role="alert">
                {t("profileDeleteFailed")}
              </p>
            )}
            <CtaButton type="submit" disabled={state === "sending"} wide>
              {t("feedbackSend")}
            </CtaButton>
            <p className="hint">
              {t("feedbackElsewhere")} <a href="/desk">{t("mineGoDesk")}</a>
            </p>
          </form>
        )}
      </Panel>
    </PageFrame>
  );
}
