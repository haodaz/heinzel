"use client";

import { parseIdList, useStoredValue } from "@/lib/storage";

export const CONFIRMED_KEY = "notice.confirmed";

interface ConfirmReadButtonProps {
  noticeId: string;
  label: string;
  confirmedLabel: string;
}

/** "我已阅读 / Confirm read": remembered on this device; once confirmed it stays pressed. */
export function ConfirmReadButton({ noticeId, label, confirmedLabel }: Readonly<ConfirmReadButtonProps>) {
  const [stored, save] = useStoredValue(CONFIRMED_KEY);
  const confirmed = parseIdList(stored);
  const done = confirmed.includes(noticeId);

  return (
    <button
      type="button"
      className={done ? "confirm-read is-done" : "confirm-read primary"}
      aria-pressed={done}
      disabled={done}
      onClick={() => save(JSON.stringify([...confirmed, noticeId]))}
    >
      {done ? `✓ ${confirmedLabel}` : label}
    </button>
  );
}
