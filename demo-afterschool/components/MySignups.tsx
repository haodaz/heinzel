"use client";

import type { ReactNode } from "react";
import { EmptyState } from "@/components/EmptyState";
import { SIGNUPS_KEY, cancelSignup, parseSignups, sortSignups } from "@/lib/signups";
import { useStoredValue } from "@/lib/storage";

export interface SlotInfo {
  course: string;
  school: string;
  when: string;
}

interface MySignupsProps {
  /** What to show for each slot id, in the visitor's language. */
  slots: Record<string, SlotInfo>;
  labels: { none: string; cancel: string; child: string; course: string; when: string };
  /** A way on from the empty list, such as a link to Match me. */
  emptyAction?: ReactNode;
}

/** The sign-ups made in this browser, by weekday, each with a cancel button. */
export function MySignups({ slots, labels, emptyAction }: Readonly<MySignupsProps>) {
  const [stored, save] = useStoredValue(SIGNUPS_KEY);
  const list = parseSignups(stored);
  const shown = sortSignups(list);

  if (shown.length === 0) return <EmptyState title={labels.none}>{emptyAction}</EmptyState>;

  return (
    <table className="chunk signup-table">
      <thead>
        <tr>
          <th scope="col">{labels.child}</th>
          <th scope="col">{labels.course}</th>
          <th scope="col">{labels.when}</th>
          <th scope="col">
            <span className="visually-hidden">{labels.cancel}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {shown.map((signup, index) => {
          const info = slots[signup.slotId];
          return (
            <tr key={signup.id}>
              <td>{signup.child}</td>
              <td>
                {info?.course ?? signup.slotId}
                {info && <span className="hint"> · {info.school}</span>}
              </td>
              <td>{info?.when}</td>
              <td>
                <button type="button" onClick={() => save(JSON.stringify(cancelSignup(list, index)))}>
                  {labels.cancel}
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
