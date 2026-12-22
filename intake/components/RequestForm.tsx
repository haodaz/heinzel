"use client";

import { useId, useState, type ChangeEvent, type ClipboardEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ACCEPTED_EXTENSIONS, checkFiles } from "@/lib/attachments";
import { feedbackPrefill, withFeedbackSource } from "@/lib/feedbackSource";
import { formatBytes } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { htmlLang } from "@/lib/i18n/locale";
import { guessProject } from "@/lib/projectGuess";
import { PROJECTS, type ProjectId, type ProjectSource } from "@/lib/projects";
import { failureOf, submitRequest, type SubmitFailure } from "@/lib/submitRequest";
import { MAX_TEXT_LENGTH, type IntakeRequest } from "@/lib/types";
import { filesFromPaste } from "@/lib/pastedFiles";
import { FILE_PROBLEM_MESSAGES, useFileDrop } from "./AttachmentChips";
import { useLanguage } from "./LanguageProvider";
import { useSenderName } from "./useSenderName";

type Feedback = { kind: "sent" } | { kind: "error"; message: MessageKey } | null;

const FAILURE_MESSAGES: Record<Exclude<SubmitFailure, "unauthorized">, MessageKey> = {
  invalid: "formInvalid",
  upload_failed: "formUploadFailed",
  failed: "formFailed",
};

function PaperclipIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l8.6-8.6a3.7 3.7 0 015.2 5.2l-8.6 8.6a1.8 1.8 0 01-2.6-2.6l7.9-7.9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

interface RequestFormProps {
  /** The demo page the request is about (already checked); it starts the text until the sender edits it. */
  source?: string | null;
  /** Called after sending, with the saved request when the server returned it. */
  onSubmitted?: (request: IntakeRequest | null) => void;
  /**
   * In the workshop the receptionist asks which product it is about (in the conversation, before sending); the form
   * then shows no product picker. Resolving to null cancels the send.
   */
  askProject?: (text: string) => Promise<ProjectPick | null>;
  /** The product chosen before (?project= on the desk): the picker starts on it. */
  project?: ProjectId | null;
  /** Inside a card that has its own title (the desk's plain form card): no title of its own. */
  embedded?: boolean;
  /** Text to start with (what the visitor said when the desk hit its daily limit). */
  initialText?: string | null;
  /** Shows a secondary cancel button next to Send with this label. */
  cancelLabel?: string;
  onCancel?: () => void;
}

export interface ProjectPick {
  project: ProjectId;
  source: ProjectSource;
}

