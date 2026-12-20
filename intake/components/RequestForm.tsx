"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ACCEPTED_EXTENSIONS, checkFiles, type AttachmentProblem } from "@/lib/attachments";
import { formatBytes } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { htmlLang } from "@/lib/i18n/locale";
import { failureOf, submitRequest, type SubmitFailure } from "@/lib/submitRequest";
import { MAX_TEXT_LENGTH } from "@/lib/types";
import { useLanguage } from "./LanguageProvider";
import { useSenderName } from "./useSenderName";

type Feedback = { kind: "sent" } | { kind: "error"; message: MessageKey } | null;

const FAILURE_MESSAGES: Record<Exclude<SubmitFailure, "unauthorized">, MessageKey> = {
  invalid: "formInvalid",
  upload_failed: "formUploadFailed",
  failed: "formFailed",
};

const FILE_PROBLEM_MESSAGES: Record<AttachmentProblem, MessageKey> = {
  too_many: "formFilesTooMany",
  bad_type: "formFilesBadType",
  empty: "formFilesEmpty",
  too_big: "formFilesTooBig",
};

function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export function RequestForm({ onSubmitted }: Readonly<{ onSubmitted?: () => void }>) {
  const { t, locale } = useLanguage();
  const { name } = useSenderName();
  const router = useRouter();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  if (name === null) {
    return <p className="form-needs-name">{t("formNeedsName")}</p>;
  }
  const sender = name;

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const known = new Set(files.map(fileKey));
    const picked = Array.from(event.target.files ?? []).filter((file) => !known.has(fileKey(file)));
    event.target.value = "";
    const next = [...files, ...picked];
    const problem = checkFiles(next);
    if (problem === null) {
      setFiles(next);
      setFeedback(null);
    } else {
      setFeedback({ kind: "error", message: FILE_PROBLEM_MESSAGES[problem] });
    }
  }

  function removeFile(file: File) {
    setFiles(files.filter((candidate) => candidate !== file));
  }

  async function send() {
    setSending(true);
    setFeedback(null);
    try {
      await submitRequest({ sender, text, language: locale, files });
      setText("");
      setFiles([]);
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
      <label>
        {t("formFilesLabel")}
        <input type="file" name="files" multiple accept={ACCEPTED_EXTENSIONS} disabled={sending} onChange={addFiles} />
      </label>
      <p>{t("formFilesHint")}</p>
      {files.length > 0 && (
        <ul className="chosen-files">
          {files.map((file) => (
            <li key={fileKey(file)}>
              <span>{file.name}</span> <span>({formatBytes(file.size, htmlLang(locale))})</span>{" "}
              <button
                type="button"
                aria-label={`${t("formRemoveFile")}: ${file.name}`}
                disabled={sending}
                onClick={() => removeFile(file)}
              >
                {t("formRemoveFile")}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="submit" disabled={sending || text.trim() === ""}>
        {sending ? t("formSending") : t("formSubmit")}
      </button>
      {feedback?.kind === "sent" && <p role="status">{t("formSent")}</p>}
      {feedback?.kind === "error" && <p role="alert">{t(feedback.message)}</p>}
    </form>
  );
}
