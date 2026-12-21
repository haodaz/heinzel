"use client";

import { useState, type FormEvent } from "react";
import { MAX_SENDER_NAME_LENGTH } from "@/lib/senderName";
import { useLanguage } from "./LanguageProvider";
import { useSenderName } from "./useSenderName";

interface NamePromptProps {
  /** Open straight in edit mode with the saved name (the name chip in the top bar). */
  startEditing?: boolean;
  /** Called after saving or cancelling an edit. */
  onDone?: () => void;
}

export function NamePrompt({ startEditing = false, onDone }: Readonly<NamePromptProps> = {}) {
  const { t } = useLanguage();
  const { name, saveName } = useSenderName();
  const [editing, setEditing] = useState(startEditing);
  const [draft, setDraft] = useState(() => (startEditing ? (name ?? "") : ""));
  const [invalid, setInvalid] = useState(false);

  if (name !== null && !editing) {
    return (
      <p className="sender-name">
        <span>{t("nameSendingAs")}</span> <strong>{name}</strong>{" "}
        <button
          className="button button-link"
          type="button"
          onClick={() => {
            setDraft(name);
            setInvalid(false);
            setEditing(true);
          }}
        >
          {t("nameChange")}
        </button>
      </p>
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveName(draft) === null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setEditing(false);
    onDone?.();
  }

  return (
    <form className="card name-prompt" onSubmit={handleSubmit}>
      <h2 className="card-title">{t("nameTitle")}</h2>
      <label className="field">
        {t("nameLabel")}
        <input
          className="input"
          type="text"
          name="senderName"
          autoComplete="name"
          maxLength={MAX_SENDER_NAME_LENGTH}
          required
          aria-invalid={invalid}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      <p className="hint field-hint">{t("nameHint")}</p>
      <div className="actions">
        <button className="button button-primary" type="submit">
          {t("nameSave")}
        </button>
        {editing && (
          <button
            className="button"
            type="button"
            onClick={() => {
              setEditing(false);
              onDone?.();
            }}
          >
            {t("nameCancel")}
          </button>
        )}
      </div>
      {invalid && (
        <p className="notice notice-error" role="alert">
          {t("nameInvalid")}
        </p>
      )}
    </form>
  );
}