export function RequestForm({
  source = null,
  onSubmitted,
  askProject,
  project: preselected = null,
  embedded = false,
  initialText = null,
  cancelLabel,
  onCancel,
}: Readonly<RequestFormProps>) {
  const { t, locale } = useLanguage();
  const { name } = useSenderName();
  const router = useRouter();
  const filesInputId = useId();
  // null until the sender types, so the prefilled page line follows a language switch.
  const [edited, setEdited] = useState<string | null>(initialText || null);
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  /** The product the sender chose; until then the guess from the text (or "other") is used. */
  const [picked, setPicked] = useState<ProjectId | null>(preselected);
  const projectId = useId();
  const { dropping, dropProps } = useFileDrop(addChosen);

  if (name === null) {
    return <p className="card hint form-needs-name">{t("formNeedsName")}</p>;
  }
  const sender = name;
  const text = edited ?? feedbackPrefill(source, t("formSourcePage"));
  const guess = guessProject(text, source);
  const guessed: ProjectId = guess.confident && guess.project ? guess.project : "other";
  const chosen: ProjectPick = picked === null ? { project: guessed, source: "guessed" } : { project: picked, source: "picked" };

  /** Files from the paperclip, a paste or a drop: added when the set still keeps the attachment rules. */
  function addChosen(chosen: readonly File[]) {
    const known = new Set(files.map(fileKey));
    const next = [...files, ...chosen.filter((file) => !known.has(fileKey(file)))];
    const problem = checkFiles(next);
    if (problem === null) {
      setFiles(next);
      setFeedback(null);
    } else {
      setFeedback({ kind: "error", message: FILE_PROBLEM_MESSAGES[problem] });
    }
  }

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = "";
    addChosen(chosen);
  }

  /** A pasted screenshot or copied file is attached; pasted text stays text. */
  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (sending) return;
    const pasted = filesFromPaste(event.clipboardData);
    if (pasted.length === 0) return;
    event.preventDefault();
    addChosen(pasted);
  }

  function removeFile(file: File) {
    setFiles(files.filter((candidate) => candidate !== file));
  }

  async function send() {
    setSending(true);
    setFeedback(null);
    try {
      const project = askProject ? await askProject(text) : chosen;
      if (project === null) return;
      const created = await submitRequest({
        sender,
        text,
        language: locale,
        projectId: project.project,
        projectSource: project.source,
        files,
      });
      setEdited("");
      setFiles([]);
      setPicked(null);
      setFeedback({ kind: "sent" });
      onSubmitted?.(created);
    } catch (error) {
      const reason = failureOf(error);
      if (reason === "unauthorized") {
        router.replace(withFeedbackSource("/", source));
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
    <form
      className={`${embedded ? "" : "card "}request-form${dropping ? " is-dropping" : ""}`}
      onSubmit={handleSubmit}
      {...(sending ? {} : dropProps)}
    >
      {!embedded && <h2 className="card-title">{t("formTitle")}</h2>}
      {dropping && (
        <p className="drop-hint" aria-hidden="true">
          {t("dropToAttach")}
        </p>
      )}
      <label className="field">
        {t("formTextLabel")}
        <textarea
          className="textarea"
          name="text"
          required
          rows={7}
          maxLength={MAX_TEXT_LENGTH}
          placeholder={t("formTextPlaceholder")}
          value={text}
          onChange={(event) => setEdited(event.target.value)}
          onPaste={onPaste}
        />
      </label>
      <div className="file-picker">
        <label className="file-picker-label" htmlFor={filesInputId}>
          {t("formFilesLabel")}
        </label>
        <input
          id={filesInputId}
          className="visually-hidden"
          type="file"
          name="files"
          multiple
          accept={ACCEPTED_EXTENSIONS}
          disabled={sending}
          onChange={addFiles}
        />
        <label className="file-picker-button" htmlFor={filesInputId}>
          <PaperclipIcon />
          {t("formFilesChoose")}
        </label>
        <p className="hint">{t("formFilesHint")}</p>
        {files.length > 0 && (
          <ul className="chosen-files">
            {files.map((file) => (
              <li key={fileKey(file)}>
                <span className="file-name">{file.name}</span>
                <span className="file-size">({formatBytes(file.size, htmlLang(locale))})</span>
                <button
                  className="button button-small"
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
      </div>
      {!askProject && (
        <div className="field project-field">
          <label htmlFor={projectId}>{t("formProjectLabel")}</label>
          <select
            id={projectId}
            className="input"
            name="project"
            value={chosen.project}
            disabled={sending}
            onChange={(event) => setPicked(event.target.value as ProjectId)}
          >
            {PROJECTS.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name[locale]}
              </option>
            ))}
          </select>
          <span className="hint">
            {picked === null && guess.confident ? t("formProjectGuessed") : t("formProjectAsk")}
          </span>
        </div>
      )}
      {onCancel ? (
        <div className="actions request-form-actions">
          <button className="button button-primary" type="submit" disabled={sending || text.trim() === ""}>
            {sending ? t("formSending") : t("formSubmit")}
          </button>
          <button className="button" type="button" onClick={onCancel}>
            {cancelLabel}
          </button>
        </div>
      ) : (
        <button className="button button-primary button-wide" type="submit" disabled={sending || text.trim() === ""}>
          {sending ? t("formSending") : t("formSubmit")}
        </button>
      )}
      {feedback?.kind === "sent" && (
        <p className="notice" role="status">
          {t("formSent")}
        </p>
      )}
      {feedback?.kind === "error" && (
        <p className="notice notice-error" role="alert">
          {t(feedback.message)}
        </p>
      )}
    </form>
  );
}
