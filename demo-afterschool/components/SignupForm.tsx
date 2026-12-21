"use client";

import { useId, useState, type FormEvent } from "react";
import { SIGNUPS_KEY, addSignup, cleanChildName, parseSignups } from "@/lib/signups";
import { useStoredValue } from "@/lib/storage";

export interface Option {
  value: string;
  label: string;
}

export type SignupLabel = "child" | "grade" | "slot" | "submit" | "done" | "duplicate" | "nameRequired";

interface SignupFormProps {
  slots: Option[];
  initialSlot: string;
  grades: Option[];
  labels: Record<SignupLabel, string>;
}

/** The sign-up form: the child's name, grade and time slot, saved in this browser (localStorage). */
export function SignupForm({ slots, initialSlot, grades, labels }: Readonly<SignupFormProps>) {
  const id = useId();
  const [stored, save] = useStoredValue(SIGNUPS_KEY);
  const [child, setChild] = useState("");
  const [grade, setGrade] = useState(grades[0]?.value ?? "");
  const [slot, setSlot] = useState(initialSlot);
  const [message, setMessage] = useState<"done" | "duplicate" | "nameRequired" | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = cleanChildName(child);
    if (name === "") {
      setMessage("nameRequired");
      return;
    }
    const next = addSignup(parseSignups(stored), {
      id: `${slot}:${Date.now()}`,
      slotId: slot,
      child: name,
      grade: Number(grade),
      at: new Date().toISOString(),
    });
    if (next === null) {
      setMessage("duplicate");
      return;
    }
    save(JSON.stringify(next));
    setChild("");
    setMessage("done");
  }

  return (
    <form className="chunk signup-form" onSubmit={submit}>
      <label className="field" htmlFor={`${id}-child`}>
        {labels.child}
        <input id={`${id}-child`} value={child} maxLength={30} onChange={(event) => setChild(event.target.value)} />
      </label>
      <div className="filter-row field">
        <label htmlFor={`${id}-grade`}>
          {labels.grade}
          <select id={`${id}-grade`} value={grade} onChange={(event) => setGrade(event.target.value)}>
            {grades.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={`${id}-slot`}>
          {labels.slot}
          <select id={`${id}-slot`} value={slot} onChange={(event) => setSlot(event.target.value)}>
            {slots.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {message && (
        <p className="notice" role={message === "done" ? "status" : "alert"}>
          {labels[message]}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="primary big">
          {labels.submit}
        </button>
      </div>
    </form>
  );
}
