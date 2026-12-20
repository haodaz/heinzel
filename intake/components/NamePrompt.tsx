"use client";

import { useState, type FormEvent } from "react";
import { MAX_SENDER_NAME_LENGTH } from "@/lib/senderName";
import { useLanguage } from "./LanguageProvider";
import { useSenderName } from "./useSenderName";

export function NamePrompt() {
  const { t } = useLanguage();
  const { name, saveName } = useSenderName();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);

  if (name !== null && !editing) {
    return (
      <p className="sender-name">
        <span>{t("nameSendingAs")}</span> <strong>{name}</strong>{" "}
        <button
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
  }

  return (
    <form className="name-prompt" onSubmit={handleSubmit}>
      <h2>{t("nameTitle")}</h2>
      <label>
        {t("nameLabel")}
        <input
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
      <p>{t("nameHint")}</p>
      <button type="submit">{t("nameSave")}</button>
      {editing && (
        <button type="button" onClick={() => setEditing(false)}>
          {t("nameCancel")}
        </button>
      )}
      {invalid && <p role="alert">{t("nameInvalid")}</p>}
    </form>
  );
}
